import { z } from "zod";

export const MAX_FILE_MB = 8;
export const ALLOWED_EXT = ["pdf", "docx", "txt"];

export const jobSchema = z.object({
  title: z.string().trim().min(3, "Job title must be at least 3 characters").max(120, "Job title must be 120 characters or fewer"),
  description: z
    .string().trim()
    .min(50, "Description must be at least 50 characters so the AI has enough detail to match against")
    .max(15000, "Description must be 15,000 characters or fewer"),
});

export const decisionSchema = z
  .object({
    decision: z.enum(["SHORTLISTED", "ON_HOLD", "NOT_PROCEEDING"]).nullable(),
    reason: z.string().trim().max(500, "Reason must be 500 characters or fewer").optional(),
  })
  .superRefine((v, ctx) => {
    if ((v.decision === "ON_HOLD" || v.decision === "NOT_PROCEEDING") && (v.reason?.length ?? 0) < 5) {
      ctx.addIssue({ code: "custom", path: ["reason"], message: "Please add a reason (at least 5 characters) for this decision" });
    }
  });

export const rankSchema = z.object({ scope: z.enum(["applicants", "all"]) });

export const addApplicantsSchema = z.object({ resumeIds: z.array(z.string()).min(1, "Select at least one resume") });

export const userSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters"),
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  role: z.enum(["ADMIN", "HR", "HIRING_MANAGER"], { errorMap: () => ({ message: "Choose a role" }) }),
});

export const askSchema = z.object({
  question: z.string().trim().min(3, "Please type a question (at least 3 characters)").max(500, "Question must be 500 characters or fewer"),
  jobId: z.string().optional().nullable(),
  history: z.array(z.object({ q: z.string().max(500), a: z.string().max(1500) })).max(3).optional(),
});

/** Validates a client-side file; returns an error message or null. */
export function fileError(name: string, size: number): string | null {
  const ext = name.split(".").pop()?.toLowerCase() || "";
  if (!ALLOWED_EXT.includes(ext)) return "Unsupported type — use PDF, DOCX or TXT";
  if (size === 0) return "File is empty";
  if (size > MAX_FILE_MB * 1024 * 1024) return `Larger than ${MAX_FILE_MB} MB`;
  return null;
}
