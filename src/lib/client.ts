export class ApiError extends Error {
  fields?: Record<string, string[]>;
  constructor(message: string, fields?: Record<string, string[]>) {
    super(message);
    this.fields = fields;
  }
}

export async function api<T = any>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || `Request failed (${res.status})`, data.fields);
  return data as T;
}

/** First message per field from an ApiError or a zod flatten() result. */
export function firstErrors(src: unknown): Record<string, string> {
  const fields = (src instanceof ApiError ? src.fields : (src as Record<string, string[]>)) || {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(fields)) if (v?.[0]) out[k] = v[0];
  return out;
}

export const json = (body: unknown, method: "POST" | "PATCH" | "PUT" = "POST"): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
