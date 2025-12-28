export type OpenAIChatRole = "system" | "user" | "assistant";

export type OpenAIChatMessage = {
    role: OpenAIChatRole;
    content: string;
};

type ChatCompletionRequest = {
    model: string;
    messages: OpenAIChatMessage[];
    temperature?: number;
    stream?: false;
};

type ChatCompletionResponse = {
    choices?: Array<{
        message?: { role?: string; content?: string };
    }>;
    error?: { message?: string; type?: string };
};

export async function createChatCompletion(args: {
    baseUrl: string;
    apiKey: string;
    request: ChatCompletionRequest;
    signal?: AbortSignal;
}): Promise<{ content: string; raw: ChatCompletionResponse }> {
    // Normalize: allow user to paste with or without /v1
    const normalizedBase = args.baseUrl.replace(/\/+$/, "").replace(/\/v1$/, "");
    const url = `${normalizedBase}/v1/chat/completions`;

    const response = await fetch(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${args.apiKey}`,
        },
        body: JSON.stringify({ ...args.request, stream: false }),
        signal: args.signal,
    });

    const raw = (await response.json().catch(() => ({}))) as ChatCompletionResponse;
    if (!response.ok) {
        const msg = raw?.error?.message || `HTTP ${response.status}`;
        throw new Error(msg);
    }

    const content = raw?.choices?.[0]?.message?.content ?? "";
    if (!content) {
        throw new Error("Empty response");
    }

    return { content, raw };
}
