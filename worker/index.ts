import Redis from "ioredis";
import { processResume } from "../src/lib/processResume";
import { QUEUE_KEY, QueueJob } from "../src/lib/queue";

const url = process.env.REDIS_URL;
if (!url) throw new Error("REDIS_URL is required for the worker");
const redis = new Redis(url, { maxRetriesPerRequest: null });

async function loop() {
  console.log("HireLens worker listening on", QUEUE_KEY);
  for (;;) {
    const item = await redis.brpop(QUEUE_KEY, 0);
    if (!item) continue;
    const job = JSON.parse(item[1]) as QueueJob;
    try {
      if (job.type === "process-resume") await processResume(job.resumeId);
      console.log("done", job.type, job.resumeId);
    } catch (e) {
      console.error("failed", job, (e as Error).message);
    }
  }
}
loop();
