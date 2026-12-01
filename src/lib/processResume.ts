import { randomUUID } from "crypto";
import { prisma } from "./prisma";
import { chunkText } from "./chunk";
import { embedTexts, generateJSON, toVectorLiteral } from "./gemini";

type Profile = { candidateName?: string; email?: string; headline?: string; skills?: string[] };

export async function processResume(resumeId: string) {
  const resume = await prisma.resume.findUnique({ where: { id: resumeId } });
  if (!resume) return;
  await prisma.resume.update({ where: { id: resumeId }, data: { status: "PROCESSING", error: null } });
  try {
    // 1) Structured profile (best-effort)
    let profile: Profile = {};
    try {
      profile = await generateJSON<Profile>(
        "Extract facts from a resume. Reply ONLY with JSON: {candidateName, email, headline, skills:string[]}. Use null when unknown. Never invent.",
        resume.rawText.slice(0, 12000)
      );
    } catch (e) {
      console.warn("profile extraction skipped:", (e as Error).message);
    }

    // 2) Chunk + embed
    const chunks = chunkText(resume.rawText);
    const vectors = await embedTexts(chunks, "RETRIEVAL_DOCUMENT");

    // 3) Replace chunks
    await prisma.chunk.deleteMany({ where: { resumeId } });
    for (let i = 0; i < chunks.length; i++) {
      await prisma.$executeRaw`
        INSERT INTO "Chunk" (id, "resumeId", idx, content, embedding)
        VALUES (${randomUUID()}, ${resumeId}, ${i}, ${chunks[i]}, ${toVectorLiteral(vectors[i])}::vector)`;
    }

    await prisma.resume.update({
      where: { id: resumeId },
      data: {
        status: "READY",
        candidateName: profile.candidateName || resume.candidateName || resume.fileName.replace(/\.[^.]+$/, ""),
        email: profile.email || null,
        headline: profile.headline || null,
        skills: Array.isArray(profile.skills) ? profile.skills.slice(0, 60).map(String) : [],
      },
    });
  } catch (e) {
    await prisma.resume.update({ where: { id: resumeId }, data: { status: "FAILED", error: (e as Error).message.slice(0, 500) } });
    throw e;
  }
}
