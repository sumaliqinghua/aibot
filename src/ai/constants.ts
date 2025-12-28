export const AI_SETTING_KEYS = {
    baseUrl: "OpenAI Base URL",
    apiKey: "OpenAI API Key",
    model: "OpenAI Model",
    systemPrompt: "OpenAI System Prompt",
    temperature: "OpenAI Temperature",
    includeDocByDefault: "Include Doc Context By Default",
} as const;

export const DEFAULTS = {
    baseUrl: "https://api.openai.com",
    model: "gpt-4o-mini",
    systemPrompt: "",
    temperature: 0.7,
    includeDocByDefault: true,
} as const;

export const MAX_CONTEXT_CHARS = 20000;
