#language = "quickjs"
#async = true
#title = "Vercel AI Gateway に相談 (QuickJS)"

import { createSseExchange, runMacro } from "quickjs_call_common.js";

const PROMPT_CACHE_KEY = "mery-vercel-ai-gateway-call-v1";
const MODEL_CONFIG = {
    model: "deepseek/deepseek-v4.1-flash-1214",
    reasoning: { effort: "high" },
    max_output_tokens: 4000,
};

BeginUndoGroup();
runMacro(ScriptFullName, {
    id: "vercel-ai-gateway",
    apiKeyEnv: "AI_GATEWAY_API_KEY",
    historyField: "messages",
    historyText: message => message,
    createExchange,
});

function createExchange({ apiKey, promptText, instruction, history }) {
    const input = history.map((content, index) => ({
        role: index % 2 === 0 ? "user" : "assistant",
        content,
    }));
    input.push({ role: "user", content: promptText });

    const request = {
        url: "https://ai-gateway.vercel.sh/v1/responses",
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
        apiName: "Vercel AI Gateway Responses API",
        readEvent,
        buildHistory: responseText => [...history, promptText, responseText],
    });
}

function readEvent(data) {
    if (data.type === "error") {
        throw new Error(data.message || data.error?.message || "Vercel AI Gateway Responses API ストリームエラー");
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
