import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const password = process.env.SEED_PASSWORD || "ChangeMe123!";
  const passwordHash = await bcrypt.hash(password, 10);
  const users: { name: string; email: string; role: Role }[] = [
    { name: "Admin", email: "admin@hirelens.local", role: "ADMIN" },
    { name: "HR User", email: "hr@hirelens.local", role: "HR" },
    { name: "Hiring Manager", email: "manager@hirelens.local", role: "HIRING_MANAGER" },
  ];
  for (const u of users) {
    await prisma.user.upsert({ where: { email: u.email }, update: {}, create: { ...u, passwordHash } });
  }
  console.log("Seeded users:", users.map((u) => u.email).join(", "));
}
main().finally(() => prisma.$disconnect());
