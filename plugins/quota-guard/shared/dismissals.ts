import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const quotaWindowDismissalSchema = z.object({
  resetsAt: z.string().nullable().default(null),
  dismissedAt: z.string(),
});

export const agentDismissalSchema = z.object({
  contextTier: z.enum(["warn", "critical"]).nullable().default(null),
  sessionKey: z.string().nullable().default(null),
  turns: z.boolean().default(false),
  dismissedAt: z.string(),
});

export const quotaGuardDismissals = defineSettings({
  id: "dismissals",
  scope: "host",
  version: 1,
  schema: z.object({
    quotaWindows: z
      .record(z.string(), quotaWindowDismissalSchema)
      .default({}),
    agents: z.record(z.string(), agentDismissalSchema).default({}),
  }),
});

export type QuotaGuardDismissals = z.infer<typeof quotaGuardDismissals.schema>;

export function quotaDismissalKey(providerId: string, windowId: string): string {
  return `${providerId}:${windowId}`;
}
