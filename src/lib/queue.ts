import Redis from "ioredis";
import { processResume } from "./processResume";

export const QUEUE_KEY = "hirelens:jobs";
let client: Redis | null = null;

export function getRedis(): Redis | null {
  if (!process.env.REDIS_URL) return null;
  if (!client) client = new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: null, lazyConnect: false });
  return client;
}

export type QueueJob = { type: "process-resume"; resumeId: string };

/** Pushes to Redis when configured; otherwise processes inline in the background. */
export async function enqueue(job: QueueJob): Promise<"queued" | "inline"> {
  const r = getRedis();
  if (!r) {
    processResume(job.resumeId).catch((e) => console.error("inline job failed", e));
    return "inline";
  }
  await r.lpush(QUEUE_KEY, JSON.stringify(job));
  return "queued";
}
