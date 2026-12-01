const BASE = "https://generativelanguage.googleapis.com/v1beta";
export const EMBED_DIM = 768;

function apiKey() {
  const k = process.env.GEMINI_API_KEY;
  if (!k) throw new Error("GEMINI_API_KEY is not set");
  return k;
}

function normalize(v: number[]) {
  const n = Math.sqrt(v.reduce((a, b) => a + b * b, 0)) || 1;
  return v.map((x) => x / n);
}

export async function embedTexts(
  texts: string[],
  taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY" = "RETRIEVAL_DOCUMENT"
): Promise<number[][]> {
  const model = process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001";
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += 50) {
    const batch = texts.slice(i, i + 50);
    const res = await fetch(`${BASE}/models/${model}:batchEmbedContents`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey() },
      body: JSON.stringify({
        requests: batch.map((t) => ({
          model: `models/${model}`,
          content: { parts: [{ text: t }] },
          taskType,
          outputDimensionality: EMBED_DIM,
        })),
      }),
    });
    if (!res.ok) throw new Error(`Embedding failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
    const data = await res.json();
    for (const e of data.embeddings) out.push(normalize(e.values));
  }
  return out;
}

export const toVectorLiteral = (v: number[]) => `[${v.join(",")}]`;

function parseJson<T>(text: string): T {
  const clean = text.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  return JSON.parse(clean) as T;
}

async function geminiJSON<T>(model: string, system: string, prompt: string): Promise<T> {
  const res = await fetch(`${BASE}/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey() },
    signal: AbortSignal.timeout(60_000),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
    }),
  });
  if (!res.ok) throw new Error(`${model} ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
  return parseJson<T>(text);
}

async function openaiJSON<T>(system: string, prompt: string): Promise<T> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    signal: AbortSignal.timeout(60_000),
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [{ role: "system", content: system }, { role: "user", content: prompt }],
    }),
  });
  if (!res.ok) throw new Error(`openai ${res.status}`);
  const data = await res.json();
  return parseJson<T>(data.choices[0].message.content);
}

/** Tries GEMINI_MODEL, then GEMINI_FALLBACK_MODELS, then OpenAI (if configured). */
export async function generateJSON<T>(system: string, prompt: string): Promise<T> {
  const models = [
    process.env.GEMINI_MODEL || "gemini-2.5-flash",
    ...(process.env.GEMINI_FALLBACK_MODELS || "").split(",").map((s) => s.trim()),
  ].filter(Boolean);
  const errors: string[] = [];
  for (const m of models) {
    try {
      return await geminiJSON<T>(m, system, prompt);
    } catch (e) {
      errors.push((e as Error).message);
    }
  }
  if (process.env.OPENAI_API_KEY) {
    try {
      return await openaiJSON<T>(system, prompt);
    } catch (e) {
      errors.push((e as Error).message);
    }
  }
  throw new Error(`All LLM providers failed: ${errors.join(" | ")}`);
}
