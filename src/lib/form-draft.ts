export type FormDraft = {
  version: 1;
  savedAt: number;
  fields: Record<string, string>;
  extra: Record<string, unknown>;
};
export const DRAFT_TTL = 24 * 60 * 60 * 1000;

export function parseFormDraft(
  raw: string | null,
  fields: readonly string[],
  now = Date.now(),
): FormDraft | null {
  if (!raw || raw.length > 50_000) return null;
  try {
    const value = JSON.parse(raw);
    if (
      !value ||
      value.version !== 1 ||
      !Number.isFinite(value.savedAt) ||
      value.savedAt > now + 60_000 ||
      now - value.savedAt > DRAFT_TTL ||
      !value.fields ||
      Array.isArray(value.fields) ||
      typeof value.fields !== 'object' ||
      !value.extra ||
      Array.isArray(value.extra) ||
      typeof value.extra !== 'object'
    )
      return null;
    const picked: Record<string, string> = {};
    for (const field of fields) {
      const text = value.fields[field];
      if (text !== undefined) {
        if (typeof text !== 'string' || text.length > 2000) return null;
        picked[field] = text;
      }
    }
    return { version: 1, savedAt: value.savedAt, fields: picked, extra: value.extra };
  } catch {
    return null;
  }
}

export function draftKey(tripId: string, memberId: string, form: string): string {
  return 'ck:draft:v1:' + [tripId, memberId, form].map(encodeURIComponent).join(':');
}

export function clearFormDrafts(storage: Storage, prefix = 'ck:draft:v1:') {
  const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index)).filter(
    (key): key is string => key !== null && key.startsWith(prefix),
  );
  for (const key of keys) storage.removeItem(key);
}

export async function draftRequestKey(seed: string, body: unknown): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(body)));
  return (
    seed + ':' + Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
  );
}
