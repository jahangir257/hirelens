import { NextRequest, NextResponse } from "next/server";
import { guard } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { enqueue } from "@/lib/queue";

export const dynamic = "force-dynamic";

export async function DELETE(_: NextRequest, { params }: { params: { id: string } }) {
  const g = await guard(["ADMIN", "HR"]);
  if ("error" in g) return g.error;
  await prisma.resume.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}

// Re-run processing for a failed resume
export async function POST(_: NextRequest, { params }: { params: { id: string } }) {
  const g = await guard(["ADMIN", "HR"]);
  if ("error" in g) return g.error;
  await prisma.resume.update({ where: { id: params.id }, data: { status: "PENDING", error: null } });
  await enqueue({ type: "process-resume", resumeId: params.id });
  return NextResponse.json({ ok: true });
}
