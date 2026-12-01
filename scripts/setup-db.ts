import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

// Idempotent: run after every `prisma db push`.
async function main() {
  await prisma.$executeRawUnsafe(`CREATE EXTENSION IF NOT EXISTS vector`);
  await prisma.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS chunk_fts_idx ON "Chunk" USING GIN (to_tsvector('english', content))`
  );
  await prisma.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS chunk_vec_idx ON "Chunk" USING hnsw (embedding vector_cosine_ops)`
  );
  console.log("pgvector + full-text indexes ready");
}
main().finally(() => prisma.$disconnect());
