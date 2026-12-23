import {
  type PluginComposerPillPopoverProps,
  useComposers,
  useRpc,
  useSettings,
} from "@getpaseo/plugin/client";
import { Icon, ScrollView, useToast } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  quotaDismissalKey,
  quotaGuardDismissals,
  type QuotaGuardDismissals,
} from "../shared/dismissals";
import { formatExactNumber, formatPct } from "../shared/format";
import {
  quotaStatusRpc,
  type QuotaProviderReport,
  type QuotaStatusResult,
  type QuotaWindowReport,
} from "../shared/status";

function formatReset(resetsAt: string | null): string | null {
  if (!resetsAt) return null;
  const time = Date.parse(resetsAt);
  if (!Number.isFinite(time)) return null;
  const diffMs = time - Date.now();
  if (diffMs <= 0) return "Resets now";
  const minutes = Math.round(diffMs / 60_000);
  if (minutes < 60) return `Resets in ${Math.max(1, minutes)}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `Resets in ${hours}h`;
  const days = Math.round(hours / 24);
  return `Resets in ${days}d`;
}

function statusMeta(
  status: QuotaStatusResult["status"],
  theme: PluginComposerPillPopoverProps["theme"],
): { label: string; color: string } {
  if (status === "critical") {
    return { label: "Critical", color: theme.colors.statusDanger };
  }
  if (status === "warn") {
    return { label: "Warning", color: theme.colors.statusWarning };
  }
  return { label: "All clear", color: theme.colors.statusSuccess };
}

function windowColor(
  quotaWindow: QuotaWindowReport,
  status: QuotaStatusResult,
  theme: PluginComposerPillPopoverProps["theme"],
): string {
  if (quotaWindow.usedPct === null) return theme.colors.foregroundMuted;
  if (quotaWindow.usedPct >= 100) return theme.colors.statusDanger;
  if (quotaWindow.usedPct >= status.thresholds.quotaWarnPct) return theme.colors.statusWarning;
  return theme.colors.statusSuccess;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function QuotaGuardPopover({
  agentId,
  theme,
  close,
}: PluginComposerPillPopoverProps) {
  const getStatus = useRpc(quotaStatusRpc);
  const toast = useToast();
  const composers = useComposers({ agentId });
  const dismissalSettings = useSettings(quotaGuardDismissals);
  const [dismissing, setDismissing] = useState(false);
  const query = useQuery({
    queryKey: ["quota-guard", "status", agentId],
    queryFn: () => getStatus({ agentId }),
    staleTime: 10_000,
    retry: false,
  });
  const status = query.data;
  const sm = theme.fontSize?.sm ?? 12;
  const base = theme.fontSize?.base ?? 14;
  const meta = status ? statusMeta(status.status, theme) : null;
  const toneColor = meta?.color ?? theme.colors.statusWarning;

  async function insertCompact() {
    const composer = composers[0];
    if (!composer) {
      toast.error("The agent composer is not available right now.");
      return;
    }
    try {
      composer.insertText("/compact");
      await composer.focus();
      toast.show("Inserted /compact", { variant: "success" });
      close();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  async function dismissWarnings() {
    if (!status) return;
    if (dismissalSettings.status !== "ready") {
      toast.error("Dismissal settings are still loading.");
      return;
    }
    const dismissedAt = new Date().toISOString();
    const next: QuotaGuardDismissals = {
      quotaWindows: { ...dismissalSettings.values.quotaWindows },
      agents: { ...dismissalSettings.values.agents },
    };

    for (const provider of status.quota) {
      for (const quotaWindow of provider.windows) {
        if (
          quotaWindow.usedPct === null ||
          quotaWindow.usedPct < status.thresholds.quotaWarnPct
        ) {
          continue;
        }
        next.quotaWindows[
          quotaDismissalKey(provider.providerId, quotaWindow.id)
        ] = {
          resetsAt: quotaWindow.resetsAt,
          dismissedAt,
        };
      }
    }

    const existing = dismissalSettings.values.agents[agentId];
    const existingSessionMatches =
      existing !== undefined &&
      (existing.sessionKey ?? null) === status.sessionKey;
    let contextTier: "warn" | "critical" | null = null;
    let turns = false;
    if (existing !== undefined && existingSessionMatches) {
      contextTier = existing.contextTier ?? null;
      turns = existing.turns;
    }
    if (status.contextTokens !== null) {
      if (status.contextTokens >= status.thresholds.contextCriticalTokens) {
        contextTier = "critical";
      } else if (status.contextTokens >= status.thresholds.contextWarnTokens) {
        contextTier = "warn";
      }
    }
    if (status.turns !== null && status.turns >= status.thresholds.turnsWarn) {
      turns = true;
    }
    if (contextTier !== null || turns) {
      next.agents[agentId] = {
        contextTier,
        sessionKey: status.sessionKey,
        turns,
        dismissedAt,
      };
    } else if (existing !== undefined && !existingSessionMatches) {
      delete next.agents[agentId];
    }

    setDismissing(true);
    try {
      const saved = await dismissalSettings.save(
        next,
        dismissalSettings.revision,
      );
      if (!saved) {
        toast.error("Could not save dismissal.");
        return;
      }
      toast.show("Warning dismissed", { variant: "success" });
      await query.refetch();
      close();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setDismissing(false);
    }
  }

  const compactAvailable = composers.length > 0;
  const dismissAvailable =
    status !== null &&
    !dismissing &&
    dismissalSettings.status === "ready";
  const contextValue = status
    ? status.contextTokens === null
      ? "Unknown"
      : status.contextMaxTokens !== null
        ? `${formatExactNumber(status.contextTokens)} / ${formatExactNumber(status.contextMaxTokens)}`
        : `${formatExactNumber(status.contextTokens)} tokens`
    : "—";

  return (
    <View style={{ flex: 1, minHeight: 0, backgroundColor: theme.colors.surface0 }}>
      {/* Header */}
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          paddingHorizontal: 14,
          paddingVertical: 11,
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.border,
          gap: 8,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
          <Icon name="Gauge" size={14} color={theme.colors.foregroundMuted} />
          <Text style={{ color: theme.colors.foreground, fontSize: base, fontWeight: "600" }}>
            Quota Guard
          </Text>
        </View>

        {meta ? (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 5,
              paddingHorizontal: 8,
              paddingVertical: 3,
              borderRadius: 999,
              backgroundColor: theme.colors.surface1,
              borderWidth: 1,
              borderColor: theme.colors.border,
            }}
          >
            <View
              style={{
                width: 6,
                height: 6,
                borderRadius: 3,
                backgroundColor: meta.color,
              }}
            />
            <Text style={{ color: meta.color, fontSize: 11, fontWeight: "600" }}>
              {meta.label}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Body */}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 10 }}>
        {!status && query.isError ? (
          <View
            style={{
              padding: 12,
              borderRadius: 10,
              backgroundColor: theme.colors.surface1,
              borderWidth: 1,
              borderColor: theme.colors.statusDanger,
            }}
          >
            <Text style={{ color: theme.colors.statusDanger, fontSize: sm, lineHeight: 17 }}>
              Could not read quota status: {errorMessage(query.error)}
            </Text>
          </View>
        ) : null}

        {!status && !query.isError ? (
          <View style={{ paddingVertical: 24, alignItems: "center", gap: 6 }}>
            <Icon name="Gauge" size={20} color={theme.colors.foregroundMuted} />
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: sm }}>
              Checking context and provider quotas...
            </Text>
          </View>
        ) : null}

        {status ? (
          <>
            {/* Context Card */}
            <View
              style={{
                padding: 12,
                borderRadius: 10,
                backgroundColor: theme.colors.surface1,
                borderWidth: 1,
                borderColor: theme.colors.border,
                gap: 8,
              }}
            >
              <Text
                style={{
                  color: theme.colors.foregroundMuted,
                  fontSize: 11,
                  fontWeight: "600",
                  textTransform: "uppercase",
                  letterSpacing: 0.6,
                }}
              >
                Context
              </Text>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                <Text style={{ color: theme.colors.foregroundMuted, fontSize: sm }}>Current</Text>
                <Text
                  style={{
                    color: theme.colors.foreground,
                    fontSize: sm,
                    fontWeight: "600",
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {contextValue}
                </Text>
              </View>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                <Text style={{ color: theme.colors.foregroundMuted, fontSize: sm }}>Peak observed</Text>
                <Text
                  style={{
                    color: theme.colors.foreground,
                    fontSize: sm,
                    fontWeight: "600",
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {status.peakContextTokens === null
                    ? "—"
                    : `${formatExactNumber(status.peakContextTokens)} tokens`}
                </Text>
              </View>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                <Text style={{ color: theme.colors.foregroundMuted, fontSize: sm }}>Turns</Text>
                <Text
                  style={{
                    color: theme.colors.foreground,
                    fontSize: sm,
                    fontWeight: "600",
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {status.turns === null
                    ? "Unknown"
                    : `${status.turns} (warn at ${status.thresholds.turnsWarn})`}
                </Text>
              </View>
            </View>

            {/* Guardrails Card */}
            <View
              style={{
                padding: 12,
                borderRadius: 10,
                backgroundColor: theme.colors.surface1,
                borderWidth: 1,
                borderColor: theme.colors.border,
                gap: 8,
              }}
            >
              <Text
                style={{
                  color: theme.colors.foregroundMuted,
                  fontSize: 11,
                  fontWeight: "600",
                  textTransform: "uppercase",
                  letterSpacing: 0.6,
                }}
              >
                Guardrails
              </Text>
              {status.reasons.length === 0 ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Icon name="CheckCircle2" size={13} color={theme.colors.statusSuccess} />
                  <Text style={{ color: theme.colors.statusSuccess, fontSize: sm }}>
                    No active warnings.
                  </Text>
                </View>
              ) : (
                <View
                  style={{
                    borderRadius: 8,
                    backgroundColor: theme.colors.surface0,
                    borderWidth: 1,
                    borderColor: theme.colors.border,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    gap: 6,
                  }}
                >
                  {status.reasons.map((reason, index) => (
                    <View
                      key={`${index}-${reason}`}
                      style={{ flexDirection: "row", alignItems: "flex-start", gap: 7 }}
                    >
                      <View style={{ paddingTop: 2 }}>
                        <Icon
                          name={toneColor === theme.colors.statusDanger ? "OctagonAlert" : "TriangleAlert"}
                          size={13}
                          color={toneColor}
                        />
                      </View>
                      <Text style={{ flex: 1, color: theme.colors.foreground, fontSize: sm, lineHeight: 17 }}>
                        {reason}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>

            {/* Provider Quotas */}
            {status.quota.length === 0 ? (
              <View
                style={{
                  padding: 12,
                  borderRadius: 10,
                  backgroundColor: theme.colors.surface1,
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                  gap: 6,
                }}
              >
                <Text
                  style={{
                    color: theme.colors.foregroundMuted,
                    fontSize: 11,
                    fontWeight: "600",
                    textTransform: "uppercase",
                    letterSpacing: 0.6,
                  }}
                >
                  Provider Quotas
                </Text>
                <Text style={{ color: theme.colors.foregroundMuted, fontSize: sm, lineHeight: 17 }}>
                  No Claude or Antigravity quota reports are available. Refresh usage in Paseo Usage to populate these windows.
                </Text>
              </View>
            ) : (
              status.quota.map((provider, index) => (
                <ProviderCard
                  key={`${provider.providerId}-${index}`}
                  provider={provider}
                  status={status}
                  theme={theme}
                />
              ))
            )}
          </>
        ) : null}
      </ScrollView>

      {/* Footer action bar matching bg-watch */}
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          paddingHorizontal: 14,
          paddingVertical: 10,
          borderTopWidth: 1,
          borderTopColor: theme.colors.border,
          gap: 8,
        }}
      >
        <Text
          numberOfLines={1}
          style={{
            flex: 1,
            color: theme.colors.foregroundMuted,
            fontSize: 11,
            fontVariant: ["tabular-nums"],
          }}
        >
          {status
            ? `Updated ${new Date(status.updatedAt).toLocaleTimeString()}`
            : "Checking..."}
        </Text>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Insert /compact into the composer"
            accessibilityState={{ disabled: !compactAvailable }}
            disabled={!compactAvailable}
            onPress={() => void insertCompact()}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 5,
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 6,
              backgroundColor: theme.colors.accent,
              borderWidth: 1,
              borderColor: theme.colors.accent,
              opacity: !compactAvailable ? 0.45 : pressed ? 0.7 : 1,
            })}
          >
            <Icon name="Scissors" size={12} color={theme.colors.accentForeground} />
            <Text
              style={{
                color: theme.colors.accentForeground,
                fontSize: 11,
                fontWeight: "600",
              }}
            >
              /compact
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss current quota warnings"
            accessibilityState={{ disabled: !dismissAvailable }}
            disabled={!dismissAvailable}
            onPress={() => void dismissWarnings()}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 5,
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 6,
              backgroundColor: theme.colors.surface0,
              borderWidth: 1,
              borderColor: theme.colors.border,
              opacity: !dismissAvailable ? 0.45 : pressed ? 0.7 : 1,
            })}
          >
            <Icon name="X" size={12} color={theme.colors.foregroundMuted} />
            <Text
              style={{
                color: theme.colors.foreground,
                fontSize: 11,
                fontWeight: "500",
              }}
            >
              {dismissing ? "Dismissing..." : "Dismiss"}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

interface ProviderCardProps {
  provider: QuotaProviderReport;
  status: QuotaStatusResult;
  theme: PluginComposerPillPopoverProps["theme"];
}

function ProviderCard({ provider, status, theme }: ProviderCardProps) {
  const sm = theme.fontSize?.sm ?? 12;
  const title = provider.planLabel
    ? `${provider.displayName} · ${provider.planLabel}`
    : provider.displayName;
  const statusDotColor =
    provider.status === "available"
      ? theme.colors.statusSuccess
      : theme.colors.foregroundMuted;

  return (
    <View
      style={{
        padding: 12,
        borderRadius: 10,
        backgroundColor: theme.colors.surface1,
        borderWidth: 1,
        borderColor: theme.colors.border,
        gap: 9,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <Text
          numberOfLines={1}
          style={{
            flex: 1,
            color: theme.colors.foreground,
            fontSize: sm,
            fontWeight: "600",
          }}
        >
          {title}
        </Text>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 5,
            paddingHorizontal: 8,
            paddingVertical: 2,
            borderRadius: 999,
            backgroundColor: theme.colors.surface0,
            borderWidth: 1,
            borderColor: theme.colors.border,
          }}
        >
          <View
            style={{
              width: 6,
              height: 6,
              borderRadius: 3,
              backgroundColor: statusDotColor,
            }}
          />
          <Text
            style={{
              color: theme.colors.foregroundMuted,
              fontSize: 10,
              fontWeight: "600",
              textTransform: "capitalize",
            }}
          >
            {provider.status}
          </Text>
        </View>
      </View>

      {provider.windows.length === 0 ? (
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: sm, lineHeight: 17 }}>
          {provider.error ||
            (provider.status === "available"
              ? "No quota windows reported."
              : "Quota is unavailable for this login.")}
        </Text>
      ) : (
        <View
          style={{
            borderRadius: 8,
            backgroundColor: theme.colors.surface0,
            borderWidth: 1,
            borderColor: theme.colors.border,
            paddingHorizontal: 10,
            paddingVertical: 8,
            gap: 8,
          }}
        >
          {provider.windows.map((quotaWindow, index) => {
            const reset = formatReset(quotaWindow.resetsAt);
            const pctColor = windowColor(quotaWindow, status, theme);
            const pctValue = quotaWindow.usedPct === null ? 0 : Math.min(100, Math.max(0, quotaWindow.usedPct));
            return (
              <View key={`${quotaWindow.id}-${index}`} style={{ gap: 4 }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                  }}
                >
                  <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Text numberOfLines={1} style={{ color: theme.colors.foreground, fontSize: sm }}>
                      {quotaWindow.label}
                    </Text>
                    {reset ? (
                      <Text numberOfLines={1} style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
                        · {reset}
                      </Text>
                    ) : null}
                  </View>
                  <Text
                    style={{
                      color: pctColor,
                      fontSize: sm,
                      fontWeight: "600",
                      fontVariant: ["tabular-nums"],
                    }}
                  >
                    {quotaWindow.usedPct === null ? "—" : `${formatPct(quotaWindow.usedPct)}%`}
                  </Text>
                </View>
                {quotaWindow.usedPct !== null ? (
                  <View
                    style={{
                      height: 3,
                      borderRadius: 2,
                      backgroundColor: theme.colors.surface2,
                      overflow: "hidden",
                    }}
                  >
                    <View
                      style={{
                        height: 3,
                        width: `${Math.round(pctValue)}%`,
                        backgroundColor: pctColor,
                      }}
                    />
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}
