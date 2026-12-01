import { NextAuthOptions, getServerSession } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import type { Role } from "@prisma/client";
import { prisma } from "./prisma";

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt", maxAge: 60 * 60 * 8 },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      name: "Email & password",
      credentials: { email: {}, password: {} },
      async authorize(c) {
        if (!c?.email || !c.password) return null;
        const user = await prisma.user.findUnique({ where: { email: c.email.toLowerCase().trim() } });
        if (!user || !(await bcrypt.compare(c.password, user.passwordHash))) return null;
        return { id: user.id, name: user.name, email: user.email, role: user.role } as never;
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.role = (user as unknown as { role: Role }).role;
        token.uid = user.id;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.role = token.role as Role;
        session.user.id = token.uid as string;
      }
      return session;
    },
  },
};

/** Route-handler guard. Usage: const g = await guard(["ADMIN","HR"]); if ("error" in g) return g.error; */
export async function guard(roles?: Role[]) {
  const s = await getServerSession(authOptions);
  if (!s?.user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  if (roles && !roles.includes(s.user.role)) return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  return { user: s.user };
}
