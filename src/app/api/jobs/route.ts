import { NextRequest, NextResponse } from "next/server";
import { guard } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { jobSchema } from "@/lib/schemas";
import { zodFail } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  const g = await guard();
  if ("error" in g) return g.error;
  const rows = await prisma.job.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true, title: true, description: true, createdAt: true,
      _count: { select: { applicants: true, matches: true } },
      matches: { where: { decision: "SHORTLISTED" }, select: { id: true } },
    },
  });
  const jobs = rows.map(({ matches, _count, ...j }) => ({ ...j, applicantCount: _count.applicants, rankedCount: _count.matches, shortlistedCount: matches.length }));
  return NextResponse.json({ jobs });
}

export async function POST(req: NextRequest) {
  const g = await guard(["ADMIN", "HR"]);
  if ("error" in g) return g.error;
  const parsed = jobSchema.safeParse(await req.json());
  if (!parsed.success) return zodFail(parsed.error);
  const job = await prisma.job.create({ data: { ...parsed.data, createdById: g.user.id } });
  return NextResponse.json({ job });
}
