#language = "quickjs"
#async = true
#title = "Gemini に相談 (QuickJS)"

import { createSseExchange, runMacro } from "quickjs_call_common.js";

const MODEL = "gemini-4-hydrogen";
const GENERATION_CONFIG = {
    maxOutputTokens: 4000,
};

BeginUndoGroup();
runMacro(ScriptFullName, {
    id: "gemini",
    apiKeyEnv: "GEMINI_API_KEY",
    historyField: "contents",
    historyText: content => content.parts.map(part => part.text ?? "").join(""),
    limits: {
        // 変更する項目だけコメントを外す。未指定の項目は共通の既定値を使う。
        // maxPromptToken: 8000,
        // maxHistoryToken: 50000,
        // historySize: 5,
    },
    createExchange,
});

function createExchange({ apiKey, promptText, instruction, history }) {
    const contents = [...history, { role: "user", parts: [{ text: promptText }] }];
    const request = {
        url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:streamGenerateContent?alt=sse`,
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
            "Accept": "text/event-stream",
        },
        body: JSON.stringify({
            contents,
            systemInstruction: { parts: [{ text: instruction }] },
            generationConfig: GENERATION_CONFIG,
        }),
    };

    const modelContent = { role: "model", parts: [] };
    return createSseExchange(request, {
        apiName: "Gemini API",
        readEvent: data => readEvent(data, modelContent),
        buildHistory: () => [...contents, modelContent],
    });
}

function readEvent(data, modelContent) {
    if (data.error) {
        throw new Error(data.error.message || "Gemini API ストリームエラー");
    }
    const blockReason = data.promptFeedback?.blockReason;
    if (blockReason && blockReason !== "BLOCK_REASON_UNSPECIFIED") {
        throw new Error(`Gemini API が入力をブロックしました: ${blockReason}`);
    }

    const candidate = data.candidates?.[0];
    let text = "";
    for (const part of candidate?.content?.parts ?? []) {
        // 次のターンには thoughtSignature を含む元の Part を渡す。
        modelContent.parts.push(part);
        if (!part.thought && typeof part.text === "string") text += part.text;
    }

    let termination;
    const reason = candidate?.finishReason;
    if (reason && reason !== "FINISH_REASON_UNSPECIFIED") {
        const kind = reason === "STOP" ? "completed" : reason === "MAX_TOKENS" ? "tokenLimit" : "failed";
        termination = { kind, reason, message: candidate.finishMessage };
    }
    const usage = data.usageMetadata;
    return {
        text,
        termination,
        usage: usage && {
            input: usage.promptTokenCount,
            output: usage.candidatesTokenCount,
            thinking: usage.thoughtsTokenCount,
            total: usage.totalTokenCount,
        },
    };
}
