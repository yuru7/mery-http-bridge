package main

import (
	"bufio"
	"context"
	"crypto/rand"
	"crypto/subtle"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"strings"
	"sync"
	"syscall"
	"time"
)

const (
	sessionHeader     = "X-Bridge-Token"
	maxStartBytes     = 8 * 1024 * 1024
	maxLineBytes      = 4 * 1024 * 1024
	maxQueuedBytes    = 8 * 1024 * 1024
	maxQueuedLines    = 64 * 1024
	maxErrorBodyBytes = 64 * 1024
)

type StartRequest struct {
	URL     string            `json:"url"`
	Method  string            `json:"method"`
	Headers map[string]string `json:"headers"`
	Body    string            `json:"body"`
}

type PollResponse struct {
	Lines []string `json:"lines"`
	Done  bool     `json:"done"`
	Error string   `json:"error,omitempty"`
}

func main() {
	port := flag.Int("port", 18080, "待ち受けポート番号")
	idleTimeout := flag.Duration("timeout", 30*time.Second, "無通信時の自動終了時間")
	flag.Parse()

	listenConfig := net.ListenConfig{
		Control: func(_, _ string, socket syscall.RawConn) error {
			// Winsock の SO_EXCLUSIVEADDRUSE をバインド前に設定する。
			const soExclusiveAddrUse = ^syscall.SO_REUSEADDR
			var sockErr error
			if err := socket.Control(func(fd uintptr) {
				sockErr = syscall.SetsockoptInt(syscall.Handle(fd), syscall.SOL_SOCKET, soExclusiveAddrUse, 1)
			}); err != nil {
				return err
			}
			return sockErr
		},
	}
	listener, err := listenConfig.Listen(context.Background(), "tcp4", fmt.Sprintf("127.0.0.1:%d", *port))
	if err != nil {
		log.Fatalf("bridge startup: %v", err)
	}
	var secret [32]byte
	if _, err := rand.Read(secret[:]); err != nil {
		log.Fatalf("bridge session: %v", err)
	}
	token := fmt.Sprintf("%x", secret)

	mux := http.NewServeMux()
	handle := func(path, method string, handler http.HandlerFunc) {
		mux.HandleFunc(path, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Cache-Control", "no-store")
			if subtle.ConstantTimeCompare([]byte(r.Header.Get(sessionHeader)), []byte(token)) != 1 {
				http.Error(w, "invalid bridge token", http.StatusUnauthorized)
				return
			}
			if r.Method != method {
				w.Header().Set("Allow", method)
				http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
				return
			}
			handler(w, r)
		})
	}

	var (
		mu          sync.Mutex
		pollMu      sync.Mutex
		queue       []string
		queuedBytes int
		done        bool
		errMsg      string
		lastPoll    = time.Now()
		cancelFn    context.CancelFunc
	)

	// 放置された場合の自動終了監視
	go func() {
		for range time.Tick(5 * time.Second) {
			mu.Lock()
			expired := time.Since(lastPoll) > *idleTimeout
			cancel := cancelFn
			mu.Unlock()
			if expired {
				if cancel != nil {
					cancel()
				}
				os.Exit(0)
			}
		}
	}()

	// リクエスト開始エンドポイント
	handle("/start", http.MethodPost, func(w http.ResponseWriter, r *http.Request) {
		var reqData StartRequest
		r.Body = http.MaxBytesReader(w, r.Body, maxStartBytes)
		if err := json.NewDecoder(r.Body).Decode(&reqData); err != nil {
			if _, oversized := err.(*http.MaxBytesError); oversized {
				http.Error(w, err.Error(), http.StatusRequestEntityTooLarge)
				return
			}
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		if reqData.Method == "" {
			reqData.Method = http.MethodPost
		}

		mu.Lock()
		if cancelFn != nil || done {
			mu.Unlock()
			http.Error(w, "bridge session is already in use or closed", http.StatusConflict)
			return
		}
		ctx, cancel := context.WithCancel(context.Background())
		lastPoll = time.Now()
		cancelFn = cancel
		mu.Unlock()

		go func() {
			defer cancel()
			httpReq, err := http.NewRequestWithContext(ctx, reqData.Method, reqData.URL, strings.NewReader(reqData.Body))
			if err != nil {
				mu.Lock()
				errMsg = err.Error()
				done = true
				mu.Unlock()
				return
			}
			for k, v := range reqData.Headers {
				httpReq.Header.Set(k, v)
			}

			resp, err := http.DefaultClient.Do(httpReq)
			if err != nil {
				mu.Lock()
				errMsg = err.Error()
				done = true
				mu.Unlock()
				return
			}
			defer resp.Body.Close()

			if resp.StatusCode < 200 || resp.StatusCode >= 300 {
				bodyBytes, readErr := io.ReadAll(io.LimitReader(resp.Body, maxErrorBodyBytes+1))
				var suffix string
				if len(bodyBytes) > maxErrorBodyBytes {
					bodyBytes = bodyBytes[:maxErrorBodyBytes]
					suffix = fmt.Sprintf(" (error body truncated at %d bytes)", maxErrorBodyBytes)
				} else if readErr != nil {
					suffix = fmt.Sprintf(" (error reading body: %v)", readErr)
				}
				mu.Lock()
				errMsg = fmt.Sprintf("HTTP %d: %s%s", resp.StatusCode, bodyBytes, suffix)
				done = true
				mu.Unlock()
				return
			}

			scanner := bufio.NewScanner(resp.Body)
			scanner.Buffer(make([]byte, 0, 64*1024), maxLineBytes)
			for scanner.Scan() {
				line := scanner.Text()
				mu.Lock()
				if len(queue) >= maxQueuedLines || queuedBytes+len(line)+1 > maxQueuedBytes {
					errMsg = "response queue limit exceeded"
					done = true
					mu.Unlock()
					return
				}
				queue = append(queue, line)
				queuedBytes += len(line) + 1
				mu.Unlock()
			}

			mu.Lock()
			if err := scanner.Err(); err != nil && ctx.Err() == nil {
				errMsg = err.Error()
			}
			done = true
			mu.Unlock()
		}()

		w.WriteHeader(http.StatusOK)
	})

	// ポーリング用エンドポイント
	handle("/poll", http.MethodGet, func(w http.ResponseWriter, r *http.Request) {
		if !pollMu.TryLock() {
			http.Error(w, "a poll is already in progress", http.StatusConflict)
			return
		}
		defer pollMu.Unlock()

		mu.Lock()
		lastPoll = time.Now()
		lines := queue
		queue = nil
		queuedBytes = 0
		isDone := done
		currentErr := errMsg
		mu.Unlock()

		if lines == nil {
			lines = []string{}
		}

		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		_ = json.NewEncoder(w).Encode(PollResponse{
			Lines: lines,
			Done:  isDone,
			Error: currentErr,
		})

		if isDone {
			time.AfterFunc(100*time.Millisecond, func() {
				os.Exit(0)
			})
		}
	})

	// 中断用エンドポイント
	handle("/abort", http.MethodPost, func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		if cancelFn != nil {
			cancelFn()
		} else {
			// 終了を待っている間に /start が受理されないようにする。
			done = true
		}
		mu.Unlock()
		w.WriteHeader(http.StatusOK)
		time.AfterFunc(50*time.Millisecond, func() {
			os.Exit(0)
		})
	})

	if err := json.NewEncoder(os.Stdout).Encode(struct {
		Port  int    `json:"port"`
		Token string `json:"token"`
	}{listener.Addr().(*net.TCPAddr).Port, token}); err != nil {
		log.Fatalf("bridge startup output: %v", err)
	}

	server := &http.Server{
		Handler:      mux,
		ReadTimeout:  10 * time.Second,
		WriteTimeout: 10 * time.Second,
	}
	log.Fatal(server.Serve(listener))
}
