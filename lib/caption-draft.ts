import { createHmac, timingSafeEqual } from "node:crypto";

type Draft = { userId: string; imageUrl: string; description: string; captions?: string[]; expires: number };

function signature(payload: string) {
    const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!secret) throw new Error("Missing server signing key.");
    return createHmac("sha256", secret).update("caption-draft-v1:" + payload).digest("base64url");
}

export function signDraft(draft: Omit<Draft, "expires">) {
    const payload = Buffer.from(JSON.stringify({...draft, expires: Date.now() + 60 * 60 * 1000})).toString("base64url");
    return payload + "." + signature(payload);
}

export function readDraft(token: unknown, userId: string): Draft | null {
    if (typeof token !== "string" || token.length > 60000) return null;
    const [payload, mac, extra] = token.split(".");
    if (!payload || !mac || extra !== undefined) return null;
    const expected = Buffer.from(signature(payload));
    const actual = Buffer.from(mac);
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
    try {
        const draft = JSON.parse(Buffer.from(payload, "base64url").toString()) as Draft;
        return draft.userId === userId && draft.expires > Date.now() ? draft : null;
    } catch { return null; }
}

export function selectCaptions(captions: string[], selected: unknown): string[] | null {
    if (!Array.isArray(selected) || selected.length < 1 || selected.length > captions.length ||
        selected.some(i => !Number.isInteger(i) || i < 0 || i >= captions.length) ||
        new Set(selected).size !== selected.length) return null;
    return captions.filter((_, index) => selected.includes(index));
}
