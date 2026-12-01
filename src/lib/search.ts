import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { toVectorLiteral } from "./gemini";

export type Hit = { id: string; resumeId: string; idx: number; content: string; sim?: number; score: number };

const STOP = new Set("the and for with who has have are was were what which that this from into about does did can you any all how many show find list give need want looking experience years year work works worked".split(" "));

/** Turns a natural-language question into an OR full-text query: "next.js or prisma". */
export function toOrQuery(q: string) {
  const words = (q.toLowerCase().match(/[a-z0-9][a-z0-9.+#-]*/g) || []).filter((w) => w.length > 1 && !STOP.has(w));
  return Array.from(new Set(words)).slice(0, 40).join(" or ");
}

/** Hybrid retrieval: pgvector cosine + Postgres full-text, merged with Reciprocal Rank Fusion. */
export async function hybridSearch(query: string, qvec: number[], limit = 40, resumeIds?: string[]): Promise<Hit[]> {
  const vec = toVectorLiteral(qvec);
  const filter = resumeIds?.length ? Prisma.sql`AND c."resumeId" IN (${Prisma.join(resumeIds)})` : Prisma.empty;

  const vrows = await prisma.$queryRaw<{ id: string; resumeId: string; idx: number; content: string; sim: number }[]>(Prisma.sql`
    SELECT c.id, c."resumeId", c.idx, c.content, 1 - (c.embedding <=> ${vec}::vector) AS sim
    FROM "Chunk" c JOIN "Resume" r ON r.id = c."resumeId"
    WHERE r.status = 'READY' AND c.embedding IS NOT NULL ${filter}
    ORDER BY c.embedding <=> ${vec}::vector LIMIT ${limit}`);

  const tsq = toOrQuery(query);
  const frows = tsq
    ? await prisma.$queryRaw<{ id: string; resumeId: string; idx: number; content: string }[]>(Prisma.sql`
        SELECT c.id, c."resumeId", c.idx, c.content
        FROM "Chunk" c JOIN "Resume" r ON r.id = c."resumeId"
        WHERE r.status = 'READY' AND to_tsvector('english', c.content) @@ websearch_to_tsquery('english', ${tsq}) ${filter}
        ORDER BY ts_rank(to_tsvector('english', c.content), websearch_to_tsquery('english', ${tsq})) DESC LIMIT ${limit}`)
    : [];

  const K = 60;
  const map = new Map<string, Hit>();
  vrows.forEach((r, i) => map.set(r.id, { ...r, sim: Number(r.sim), score: 1 / (K + i + 1) }));
  frows.forEach((r, i) => {
    const e = map.get(r.id);
    if (e) e.score += 1 / (K + i + 1);
    else map.set(r.id, { ...r, score: 1 / (K + i + 1) });
  });
  return Array.from(map.values()).sort((a, b) => b.score - a.score);
}
