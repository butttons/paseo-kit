import { defineRpc, defineSubscription } from "@getpaseo/plugin";
import { z } from "zod";

export const CheckBucketSchema = z.enum(["pass", "fail", "pending", "skipping", "cancel"]);
export type CheckBucket = z.infer<typeof CheckBucketSchema>;

export const CheckItemSchema = z.object({
  name: z.string(),
  workflow: z.string(),
  state: z.string(),
  bucket: CheckBucketSchema,
  link: z.string(),
});
export type CheckItem = z.infer<typeof CheckItemSchema>;

export const WatchStatusSchema = z.enum(["watching", "passed", "failed", "error", "cancelled"]);
export type WatchStatus = z.infer<typeof WatchStatusSchema>;

export const WatchEntrySchema = z.object({
  id: z.string(),
  agentId: z.string(),
  workspaceId: z.string(),
  kind: z.enum(["pr", "run"]),
  target: z.string(),
  label: z.string(),
  repo: z.string().optional(),
  status: WatchStatusSchema,
  mode: z.enum(["events", "polling"]),
  checks: z.array(CheckItemSchema),
  summary: z.string(),
  error: z.string().optional(),
  startedAt: z.number(),
  updatedAt: z.number(),
  completedAt: z.number().optional(),
});
export type WatchEntry = z.infer<typeof WatchEntrySchema>;

export const listWatchesRpc = defineRpc({
  name: "watch.list",
  input: z.object({ agentId: z.string() }),
  output: z.object({ watches: z.array(WatchEntrySchema) }),
});

export const watchEventsSub = defineSubscription({
  name: "watch.subscribe",
  input: z.object({ agentId: z.string() }),
  event: z.object({ watches: z.array(WatchEntrySchema) }),
});

export const cancelWatchRpc = defineRpc({
  name: "watch.cancel",
  input: z.object({ watchId: z.string() }),
  output: z.object({ ok: z.boolean() }),
});

export const dismissWatchRpc = defineRpc({
  name: "watch.dismiss",
  input: z.object({ watchId: z.string() }),
  output: z.object({ ok: z.boolean() }),
});

export const refreshWatchRpc = defineRpc({
  name: "watch.refresh",
  input: z.object({ watchId: z.string() }),
  output: z.object({ ok: z.boolean() }),
});
