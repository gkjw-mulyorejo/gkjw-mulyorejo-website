import { randomUUID } from "node:crypto";
import { ApiError } from "@/lib/api/errors";
import { env } from "@/lib/env";
import { processContactReplyQueue } from "@/modules/contact/service";
import {
  publishScheduledContent,
  purgeDeletedContentMedia,
} from "@/modules/content/service";
import { autoCompletePastEvents } from "@/modules/events/jobs";
import { purgeDeletedGalleryImages } from "@/modules/gallery/service";
import {
  notifyRepeatedErrors,
  purgeExpiredErrorLogs,
} from "@/modules/monitoring/service";
import { processNotificationEmailQueue } from "@/modules/notifications/dispatch";
import {
  processPendingReportRuns,
  purgeExpiredReportFiles,
  runDueScheduledReports,
} from "@/modules/reporting/service";

export const SCHEDULED_JOBS = [
  "notifications-email",
  "contact-replies",
  "events-auto-complete",
  "content-publish-scheduled",
  "content-media-retention",
  "gallery-media-retention",
  "monitoring-repeated-errors",
  "monitoring-retention",
  "reporting-schedules",
  "reporting-process",
  "reporting-retention",
  "daily",
] as const;

export type ScheduledJob = (typeof SCHEDULED_JOBS)[number];

const LOCK_TTL_SECONDS = 10 * 60;

type JobLock = { key: string; token: string };

export function isScheduledJob(value: string): value is ScheduledJob {
  return (SCHEDULED_JOBS as readonly string[]).includes(value);
}

async function redisCommand(command: Array<string | number>): Promise<unknown> {
  let response: Response;

  try {
    response = await fetch(env.UPSTASH_REDIS_REST_URL.replace(/\/$/, ""), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.UPSTASH_REDIS_REST_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(command),
      cache: "no-store",
      signal: AbortSignal.timeout(3_000),
    });
  } catch {
    throw new ApiError(
      503,
      "SERVICE_UNAVAILABLE",
      "Layanan scheduler sedang tidak tersedia.",
    );
  }

  if (!response.ok) {
    throw new ApiError(
      503,
      "SERVICE_UNAVAILABLE",
      "Layanan scheduler sedang tidak tersedia.",
    );
  }

  const payload = (await response.json()) as {
    result?: unknown;
    error?: string;
  };

  if (payload.error) {
    throw new ApiError(
      503,
      "SERVICE_UNAVAILABLE",
      "Layanan scheduler sedang tidak tersedia.",
    );
  }

  return payload.result;
}

async function acquireJobLock(): Promise<JobLock | null> {
  const key = "jobs:lock:global";
  const token = randomUUID();
  const result = await redisCommand([
    "SET",
    key,
    token,
    "NX",
    "EX",
    LOCK_TTL_SECONDS,
  ]);

  return result === "OK" ? { key, token } : null;
}

async function releaseJobLock(lock: JobLock): Promise<void> {
  try {
    await redisCommand([
      "EVAL",
      "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
      "1",
      lock.key,
      lock.token,
    ]);
  } catch (error) {
    console.error("Scheduler lock release failed", {
      key: lock.key,
      error,
    });
  }
}

async function runUnlocked(job: ScheduledJob) {
  if (job === "notifications-email") {
    return {
      job,
      result: await processNotificationEmailQueue(),
    };
  }

  if (job === "contact-replies") {
    return {
      job,
      result: await processContactReplyQueue(),
    };
  }

  if (job === "events-auto-complete") {
    return {
      job,
      result: await autoCompletePastEvents(),
    };
  }

  if (job === "content-publish-scheduled") {
    return {
      job,
      result: await publishScheduledContent(),
    };
  }

  if (job === "content-media-retention") {
    return {
      job,
      result: await purgeDeletedContentMedia(),
    };
  }

  if (job === "gallery-media-retention") {
    return {
      job,
      result: await purgeDeletedGalleryImages(),
    };
  }

  if (job === "monitoring-repeated-errors") {
    return {
      job,
      result: await notifyRepeatedErrors(),
    };
  }

  if (job === "monitoring-retention") {
    return {
      job,
      result: await purgeExpiredErrorLogs(),
    };
  }

  if (job === "reporting-schedules") {
    return {
      job,
      result: await runDueScheduledReports(),
    };
  }

  if (job === "reporting-process") {
    return {
      job,
      result: await processPendingReportRuns(),
    };
  }

  if (job === "reporting-retention") {
    return {
      job,
      result: await purgeExpiredReportFiles(),
    };
  }

  const email = await processNotificationEmailQueue();
  const contact = await processContactReplyQueue();
  const events = await autoCompletePastEvents();
  const content = await publishScheduledContent();
  const retention = await purgeDeletedContentMedia();
  const galleryRetention = await purgeDeletedGalleryImages();
  const monitoringRetention = await purgeExpiredErrorLogs();
  const monitoringRepeatedErrors = await notifyRepeatedErrors();
  const reportingSchedules = await runDueScheduledReports();
  const reportingProcess = await processPendingReportRuns();
  const reportingRetention = await purgeExpiredReportFiles();

  return {
    job,
    result: {
      email,
      contact,
      events,
      content,
      retention,
      galleryRetention,
      monitoringRetention,
      monitoringRepeatedErrors,
      reportingSchedules,
      reportingProcess,
      reportingRetention,
    },
  };
}

export async function runScheduledJob(job: ScheduledJob) {
  const lock = await acquireJobLock();

  if (!lock) {
    return {
      job,
      skipped: true,
      reason: "locked" as const,
    };
  }

  try {
    return await runUnlocked(job);
  } finally {
    await releaseJobLock(lock);
  }
}
