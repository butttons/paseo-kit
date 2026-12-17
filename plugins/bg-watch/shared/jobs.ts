import { defineRpc, defineSubscription } from "@getpaseo/plugin";
import { z } from "zod";

export const JobStatusSchema = z.enum(["running", "succeeded", "failed", "stopped"]);
export type JobStatus = z.infer<typeof JobStatusSchema>;

export const BgJobSchema = z.object({
  id: z.string(),
  agentId: z.string(),
  workspaceId: z.string(),
  label: z.string(),
  command: z.string(),
  cwd: z.string().optional(),
  status: JobStatusSchema,
  exitCode: z.number().nullable(),
  tail: z.array(z.string()),
  startedAt: z.number(),
  updatedAt: z.number(),
  completedAt: z.number().optional(),
});
export type BgJob = z.infer<typeof BgJobSchema>;

export const listJobsRpc = defineRpc({
  name: "bg.list",
  input: z.object({ agentId: z.string() }),
  output: z.object({ jobs: z.array(BgJobSchema) }),
});

export const jobsSub = defineSubscription({
  name: "bg.subscribe",
  input: z.object({ agentId: z.string() }),
  event: z.object({ jobs: z.array(BgJobSchema) }),
});

export const stopJobRpc = defineRpc({
  name: "bg.stop",
  input: z.object({ jobId: z.string() }),
  output: z.object({ ok: z.boolean() }),
});

export const dismissJobRpc = defineRpc({
  name: "bg.dismiss",
  input: z.object({ jobId: z.string() }),
  output: z.object({ ok: z.boolean() }),
});
