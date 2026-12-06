#language = "quickjs"
#async = true
#title = "GPT に相談 (QuickJS)"

import { createSseExchange, runMacro } from "quickjs_call_common.js";

const PROMPT_CACHE_KEY = "mery-gpt-call-v1";
const MODEL_CONFIG = {
    model: "gpt-6.1-terra",
    reasoning: { effort: "medium" },
    max_output_tokens: 4000,
};

BeginUndoGroup();
runMacro(ScriptFullName, {
    id: "gpt",
    apiKeyEnv: "OPENAI_API_KEY",
    historyField: "messages",
    historyText: message => message,
    limits: {
        // 変更する項目だけコメントを外す。未指定の項目は共通の既定値を使う。
        // maxPromptToken: 8000,
        // maxHistoryToken: 50000,
        // historySize: 5,
    },
    createExchange,
});

function createExchange({ apiKey, promptText, instruction, history }) {
    const input = history.map((content, index) => ({
        role: index % 2 === 0 ? "user" : "assistant",
        content,
    }));
    input.push({ role: "user", content: promptText });

    const request = {
        url: "https://api.openai.com/v1/responses",
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": "Bearer " + apiKey,
        },
        body: JSON.stringify({
            input,
            instructions: instruction,
            prompt_cache_key: PROMPT_CACHE_KEY,
            stream: true,
            ...MODEL_CONFIG,
        }),
    };

    return createSseExchange(request, {
        apiName: "Responses API",
        readEvent,
        buildHistory: responseText => [...history, promptText, responseText],
    });
}

function readEvent(data) {
    if (data.type === "error") {
        throw new Error(data.message || data.error?.message || "Responses API ストリームエラー");
    }
    if (data.type === "response.failed") {
        return { termination: { kind: "failed", reason: data.type, message: data.response?.error?.message } };
    }
    if (data.type === "response.output_text.delta") return { text: data.delta };
    if (data.type !== "response.completed" && data.type !== "response.incomplete") return;

    const reason = data.response?.incomplete_details?.reason || data.type;
    const kind = data.type === "response.completed" ? "completed"
        : reason === "max_output_tokens" ? "tokenLimit" : "failed";
    const usage = data.response?.usage;
    return {
        termination: { kind, reason },
        usage: usage && {
            input: usage.input_tokens,
            output: usage.output_tokens,
            total: usage.total_tokens,
        },
    };
}
