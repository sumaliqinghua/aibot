import { getAllEditor } from "siyuan";
import { exportMdContent } from "@/api";
import type { OpenAIChatMessage } from "./openai";
import { MAX_CONTEXT_CHARS } from "./constants";

export function getActiveDocId(): string | null {
    const editors = getAllEditor();
    const first = editors?.[0];
    return first?.protyle?.block?.rootID ?? null;
}

export function getSelectionText(): string {
    return (window.getSelection?.()?.toString?.() ?? "").trim();
}

export async function buildDocContextMessage(docId: string): Promise<OpenAIChatMessage | null> {
    const res = await exportMdContent(docId);
    const content = (res?.content ?? "").trim();
    if (!content) return null;

    const truncated =
        content.length > MAX_CONTEXT_CHARS
            ? content.slice(0, MAX_CONTEXT_CHARS) + "\n\n[...document truncated...]"
            : content;

    return {
        role: "system",
        content: `Document context (markdown):\n\n${truncated}`,
    };
}
