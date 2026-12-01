import { NextResponse } from "next/server";
import type { ZodError } from "zod";

export function zodFail(e: ZodError) {
  const fields = e.flatten().fieldErrors;
  const first = (Object.values(fields).flat()[0] as string | undefined) || "Invalid input";
  return NextResponse.json({ error: first, fields }, { status: 400 });
}
