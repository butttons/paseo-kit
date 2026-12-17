import type { RpcInput } from "@getpaseo/plugin";
import type { PluginHandlerContext, PluginSettings } from "@getpaseo/plugin/server";
import {
  quotaDismissalKey,
  quotaGuardDismissals,
  type QuotaGuardDismissals,
} from "../shared/dismissals";
import {
  formatPct,
  formatTokens,
  providerQuotaLabel,
} from "../shared/format";
import {
  DEFAULT_PROVIDER_QUOTAS,
  DEFAULT_THRESHOLDS,
  quotaGuardSettings,
  type ProviderQuotaRule,
  type QuotaGuardSettings,
} from "../shared/settings";
import {
  quotaStatusRpc,
  type QuotaProviderReport,
  type QuotaStatusResult,
  type QuotaThresholds,
  type QuotaWindowReport,
} from "../shared/status";

const TURN_CACHE_TTL_MS = 30_000;
const USAGE_CACHE_TTL_MS = 15_000;
const USAGE_FAILURE_CACHE_TTL_MS = 60_000;
const TIMELINE_LIMIT = 500;
const MAX_TRACKED_AGENTS = 512;
const TONES = new Set(["default", "ok", "warning", "danger"]);

type Paseo = PluginHandlerContext["paseo"];
type SettingsHandle = PluginSettings<typeof quotaGuardSettings.schema>;
type DismissalsHandle = PluginSettings<typeof quotaGuardDismissals.schema>;

interface AgentUsageLike {
  inputTokens?: number;
  cachedInputTokens?: number;
  outputTokens?: number;
  totalCostUsd?: number;
  contextWindowMaxTokens?: number;
  contextWindowUsedTokens?: number;
}

interface AgentLike {
  id?: string;
  provider?: string;
  model?: string | null;
  lastUsage?: AgentUsageLike;
  runtimeInfo?: { sessionId?: string | null } | null;
}

interface TimelineEntryLike {
  item?: { type?: string } | null;
  turnId?: string;
}

interface ProviderUsageWindowLike {
  id?: string;
  label?: string;
  shortLabel?: string | null;
  usedPct?: number | null;
  remainingPct?: number | null;
  resetsAt?: string | null;
  tone?: string | null;
}

interface ProviderUsageLike {
  providerId?: string;
  displayName?: string;
  status?: string;
  planLabel?: string | null;
  error?: string | null;
  windows?: readonly ProviderUsageWindowLike[];
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function positiveNumber(value: unknown): number | null {
  const number = finiteNumber(value);
  return number !== null && number > 0 ? number : null;
}

function contextTokensFromUsage(usage: AgentUsageLike | undefined): number | null {
  if (!usage) return null;
  const explicit = finiteNumber(usage.contextWindowUsedTokens);
  if (explicit !== null && explicit >= 0) return Math.round(explicit);

  const input = finiteNumber(usage.inputTokens);
  const cached = finiteNumber(usage.cachedInputTokens);
  if (input === null && cached === null) return null;
  const total = (input ?? 0) + (cached ?? 0);
  return total >= 0 ? Math.round(total) : null;
}

function countTurns(entries: readonly TimelineEntryLike[]): number | null {
  if (entries.length === 0) return 0;
  let userMessages = 0;
  const turnIds = new Set<string>();
  for (const entry of entries) {
    if (entry.item?.type === "user_message") userMessages += 1;
    if (typeof entry.turnId === "string" && entry.turnId.length > 0) {
      turnIds.add(entry.turnId);
    }
  }
  if (userMessages > 0) return userMessages;
  if (turnIds.size > 0) return turnIds.size;
  return null;
}

function resetsAtMatches(
  dismissed: string | null,
  current: string | null,
): boolean {
  if (dismissed === null || current === null) return dismissed === current;
  const dismissedTime = Date.parse(dismissed);
  const currentTime = Date.parse(current);
  if (Number.isFinite(dismissedTime) && Number.isFinite(currentTime)) {
    return dismissedTime === currentTime;
  }
  return dismissed === current;
}

function mapWindow(window: ProviderUsageWindowLike): QuotaWindowReport {
  const remainingPct = finiteNumber(window.remainingPct);
  const usedPct =
    finiteNumber(window.usedPct) ??
    (remainingPct !== null ? Math.max(0, 100 - remainingPct) : null);
  const tone =
    typeof window.tone === "string" && TONES.has(window.tone)
      ? (window.tone as QuotaWindowReport["tone"])
      : null;
  return {
    id: window.id || window.label || "window",
    label: window.label || window.id || "Window",
    shortLabel: window.shortLabel ?? null,
    usedPct,
    remainingPct,
    resetsAt: typeof window.resetsAt === "string" ? window.resetsAt : null,
    tone,
  };
}

function mapProviders(input: readonly ProviderUsageLike[]): QuotaProviderReport[] {
  const providers: QuotaProviderReport[] = [];
  for (const provider of input) {
    const providerId = provider.providerId ?? "";
    const displayName = provider.displayName ?? providerId;
    const status =
      provider.status === "available"
        ? "available"
        : provider.status === "error"
          ? "error"
          : "unavailable";
    providers.push({
      providerId: providerId || displayName,
      displayName: displayName || providerId,
      status,
      planLabel: provider.planLabel ?? null,
      error: provider.error ?? null,
      windows: (provider.windows ?? []).map(mapWindow),
    });
  }
  return providers;
}

function matchProviderRule(
  provider: QuotaProviderReport,
  rules: readonly ProviderQuotaRule[],
): ProviderQuotaRule | null {
  const haystack = `${provider.providerId} ${provider.displayName}`.toLowerCase();
  for (const rule of rules) {
    if (!rule.enabled) continue;
    const needle = rule.match.trim().toLowerCase();
    if (needle && haystack.includes(needle)) {
      return rule;
    }
  }
  return null;
}

export function createQuotaStatusHandler(
  settings: SettingsHandle,
  dismissals: DismissalsHandle,
) {
  const peaks = new Map<string, number>();
  const turnsCache = new Map<
    string,
    { turns: number | null; at: number; epoch: string | null }
  >();
  let usageCache: { expiresAt: number; providers: QuotaProviderReport[] } | null = null;
  let usageInFlight: Promise<QuotaProviderReport[]> | null = null;

  function rememberPeak(agentId: string, contextTokens: number | null): number | null {
    const existing = peaks.get(agentId);
    if (contextTokens === null) return existing ?? null;
    const peak = existing === undefined ? contextTokens : Math.max(existing, contextTokens);
    if (existing !== undefined) peaks.delete(agentId);
    peaks.set(agentId, peak);
    while (peaks.size > MAX_TRACKED_AGENTS) {
      const oldest = peaks.keys().next().value;
      if (oldest === undefined) break;
      peaks.delete(oldest);
    }
    return peak;
  }

  async function readSettings(): Promise<QuotaGuardSettings> {
    try {
      const state = await settings.read();
      if (state.status === "ready") return state.values;
    } catch {
      // Fall through to defaults so a settings read failure cannot hide a quota warning.
    }
    return {
      ...DEFAULT_THRESHOLDS,
      providerQuotas: DEFAULT_PROVIDER_QUOTAS.map((r) => ({ ...r })),
    };
  }

  async function readDismissals(): Promise<QuotaGuardDismissals> {
    try {
      const state = await dismissals.read();
      if (state.status === "ready") return state.values;
    } catch {
      // Treat unreadable dismissal state as nothing dismissed.
    }
    return { quotaWindows: {}, agents: {} };
  }

  async function loadUsage(paseo: Paseo): Promise<QuotaProviderReport[]> {
    const now = Date.now();
    if (usageCache && now < usageCache.expiresAt) return usageCache.providers;
    if (usageInFlight) return usageInFlight;

    usageInFlight = (async () => {
      try {
        const payload = await paseo.providers.listUsage();
        const providers = mapProviders(payload.providers ?? []);
        usageCache = { expiresAt: Date.now() + USAGE_CACHE_TTL_MS, providers };
        return providers;
      } catch {
        usageCache = { expiresAt: Date.now() + USAGE_FAILURE_CACHE_TTL_MS, providers: [] };
        return [];
      } finally {
        usageInFlight = null;
      }
    })();
    return usageInFlight;
  }

  return async function handleQuotaStatus(
    input: RpcInput<typeof quotaStatusRpc>,
    context: PluginHandlerContext,
  ): Promise<QuotaStatusResult> {
    const now = Date.now();
    const { agentId } = input;
    const [cfg, quota, dismissalState] = await Promise.all([
      readSettings(),
      loadUsage(context.paseo),
      readDismissals(),
    ]);
    const thresholds: QuotaThresholds = {
      contextWarnTokens: cfg.contextWarnTokens,
      contextCriticalTokens: cfg.contextCriticalTokens,
      turnsWarn: cfg.turnsWarn,
      quotaWarnPct: cfg.quotaWarnPct,
    };

    const handle = context.paseo.agents.ref(agentId);
    let agent: AgentLike | null = null;
    let turns: number | null = null;
    let timelineEpoch: string | null = null;

    const cachedTurns = turnsCache.get(agentId);
    if (cachedTurns && now - cachedTurns.at < TURN_CACHE_TTL_MS) {
      turns = cachedTurns.turns;
      timelineEpoch = cachedTurns.epoch;
    } else {
      try {
        const payload = await handle.timeline.refetch({
          direction: "tail",
          limit: TIMELINE_LIMIT,
          projection: "projected",
        });
        agent = (payload.agent ?? null) as AgentLike | null;
        turns = countTurns(payload.entries ?? []);
        timelineEpoch = typeof payload.epoch === "string" ? payload.epoch : null;
        turnsCache.set(agentId, { turns, at: Date.now(), epoch: timelineEpoch });
      } catch {
        turns = cachedTurns?.turns ?? null;
        timelineEpoch = cachedTurns?.epoch ?? null;
      }
    }

    if (!agent) {
      try {
        const refreshed = await handle.refresh();
        agent = (refreshed?.agent ?? null) as AgentLike | null;
      } catch {
        agent = null;
      }
    }

    const usage = agent?.lastUsage;
    const contextTokens = contextTokensFromUsage(usage);
    const contextMaxTokens = positiveNumber(usage?.contextWindowMaxTokens);
    const peakContextTokens = rememberPeak(agentId, contextTokens);
    const runtimeSessionId = agent?.runtimeInfo?.sessionId;
    const sessionId =
      typeof runtimeSessionId === "string" && runtimeSessionId.length > 0
        ? runtimeSessionId
        : null;
    const sessionKey =
      sessionId || timelineEpoch ? `${sessionId ?? ""}:${timelineEpoch ?? ""}` : null;

    const filteredQuota: QuotaProviderReport[] = [];
    const matchedRules = new Map<string, ProviderQuotaRule>();
    if (cfg.quotaEnabled) {
      for (const provider of quota) {
        const rule = matchProviderRule(provider, cfg.providerQuotas);
        if (!rule) continue;
        matchedRules.set(provider.providerId, rule);
        const hadWindows = provider.windows.length > 0;
        const windows = provider.windows.filter((window) => {
          const dismissal = dismissalState.quotaWindows[
            quotaDismissalKey(provider.providerId, window.id)
          ];
          if (!dismissal) return true;
          if (!resetsAtMatches(dismissal.resetsAt ?? null, window.resetsAt)) {
            return true;
          }
          if (dismissal.resetsAt !== null) return false;
          return !(
            window.usedPct !== null &&
            window.usedPct >= rule.warnPct
          );
        });
        if (hadWindows && windows.length === 0) continue;
        filteredQuota.push({ ...provider, windows });
      }
    }

    let status: QuotaStatusResult["status"] = "ok";
    const reasons: string[] = [];
    const raise = (level: "warn" | "critical", reason: string) => {
      reasons.push(reason);
      if (level === "critical") status = "critical";
      else if (status === "ok") status = "warn";
    };

    const agentDismissal = dismissalState.agents[agentId];
    const sameSession = agentDismissal
      ? (agentDismissal.sessionKey ?? null) === sessionKey
      : false;
    const contextTier =
      !cfg.contextEnabled || contextTokens === null
        ? null
        : contextTokens >= thresholds.contextCriticalTokens
          ? "critical"
          : contextTokens >= thresholds.contextWarnTokens
            ? "warn"
            : null;
    const contextDismissed = Boolean(
      contextTier !== null &&
        sameSession &&
        agentDismissal &&
        (agentDismissal.contextTier === "critical" ||
          (agentDismissal.contextTier === "warn" && contextTier === "warn")),
    );
    if (contextTier !== null && !contextDismissed) {
      if (contextTier === "critical") {
        raise(
          "critical",
          `Context ${formatTokens(contextTokens)} ≥ ${formatTokens(thresholds.contextCriticalTokens)} critical threshold`,
        );
      } else {
        raise(
          "warn",
          `Context ${formatTokens(contextTokens)} ≥ ${formatTokens(thresholds.contextWarnTokens)} warning threshold`,
        );
      }
    }

    const turnsWarning = cfg.turnsEnabled && turns !== null && turns >= thresholds.turnsWarn;
    const turnsDismissed = Boolean(
      turnsWarning && sameSession && agentDismissal?.turns === true,
    );
    if (turnsWarning && !turnsDismissed) {
      raise("warn", `${turns} turns ≥ ${thresholds.turnsWarn} warning threshold`);
    }

    if (cfg.quotaEnabled) {
      for (const provider of filteredQuota) {
        const rule = matchedRules.get(provider.providerId);
        const warnPct = rule?.warnPct ?? cfg.quotaWarnPct;
        const criticalPct = rule?.criticalPct ?? cfg.quotaCriticalPct;
        for (const window of provider.windows) {
          if (window.usedPct === null) continue;
          const providerLabel = providerQuotaLabel(
            provider.providerId,
            provider.displayName,
          );
          const windowLabel = window.label || window.shortLabel || window.id;
          if (window.usedPct >= criticalPct) {
            raise(
              "critical",
              `${providerLabel} ${windowLabel} at ${formatPct(window.usedPct)}% (critical ≥ ${formatPct(criticalPct)}%)`,
            );
          } else if (window.usedPct >= warnPct) {
            raise(
              "warn",
              `${providerLabel} ${windowLabel} at ${formatPct(window.usedPct)}% (warn ≥ ${formatPct(warnPct)}%)`,
            );
          }
        }
      }
    }

    return {
      status,
      reasons,
      contextTokens,
      contextMaxTokens,
      peakContextTokens,
      turns,
      sessionKey,
      quota: filteredQuota,
      thresholds,
      updatedAt: new Date().toISOString(),
    };
  };
}
