import { NextRequest, NextResponse } from "next/server";
import { guard } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { decisionSchema } from "@/lib/schemas";
import { zodFail } from "@/lib/http";

// Human-only decision with a recorded reason. The system never sets this automatically.
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const g = await guard();
  if ("error" in g) return g.error;
  const parsed = decisionSchema.safeParse(await req.json());
  if (!parsed.success) return zodFail(parsed.error);
  const { decision, reason } = parsed.data;
  const match = await prisma.match.update({
    where: { id: params.id },
    data: decision
      ? { decision, decisionNote: reason || null, decidedById: g.user.id, decidedByName: g.user.name || g.user.email || "User", decidedAt: new Date() }
      : { decision: null, decisionNote: null, decidedById: null, decidedByName: null, decidedAt: null },
  });
  return NextResponse.json({ match });
}
