import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { guard } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { userSchema } from "@/lib/schemas";
import { zodFail } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  const g = await guard(["ADMIN"]);
  if ("error" in g) return g.error;
  const users = await prisma.user.findMany({
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, email: true, role: true, createdAt: true },
  });
  return NextResponse.json({ users });
}

export async function POST(req: NextRequest) {
  const g = await guard(["ADMIN"]);
  if ("error" in g) return g.error;
  const p = userSchema.safeParse(await req.json());
  if (!p.success) return zodFail(p.error);
  const email = p.data.email.toLowerCase();
  if (await prisma.user.findUnique({ where: { email } }))
    return NextResponse.json(
      {
        error: "A user with this email already exists",
        fields: { email: ["A user with this email already exists"] },
      },
      { status: 409 },
    );
  const user = await prisma.user.create({
    data: {
      name: p.data.name,
      email,
      role: p.data.role,
      passwordHash: await bcrypt.hash(p.data.password, 10),
    },
    select: { id: true },
  });
  return NextResponse.json({ user });
}

export async function DELETE(req: NextRequest) {
  const g = await guard(["ADMIN"]);
  if ("error" in g) return g.error;
  const id = req.nextUrl.searchParams.get("id");
  if (!id)
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  if (id === g.user.id)
    return NextResponse.json(
      { error: "You cannot delete your own account" },
      { status: 400 },
    );
  try {
    await prisma.user.delete({ where: { id } });
  } catch {
    return NextResponse.json(
      {
        error:
          "This user has uploaded resumes or created jobs and cannot be deleted.",
      },
      { status: 409 },
    );
  }
  return NextResponse.json({ ok: true });
}
