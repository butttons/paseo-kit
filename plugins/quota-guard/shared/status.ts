import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const quotaWindowSchema = z.object({
  id: z.string(),
  label: z.string(),
  shortLabel: z.string().nullable(),
  usedPct: z.number().nullable(),
  remainingPct: z.number().nullable(),
  resetsAt: z.string().nullable(),
  tone: z.enum(["default", "ok", "warning", "danger"]).nullable(),
});

export const quotaProviderSchema = z.object({
  providerId: z.string(),
  displayName: z.string(),
  status: z.enum(["available", "unavailable", "error"]),
  planLabel: z.string().nullable(),
  error: z.string().nullable(),
  windows: z.array(quotaWindowSchema),
});

export const quotaThresholdsSchema = z.object({
  contextWarnTokens: z.number(),
  contextCriticalTokens: z.number(),
  turnsWarn: z.number(),
  quotaWarnPct: z.number(),
});

export const quotaStatusRpc = defineRpc({
  name: "quota-guard.status",
  input: z.object({ agentId: z.string().min(1) }),
  output: z.object({
    status: z.enum(["ok", "warn", "critical"]),
    reasons: z.array(z.string()),
    contextTokens: z.number().nullable(),
    contextMaxTokens: z.number().nullable(),
    peakContextTokens: z.number().nullable(),
    turns: z.number().nullable(),
    sessionKey: z.string().nullable(),
    quota: z.array(quotaProviderSchema),
    thresholds: quotaThresholdsSchema,
    updatedAt: z.string(),
  }),
});

export type QuotaStatusResult = z.infer<typeof quotaStatusRpc.output>;
export type QuotaProviderReport = z.infer<typeof quotaProviderSchema>;
export type QuotaWindowReport = z.infer<typeof quotaWindowSchema>;
export type QuotaThresholds = z.infer<typeof quotaThresholdsSchema>;
