import { prisma } from "./prisma";
import { extractText } from "./parse";
import { enqueue } from "./queue";
import { ALLOWED_EXT, MAX_FILE_MB } from "./schemas";

export type UploadFile = Blob & { name: string };
export type IngestResult = { fileName: string; ok: boolean; id?: string; duplicate?: boolean; error?: string };

/** Parses + stores uploaded files, optionally attaching each resume to a job. */
export async function ingestFiles(files: UploadFile[], userId: string, jobId?: string): Promise<IngestResult[]> {
  const out: IngestResult[] = [];
  for (const file of files) {
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "";
      if (!ALLOWED_EXT.includes(ext)) throw new Error("Unsupported type — use PDF, DOCX or TXT");
      if (file.size === 0) throw new Error("File is empty");
      if (file.size > MAX_FILE_MB * 1024 * 1024) throw new Error(`File is larger than ${MAX_FILE_MB} MB`);
      const text = await extractText(file.name, Buffer.from(await file.arrayBuffer()));

      let resume = await prisma.resume.findFirst({ where: { rawText: text }, select: { id: true } });
      const duplicate = !!resume;
      if (!resume) {
        resume = await prisma.resume.create({ data: { fileName: file.name, rawText: text, uploadedById: userId }, select: { id: true } });
        await enqueue({ type: "process-resume", resumeId: resume.id });
      }
      if (jobId) {
        await prisma.jobResume.upsert({
          where: { jobId_resumeId: { jobId, resumeId: resume.id } },
          create: { jobId, resumeId: resume.id },
          update: {},
        });
      }
      out.push({ fileName: file.name, ok: true, id: resume.id, duplicate });
    } catch (e) {
      out.push({ fileName: file.name, ok: false, error: (e as Error).message });
    }
  }
  return out;
}
