import { NextRequest, NextResponse } from "next/server";
import { guard } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { addApplicantsSchema } from "@/lib/schemas";
import { zodFail } from "@/lib/http";
import { ingestFiles, UploadFile } from "@/lib/ingest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Add existing resumes (JSON) or upload new ones (multipart) directly to this job.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const g = await guard(["ADMIN", "HR"]);
  if ("error" in g) return g.error;
  if (!(await prisma.job.findUnique({ where: { id: params.id }, select: { id: true } }))) return NextResponse.json({ error: "Job not found" }, { status: 404 });

  if ((req.headers.get("content-type") || "").includes("multipart/form-data")) {
    const form = await req.formData();
    const files = form.getAll("files").filter((f) => typeof f !== "string") as unknown as UploadFile[];
    if (!files.length) return NextResponse.json({ error: "Choose at least one file to upload" }, { status: 400 });
    return NextResponse.json({ results: await ingestFiles(files, g.user.id, params.id) });
  }

  const parsed = addApplicantsSchema.safeParse(await req.json());
  if (!parsed.success) return zodFail(parsed.error);
  const r = await prisma.jobResume.createMany({ data: parsed.data.resumeIds.map((resumeId) => ({ jobId: params.id, resumeId })), skipDuplicates: true });
  return NextResponse.json({ added: r.count });
}

// Remove an applicant (and its ranking for this job)
export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const g = await guard(["ADMIN", "HR"]);
  if ("error" in g) return g.error;
  const resumeId = req.nextUrl.searchParams.get("resumeId");
  if (!resumeId) return NextResponse.json({ error: "resumeId is required" }, { status: 400 });
  await prisma.$transaction([
    prisma.jobResume.deleteMany({ where: { jobId: params.id, resumeId } }),
    prisma.match.deleteMany({ where: { jobId: params.id, resumeId } }),
  ]);
  return NextResponse.json({ ok: true });
}
