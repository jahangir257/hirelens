import { NextRequest, NextResponse } from "next/server";
import { guard } from "@/lib/auth";
import { rankJob } from "@/lib/matching";
import { rankSchema } from "@/lib/schemas";
import { zodFail } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const g = await guard(["ADMIN", "HR", "HIRING_MANAGER"]);
  if ("error" in g) return g.error;
  const parsed = rankSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return zodFail(parsed.error);
  try {
    return NextResponse.json(await rankJob(params.id, parsed.data.scope));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
