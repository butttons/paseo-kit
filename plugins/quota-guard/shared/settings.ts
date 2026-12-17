import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const DEFAULT_THRESHOLDS = {
  contextWarnTokens: 150000,
  contextCriticalTokens: 250000,
  turnsWarn: 25,
  quotaWarnPct: 85,
} as const;

export const quotaGuardSettings = defineSettings({
  id: "quota-guard",
  scope: "host",
  version: 1,
  schema: z.object({
    contextWarnTokens: z
      .number()
      .int()
      .min(1)
      .default(DEFAULT_THRESHOLDS.contextWarnTokens),
    contextCriticalTokens: z
      .number()
      .int()
      .min(1)
      .default(DEFAULT_THRESHOLDS.contextCriticalTokens),
    turnsWarn: z.number().int().min(1).default(DEFAULT_THRESHOLDS.turnsWarn),
    quotaWarnPct: z
      .number()
      .min(0)
      .max(100)
      .default(DEFAULT_THRESHOLDS.quotaWarnPct),
  }),
});

export type QuotaGuardSettings = z.infer<typeof quotaGuardSettings.schema>;
