<script lang="ts">
    import { onMount } from "svelte";
    import { showMessage } from "siyuan";
    import type { SettingUtils } from "@/libs/setting-utils";
    import { AI_SETTING_KEYS, DEFAULTS } from "./constants";
    import { createChatCompletion, type OpenAIChatMessage } from "./openai";
    import { buildDocContextMessage, getActiveDocId, getSelectionText } from "./siyuan-context";

    export let settingUtils: SettingUtils;
    export let i18n: any;

    type UiMessage = OpenAIChatMessage & { id: string };

    let input = "";
    let messages: UiMessage[] = [];
    let selectionContexts: string[] = [];
    let includeDoc = DEFAULTS.includeDocByDefault;
    let busy = false;
    let error = "";
    let abortController: AbortController | null = null;

    onMount(() => {
        includeDoc = Boolean(settingUtils.get(AI_SETTING_KEYS.includeDocByDefault) ?? DEFAULTS.includeDocByDefault);
    });

    function uid() {
        return `${Date.now()}_${Math.random().toString(16).slice(2)}`;
    }

    async function send() {
        error = "";
        const baseUrl = (settingUtils.get(AI_SETTING_KEYS.baseUrl) ?? DEFAULTS.baseUrl).toString().trim();
        const apiKey = (settingUtils.get(AI_SETTING_KEYS.apiKey) ?? "").toString().trim();
        const model = (settingUtils.get(AI_SETTING_KEYS.model) ?? DEFAULTS.model).toString().trim();
        const temperatureRaw = settingUtils.get(AI_SETTING_KEYS.temperature);
        const temperature = Number.isFinite(Number(temperatureRaw)) ? Number(temperatureRaw) : DEFAULTS.temperature;
        const systemPrompt = (settingUtils.get(AI_SETTING_KEYS.systemPrompt) ?? DEFAULTS.systemPrompt).toString().trim();

        if (!apiKey) {
            showMessage(i18n?.aiMissingApiKey ?? "Missing API key");
            return;
        }
        if (!baseUrl) {
            showMessage(i18n?.aiMissingBaseUrl ?? "Missing base URL");
            return;
        }
        if (!model) {
            showMessage(i18n?.aiMissingModel ?? "Missing model");
            return;
        }
        if (!input.trim()) return;

        const userMessage: UiMessage = { id: uid(), role: "user", content: input.trim() };
        messages = [...messages, userMessage];
        input = "";

        const openaiMessages: OpenAIChatMessage[] = [];
        if (systemPrompt) openaiMessages.push({ role: "system", content: systemPrompt });

        if (includeDoc) {
            const docId = getActiveDocId();
            if (docId) {
                try {
                    const docMsg = await buildDocContextMessage(docId);
                    if (docMsg) openaiMessages.push(docMsg);
                } catch (e) {
                    console.warn("Failed to load doc context", e);
                }
            } else {
                showMessage(i18n?.aiNoDocOpen ?? "No open document");
            }
        }

        if (selectionContexts.length > 0) {
            openaiMessages.push({
                role: "system",
                content: `Selected snippets:\n\n${selectionContexts.map((s, idx) => `#${idx + 1}\n${s}`).join("\n\n")}`,
            });
        }

        openaiMessages.push(...messages.map(({ role, content }) => ({ role, content })));

        busy = true;
        abortController = new AbortController();
        try {
            const res = await createChatCompletion({
                baseUrl,
                apiKey,
                request: { model, messages: openaiMessages, temperature },
                signal: abortController.signal,
            });
            messages = [...messages, { id: uid(), role: "assistant", content: res.content }];
        } catch (e: any) {
            error = e?.message ?? String(e);
        } finally {
            busy = false;
            abortController = null;
        }
    }

    function stop() {
        abortController?.abort();
    }

    async function copyMessage(content: string) {
        const text = content ?? "";
        try {
            if (navigator?.clipboard?.writeText) {
                await navigator.clipboard.writeText(text);
            } else {
                const textarea = document.createElement("textarea");
                textarea.value = text;
                textarea.style.position = "fixed";
                textarea.style.opacity = "0";
                document.body.appendChild(textarea);
                textarea.select();
                document.execCommand("copy");
                document.body.removeChild(textarea);
            }
            showMessage(i18n?.aiCopied ?? "Copied");
        } catch (e) {
            console.warn("Failed to copy message", e);
            showMessage(i18n?.aiCopyFailed ?? "Copy failed");
        }
    }

    function addSelectionContext() {
        const selected = getSelectionText();
        if (!selected) {
            showMessage(i18n?.aiNoSelection ?? "No selection");
            return;
        }
        selectionContexts = [...selectionContexts, selected];
        showMessage(i18n?.aiAddedSelection ?? "Selection added");
    }

    function clearSelectionContexts() {
        selectionContexts = [];
    }

    function clearChat() {
        messages = [];
        error = "";
    }

    function onComposerKeydown(e: KeyboardEvent) {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            send();
        }
    }
</script>

<div class="ai-chat">
    <div class="ai-chat__toolbar fn__flex fn__flex-between">
        <div class="fn__flex fn__flex-center">
            <label class="fn__flex fn__flex-center ai-chat__toggle">
                <input type="checkbox" bind:checked={includeDoc} />
                <span>{i18n?.aiIncludeDoc ?? "Include doc"}</span>
            </label>
        </div>
        <div class="fn__flex fn__flex-center ai-chat__actions">
            <button class="b3-button b3-button--outline" on:click={addSelectionContext} disabled={busy}>
                {i18n?.aiAddSelection ?? "Add selection"}
            </button>
            <button class="b3-button b3-button--outline" on:click={clearSelectionContexts} disabled={busy || selectionContexts.length === 0}>
                {i18n?.aiClearContext ?? "Clear context"}
            </button>
            <button class="b3-button b3-button--outline" on:click={clearChat} disabled={busy || messages.length === 0}>
                {i18n?.aiClearChat ?? "Clear chat"}
            </button>
        </div>
    </div>

    {#if selectionContexts.length > 0}
        <div class="ai-chat__context b3-label">
            <div class="ai-chat__context-title">{i18n?.aiContextTitle ?? "Context snippets"}</div>
            <div class="ai-chat__context-list">
                {#each selectionContexts as snippet, idx (idx)}
                    <div class="ai-chat__context-item">#{idx + 1}: {snippet}</div>
                {/each}
            </div>
        </div>
    {/if}

    <div class="ai-chat__messages">
        {#each messages as msg (msg.id)}
            <div class="ai-chat__msg ai-chat__msg--{msg.role}">
                <div class="ai-chat__msg-header">
                    <div class="ai-chat__role">{msg.role}</div>
                    {#if msg.role === "assistant"}
                        <button class="b3-button b3-button--text ai-chat__copy" on:click={() => copyMessage(msg.content)}>
                            {i18n?.aiCopy ?? "Copy"}
                        </button>
                    {/if}
                </div>
                <div class="ai-chat__content b3-typography">{msg.content}</div>
            </div>
        {/each}
        {#if busy}
            <div class="ai-chat__msg ai-chat__msg--assistant">
                <div class="ai-chat__role">assistant</div>
                <div class="ai-chat__content">{i18n?.aiThinking ?? "Thinking..."}</div>
            </div>
        {/if}
        {#if error}
            <div class="ai-chat__error b3-label b3-label--error">{error}</div>
        {/if}
    </div>

    <div class="ai-chat__composer">
        <textarea
            class="b3-text-field fn__block ai-chat__input"
            rows="3"
            bind:value={input}
            placeholder={i18n?.aiPlaceholder ?? "Ask something..."}
            disabled={busy}
            on:keydown={onComposerKeydown}
        />
        <div class="fn__flex fn__flex-between ai-chat__composer-actions">
            <div class="b3-label">{i18n?.aiSendHint ?? "Ctrl/Cmd+Enter to send"}</div>
            <div class="fn__flex fn__flex-center">
                {#if busy}
                    <button class="b3-button b3-button--cancel" on:click={stop}>
                        {i18n?.aiStop ?? "Stop"}
                    </button>
                {/if}
                <button class="b3-button b3-button--text" on:click={send} disabled={busy || !input.trim()}>
                    {i18n?.aiSend ?? "Send"}
                </button>
            </div>
        </div>
    </div>
</div>

<style lang="scss">
    .ai-chat {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
        overflow: hidden;
    }
    .ai-chat__toolbar {
        gap: 8px;
        padding: 8px;
        border-bottom: 1px solid var(--b3-border-color);
        flex: 0 0 auto;
    }
    .ai-chat__toggle {
        gap: 6px;
        user-select: none;
        input {
            margin-right: 6px;
        }
    }
    .ai-chat__actions {
        gap: 8px;
    }
    .ai-chat__context {
        margin: 8px;
        padding: 8px;
        border: 1px dashed var(--b3-border-color);
        border-radius: 8px;
        flex: 0 0 auto;
    }
    .ai-chat__context-title {
        margin-bottom: 6px;
        font-weight: 600;
    }
    .ai-chat__context-list {
        display: grid;
        gap: 6px;
        max-height: 120px;
        overflow: auto;
    }
    .ai-chat__context-item {
        font-size: 12px;
        opacity: 0.9;
        white-space: pre-wrap;
    }
    .ai-chat__messages {
        padding: 8px;
        overflow: auto;
        min-height: 0;
        display: grid;
        gap: 10px;
        flex: 1 1 0;
    }
    .ai-chat__msg {
        border: 1px solid var(--b3-border-color);
        border-radius: 10px;
        padding: 10px;
        background: var(--b3-theme-background);
        display: flex;
        flex-direction: column;
        gap: 6px;
    }
    .ai-chat__msg--user {
        border-color: color-mix(in srgb, var(--b3-theme-primary) 40%, var(--b3-border-color));
    }
    .ai-chat__msg--assistant {
        border-color: color-mix(in srgb, var(--b3-theme-on-background) 20%, var(--b3-border-color));
    }
    .ai-chat__msg-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
    }
    .ai-chat__role {
        font-size: 12px;
        opacity: 0.75;
        text-transform: uppercase;
        letter-spacing: 0.04em;
    }
    .ai-chat__copy {
        padding: 2px 6px;
        min-height: auto;
    }
    .ai-chat__content {
        white-space: pre-wrap;
        word-break: break-word;
        user-select: text;
    }
    .ai-chat__error {
        margin-top: 4px;
    }
    .ai-chat__composer {
        display: flex;
        flex-direction: column;
        padding: 8px;
        border-top: 1px solid var(--b3-border-color);
        gap: 6px;
        background: var(--b3-theme-background);
        flex: 0 0 auto !important;
    }
    .ai-chat__input {
        height: 96px !important;
        max-height: 140px !important;
        min-height: 64px;
        resize: vertical;
    }
    .ai-chat__composer-actions {
        gap: 8px;
    }
</style>
