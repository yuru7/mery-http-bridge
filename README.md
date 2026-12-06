# mery-http-bridge

Mery の QuickJS マクロから、**黒いコンソールウィンドウなし・一時ファイルなし（完全メモリ完結）** で非同期 HTTP ストリーミング通信（SSE 等）を行うための軽量なローカルブリッジツールです。

## 背景・目的

Mery の QuickJS 環境では、標準で `fetch` が利用できないため、以下のような制約があります。

- `WScript.Shell.Exec()` で `curl` 等のコンソールアプリを実行すると、黒いコマンドプロンプトウィンドウが表示されてしまう
- `WScript.Shell.Run(..., 0, false)` はウィンドウを非表示にできるが、標準出力を受け取れない（一時ファイル経由の受け渡しが必要になる）
- `Msxml2.XMLHTTP` で直接ストリーミング受信すると、マルチバイト文字（UTF-8）の途中切れによる文字化けが起きやすい

`mery-http-bridge` は `127.0.0.1` の一時的なローカルサーバーとしてバックグラウンド起動し、外部 API とのストリーミング通信をメモリ上のキューで中継することで、これらの制約を解消します。

## クイックスタート

付属の Gemini / GPT マクロを使うには、QuickJS の `import` に対応する Mery v3.8.9 以降が必要です。

1. GitHub の [Releases](https://github.com/yuru7/mery-cli-bridge/releases) の Assets から、Windows x64 用の `mery-http-bridge-v<バージョン>-windows-amd64.zip` をダウンロードして展開します。実行ファイルとマクロは同梱されているので、自分でビルドする必要はありません。
2. 展開した `Macros` フォルダの**中身**を、Mery でマクロを保存している `Macros` フォルダの直下にコピーします。`Macros` フォルダを二重にせず、`.exe` と `.js` を同じフォルダに置いてください。更新する場合も、実行ファイルとマクロを同じ ZIP のものに置き換えてください。

   ```text
   Macros\
   ├── mery-http-bridge.exe
   ├── quickjs_call_common.js  （共通ファイル、必須）
   ├── quickjs_call_gemini.js  （Gemini を使う場合）
   └── quickjs_call_gpt.js     （GPT を使う場合）
   ```

3. Windows の環境変数に、それぞれのマクロで利用する環境変数を設定 (Gemini を使う場合は `GEMINI_API_KEY`、GPT を使う場合は `OPENAI_API_KEY` ) し、Mery を再起動します。
4. Mery で使いたいマクロを実行します。上記で配置した `.exe` はマクロから自動で起動します。`quickjs_call_common.js` は単独では実行しません。

## 特徴

- **完全メモリ完結**: ディスクへの一時ファイル書き出しを行いません
- **ウィンドウ非表示**: `-H windowsgui` でビルドすることで、実行時に黒窓が一切表示されません
- **軽量・単一バイナリ**: Go 標準ライブラリのみで動作し、ランタイム不要です（WebView2 起動より大幅に軽量）
- **自動終了（ゾンビプロセス防止）**: ストリーム完了後、または一定時間ポーリングがない場合に自動でプロセスを終了します
- **中断対応**: `/abort` エンドポイントにより、通信途中でのキャンセルが可能です

## Releases 用 ZIP の作成

Windows PowerShell 5.1 以降と、`PATH` から利用できる Go 1.19 以降が必要です。[`VERSION`](./VERSION) に公開するタグ（例: `v1.0.0`）を 1 行で記入し、リポジトリのルートで実行します。

```powershell
.\build-release.ps1
```

一時的に別のバージョンで作成する場合は、`-Version v1.0.1` のように引数で指定できます。引数が `VERSION` の内容より優先されます。

`dist\mery-http-bridge-v1.0.0-windows-amd64.zip` が生成されます。ZIP には、新しくビルドした Windows x64 用の実行ファイルと 3 つのマクロファイルが `Macros` フォルダに入り、ルートに `README.md` と `LICENSE.txt` が入ります。同名の ZIP がある場合は、新しい ZIP の作成が完了してから上書きします。生成した ZIP を GitHub Releases の Assets にアップロードしてください。

## ビルド方法（実行ファイルのみ）

Go 1.19 以降がインストールされた Windows 環境で、以下のコマンドを実行します。

```bash
go build -ldflags="-H windowsgui -s -w" -o mery-http-bridge.exe main.go
```

* `-H windowsgui`: Windows 実行時にコンソールウィンドウを非表示にします
* `-s -w`: デバッグ情報を除外してバイナリサイズを削減します

ビルドした `mery-http-bridge.exe` は、Mery のマクロファイルと同じフォルダに配置してください。マクロと実行ファイルは両方更新してください。

## コマンドラインオプション

| オプション | デフォルト値 | 説明 |
| --- | --- | --- |
| `-port` | `18080` | ローカルサーバーの待ち受けポート番号（`127.0.0.1` のみバインド）。`0` で OS が空きポートを選択 |
| `-timeout` | `30s` | ポーリングが途絶えた際に自動でプロセスを終了するまでの時間 |

## API 仕様

ブリッジはポートの確保後、標準出力に `{"port":18080,"token":"..."}` 形式の JSON を1行出力します。起動元は子プロセスの標準出力からこの行を読み取り、`http://127.0.0.1:<port>` へ接続します。すべての API リクエストで `X-Bridge-Token` ヘッダーに `token` の値を設定してください。トークンが無効または未指定の場合は HTTP 401 を返します。

### `POST /start`

外部 API へのストリーミングリクエストを開始します。1プロセスにつき1回受け付け、重複した開始には HTTP 409 を返します。リクエストの JSON は最大 8 MiB です。

**リクエストボディ (JSON):**

```json
{
  "url": "https://api.openai.com/v1/responses",
  "method": "POST",
  "headers": {
    "Content-Type": "application/json",
    "Authorization": "Bearer YOUR_API_KEY"
  },
  "body": "{\"model\":\"...\",\"stream\":true}"
}
```

### `GET /poll`

メモリ上のキューに溜まった受信行（改行区切り）を取得し、キューを空にします。

**レスポンス (JSON):**

```json
{
  "lines": [
    "event: response.output_text.delta",
    "data: {\"type\":\"response.output_text.delta\",\"delta\":\"こんにちは\"}"
  ],
  "done": false,
  "error": ""
}
```

* `done` が `true` になったレスポンスを返却後、プロセスは自動的に終了します。
* 受信キューが 8 MiB（改行分を含む）または 65,536 行を超えると通信を終了し、それまでに保持した行と理由を返します。上流の非2xx応答は本文を最大 64 KiB までエラーに含めます。

### `POST /abort`

実行中の HTTP リクエストを即座にキャンセルし、プロセスを終了します。

## Mery (QuickJS) からの利用例

```javascript
#language = "quickjs"
#async = true

const wsh = new ActiveXObject("WScript.Shell");

const scriptDir = ScriptFullName.replace(/\\[^\\]+$/, "");
const bridgeExe = `${scriptDir}\\mery-http-bridge.exe`;

// 起動したプロセスの標準出力から接続先を受け取る
const bridge = wsh.Exec(`"${bridgeExe}" -port 0`);
const session = JSON.parse(bridge.StdOut.ReadLine());
if (!session || !Number.isInteger(session.port) || session.port < 1 || session.port > 65535
    || typeof session.token !== "string" || !/^[0-9a-f]{64}$/.test(session.token) || bridge.Status !== 0) {
    throw new Error("mery-http-bridge.exe の起動情報が無効です。");
}
const baseUrl = `http://127.0.0.1:${session.port}`;
const xhr = new ActiveXObject("Msxml2.ServerXMLHTTP.6.0");
xhr.setProxy(1); // SXH_PROXY_SET_DIRECT
xhr.setTimeouts(3000, 3000, 10000, 15000);

// リクエスト開始
xhr.open("POST", `${baseUrl}/start`, false);
xhr.setRequestHeader("X-Bridge-Token", session.token);
xhr.setRequestHeader("Content-Type", "application/json");
xhr.send(JSON.stringify({
    url: "https://httpbin.org/stream/5",
    method: "GET",
    headers: {},
    body: ""
}));
if (xhr.status !== 200) {
    throw new Error(`開始に失敗しました。 HTTP ${xhr.status}`);
}

// ポーリングで逐次受信
while (true) {
    xhr.open("GET", `${baseUrl}/poll?t=${Date.now()}`, false);
    xhr.setRequestHeader("X-Bridge-Token", session.token);
    xhr.send();
    if (xhr.status !== 200) {
        throw new Error(`ポーリングに失敗しました。 HTTP ${xhr.status}`);
    }

    const res = JSON.parse(xhr.responseText);
    for (const line of res.lines) {
        outputBar.Writeln(line);
    }

    if (res.error) {
        throw new Error(res.error);
    }
    if (res.done) {
        break;
    }
    Sleep(30);
}

```

## Gemini 用マクロ

[クイックスタート](#クイックスタート)に沿って [quickjs_call_gemini.js](./Macros/quickjs_call_gemini.js) を配置してください。`GEMINI_API_KEY` には [Google AI Studio で発行した API キー](https://aistudio.google.com/app/apikey)を設定します。

既定モデルは `gemini-4-hydrogen` です。変更する場合はマクロ先頭の `MODEL` を編集してください。GPT 版とは会話履歴や一時カスタムインストラクションを共有しません。

通信には OpenAI 互換 API ではなく、Gemini Developer API の [`streamGenerateContent`](https://aistudio.google.com/api-reference/generate-content/stream-generate-content) を使用します。`alt=sse` でストリーミングを指定し、API キーは `x-goog-api-key` ヘッダーで送信します。

## Gemini / GPT 呼び出しマクロ

[Macros](./Macros) の [Gemini](./Macros/quickjs_call_gemini.js) と [GPT](./Macros/quickjs_call_gpt.js) は、[クイックスタート](#クイックスタート)の手順で利用できます。

ポーリング間隔・テンプレートは [quickjs_call_common.js](./Macros/quickjs_call_common.js)、モデルは各マクロの先頭で設定できます。入力と会話履歴の上限は、各マクロの `limits` で変更したい項目だけコメントを外して上書きできます。未指定の項目には共通ファイルの既定値が適用されます。

| 項目 | 既定値 | 説明 |
| --- | --- | --- |
| `maxPromptToken` | `8000` | 入力プロンプトの最大トークン数（概算） |
| `maxHistoryToken` | `50000` | 会話履歴の最大トークン数（概算） |
| `historySize` | `5` | 保持する会話の最大セット数（質問と回答で 1 セット）。`0` で履歴を使わない |

会話履歴の上限は、次回の送信時から適用されます。会話履歴や一時カスタムインストラクションは、元のマクロと同じ文書タグを使い、Gemini と GPT では別々に保持します。

共通化版では、どちらの API も正常に完了した空でない回答だけを会話履歴に追加します。出力トークン上限に達した場合は、回答テキストがあれば警告を添えて表示し、会話履歴には追加しません。終了通知がない場合、回答が空の場合、出力トークン上限以外の理由で正常に完了しなかった場合はエラーとして扱います。

利用トークン数は両 API とも受信中に集め、ストリーム終了後にまとめて表示します。表示形式は共通ですが、GPT の「出力」は推論トークン込みの `output_tokens`、Gemini の「出力」は回答候補の `candidatesTokenCount` です。Gemini の `thoughtsTokenCount` は「思考」として別に表示します。

## セキュリティ上の注意

* 待ち受けアドレスは `127.0.0.1`（ループバック）に限定されているため、外部ネットワークからはアクセスできません。
* マクロは `-port 0` で起動し、子プロセスが排他的に確保したポートを標準出力から受け取ります。API キーや入力内容は、その接続先に直接送信します。標準出力に含まれるセッショントークンはログなどに保存せず、対象のブリッジとの通信に使用してください。
