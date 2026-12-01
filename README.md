# ◎ HireLens — RAG recruitment assistant

HR uploads resumes + job descriptions → HireLens ranks candidates by match score, explains every match with **verbatim quotes from the resume**, and answers questions like *"Who has Next.js and Prisma experience?"*. It supports human decisions and **never auto-rejects** — every shortlist / hold / not-proceeding choice is recorded by a signed-in person.

**Stack:** Next.js 14 + TypeScript + Bootstrap · Route Handlers · PostgreSQL + pgvector + Prisma · Hybrid search (vector + full-text, Reciprocal Rank Fusion) · Redis queue + worker · Gemini embeddings & Flash LLM (optional GPT-4o-mini fallback) · pdf-parse + mammoth · NextAuth (Admin / HR / Hiring Manager).

## Run locally
```bash
cp .env.example .env        # paste your GEMINI_API_KEY, set NEXTAUTH_SECRET
docker compose up -d        # Postgres+pgvector and Redis
npm install
npm run db:setup            # schema, pgvector/FTS indexes, seed users
npm run dev                 # http://localhost:3000
npm run worker              # in a 2nd terminal (skip if REDIS_URL is empty → inline processing)
```
Seed logins (password = `SEED_PASSWORD`, default `ChangeMe123!` — change it):
`admin@hirelens.local` · `hr@hirelens.local` · `manager@hirelens.local`

## How it works
1. **Upload** → text extracted (pdf-parse / mammoth) → saved → job pushed to Redis.
2. **Worker** → Gemini extracts profile → text chunked → `gemini-embedding-001` (768-d) → stored in `Chunk.embedding` (pgvector, HNSW index).
3. **Rank a job** → job text embedded → hybrid search (cosine + `websearch_to_tsquery`) fused with RRF → top candidates sent to the LLM with labelled excerpts → LLM returns score, summary, gaps and quotes → quotes are **verified as substrings** of the source chunk (unverified ones are flagged) → final score = 60% LLM + 40% retrieval.
4. **Ask** → same hybrid retrieval → grounded answer with quoted evidence.

## Workflow
1. **Jobs → New job** (title + description).
2. Open the job → **Add resumes**: pick from your library or upload new files straight into the job.
3. **Rank applicants** (only this job's resumes) or **Rank all resumes** (whole library).
4. Review evidence, then record a decision — **Shortlist / Hold / Not proceeding** — with a reason. Shortlisted candidates appear in the job's **Shortlisted** tab (exportable as CSV).
5. **Ask AI** answers only questions about your resumes, jobs, rankings and decisions (optionally scoped to one job); unrelated questions are politely declined.

> After upgrading from an earlier version, run `npm install && npm run db:setup` (adds the job-applicants table).

## Roles
| Role | Can do |
|---|---|
| ADMIN | everything + manage users |
| HR | upload/delete resumes, create jobs, rank, decide, ask |
| HIRING_MANAGER | view, rank, decide, ask |

## Deploy on Render (recommended)
Push to GitHub → New **Blueprint** → select repo (`render.yaml` creates web, worker, Postgres, Redis). Set `GEMINI_API_KEY`, `NEXTAUTH_URL`, `SEED_PASSWORD`.
Netlify can host the UI, but it has no long-running worker, Postgres or Redis and short function timeouts (ranking calls an LLM), so use Render for the full app.

## Security notes
Never commit `.env`. Rotate any API key that has been shared in chat/email. Change seeded passwords on first login.
