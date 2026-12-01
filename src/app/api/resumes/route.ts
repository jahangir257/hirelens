import { NextRequest, NextResponse } from "next/server";
import { guard } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ingestFiles, UploadFile } from "@/lib/ingest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const g = await guard();
  if ("error" in g) return g.error;
  const resumes = await prisma.resume.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      fileName: true,
      candidateName: true,
      email: true,
      headline: true,
      skills: true,
      status: true,
      error: true,
      createdAt: true,
      _count: { select: { jobLinks: true } },
    },
  });
  return NextResponse.json({ resumes });
}

export async function POST(req: NextRequest) {
  const g = await guard(["ADMIN", "HR"]);
  if ("error" in g) return g.error;
  const form = await req.formData();
  const files = form
    .getAll("files")
    .filter((f) => typeof f !== "string") as unknown as UploadFile[];
  if (!files.length)
    return NextResponse.json(
      { error: "Choose at least one file to upload" },
      { status: 400 },
    );
  return NextResponse.json({ results: await ingestFiles(files, g.user.id) });
}
