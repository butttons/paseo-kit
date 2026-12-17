import { formatPct, formatTokens, shortWindowLabel } from "../shared/format";
import type {
  QuotaProviderReport,
  QuotaStatusResult,
  QuotaWindowReport,
} from "../shared/status";

export interface QuotaWindowHit {
  provider: QuotaProviderReport;
  quotaWindow: QuotaWindowReport;
  usedPct: number;
}

export interface PillPresentation {
  label: string;
  tone: "warn" | "critical";
  iconName: "TriangleAlert" | "OctagonAlert";
}

export function worstQuotaHit(
  status: QuotaStatusResult,
  minPct: number,
): QuotaWindowHit | null {
  let worst: QuotaWindowHit | null = null;
  for (const provider of status.quota) {
    for (const quotaWindow of provider.windows) {
      if (quotaWindow.usedPct === null || quotaWindow.usedPct < minPct) continue;
      if (!worst || quotaWindow.usedPct > worst.usedPct) {
        worst = { provider, quotaWindow, usedPct: quotaWindow.usedPct };
      }
    }
  }
  return worst;
}

export function quotaHitLabel(hit: QuotaWindowHit): string {
  return shortWindowLabel(
    hit.provider.providerId,
    hit.provider.displayName,
    hit.quotaWindow,
  );
}

export function pillPresentation(status: QuotaStatusResult): PillPresentation | null {
  if (status.status === "ok") return null;

  const { contextTokens, thresholds } = status;
  if (contextTokens !== null && contextTokens >= thresholds.contextCriticalTokens) {
    return {
      label: `Context ${formatTokens(contextTokens)} · Compact now`,
      tone: "critical",
      iconName: "OctagonAlert",
    };
  }

  const criticalQuota = worstQuotaHit(status, 100);
  if (criticalQuota) {
    return {
      label: `${quotaHitLabel(criticalQuota)} ${formatPct(criticalQuota.usedPct)}% · Limit`,
      tone: "critical",
      iconName: "OctagonAlert",
    };
  }

  if (contextTokens !== null && contextTokens >= thresholds.contextWarnTokens) {
    return {
      label: `Context ${formatTokens(contextTokens)} · /compact`,
      tone: "warn",
      iconName: "TriangleAlert",
    };
  }

  const warningQuota = worstQuotaHit(status, thresholds.quotaWarnPct);
  if (warningQuota) {
    return {
      label: `${quotaHitLabel(warningQuota)} ${formatPct(warningQuota.usedPct)}%`,
      tone: "warn",
      iconName: "TriangleAlert",
    };
  }

  if (status.turns !== null && status.turns >= thresholds.turnsWarn) {
    return {
      label: `${status.turns} turns · /compact`,
      tone: "warn",
      iconName: "TriangleAlert",
    };
  }

  return {
    label: status.reasons[0] ?? "Check quota",
    tone: status.status === "critical" ? "critical" : "warn",
    iconName: status.status === "critical" ? "OctagonAlert" : "TriangleAlert",
  };
}
