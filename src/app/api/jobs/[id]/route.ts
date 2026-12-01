import { NextRequest, NextResponse } from "next/server";
import { guard } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { jobSchema } from "@/lib/schemas";
import { zodFail } from "@/lib/http";

export const dynamic = "force-dynamic";
const resumeSel = { id: true, candidateName: true, fileName: true, headline: true, skills: true, status: true } as const;

export async function GET(_: NextRequest, { params }: { params: { id: string } }) {
  const g = await guard();
  if ("error" in g) return g.error;
  const job = await prisma.job.findUnique({
    where: { id: params.id },
    include: {
      applicants: { orderBy: { addedAt: "desc" }, include: { resume: { select: resumeSel } } },
      matches: { orderBy: { score: "desc" }, include: { resume: { select: resumeSel } } },
    },
  });
  if (!job) return NextResponse.json({ error: "Job not found" }, { status: 404 });
  const applicantIds = new Set(job.applicants.map((a) => a.resumeId));
  return NextResponse.json({ job: { ...job, matches: job.matches.map((m) => ({ ...m, applicant: applicantIds.has(m.resumeId) })) } });
}

export async function DELETE(_: NextRequest, { params }: { params: { id: string } }) {
  const g = await guard(["ADMIN", "HR"]);
  if ("error" in g) return g.error;
  await prisma.job.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const g = await guard(["ADMIN", "HR"]);
  if ("error" in g) return g.error;
  const parsed = jobSchema.safeParse(await req.json());
  if (!parsed.success) return zodFail(parsed.error);
  const exists = await prisma.job.findUnique({ where: { id: params.id }, select: { id: true } });
  if (!exists) return NextResponse.json({ error: "Job not found" }, { status: 404 });
  const job = await prisma.job.update({ where: { id: params.id }, data: parsed.data });
  return NextResponse.json({ job });
}
