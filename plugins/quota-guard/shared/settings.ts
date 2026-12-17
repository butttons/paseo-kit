import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const providerQuotaRuleSchema = z.object({
  match: z.string().min(1),
  enabled: z.boolean().default(true),
  warnPct: z.number().min(0).max(100),
  criticalPct: z.number().min(0).max(100),
});

export type ProviderQuotaRule = z.infer<typeof providerQuotaRuleSchema>;

export const DEFAULT_PROVIDER_QUOTAS: ProviderQuotaRule[] = [
  { match: "claude", enabled: true, warnPct: 85, criticalPct: 100 },
  { match: "antigravity", enabled: true, warnPct: 85, criticalPct: 100 },
];

export const DEFAULT_THRESHOLDS = {
  contextEnabled: true,
  contextWarnTokens: 150000,
  contextCriticalTokens: 250000,
  turnsEnabled: true,
  turnsWarn: 25,
  quotaEnabled: true,
  quotaWarnPct: 85,
  quotaCriticalPct: 100,
  providerQuotas: DEFAULT_PROVIDER_QUOTAS,
} as const;

export const quotaGuardSettings = defineSettings({
  id: "quota-guard",
  scope: "host",
  version: 1,
  schema: z.object({
    contextEnabled: z.boolean().default(DEFAULT_THRESHOLDS.contextEnabled),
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
    turnsEnabled: z.boolean().default(DEFAULT_THRESHOLDS.turnsEnabled),
    turnsWarn: z.number().int().min(1).default(DEFAULT_THRESHOLDS.turnsWarn),
    quotaEnabled: z.boolean().default(DEFAULT_THRESHOLDS.quotaEnabled),
    quotaWarnPct: z
      .number()
      .min(0)
      .max(100)
      .default(DEFAULT_THRESHOLDS.quotaWarnPct),
    quotaCriticalPct: z
      .number()
      .min(0)
      .max(100)
      .default(DEFAULT_THRESHOLDS.quotaCriticalPct),
    providerQuotas: z
      .array(providerQuotaRuleSchema)
      .default(() => DEFAULT_PROVIDER_QUOTAS.map((r) => ({ ...r }))),
  }),
});

export type QuotaGuardSettings = z.infer<typeof quotaGuardSettings.schema>;
