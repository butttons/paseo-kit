import {
  type PluginComposerPillPopoverProps,
  useComposers,
  useRpc,
  useSettings,
} from "@getpaseo/plugin/client";
import { Icon, ScrollView, useToast } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  quotaDismissalKey,
  quotaGuardDismissals,
  type QuotaGuardDismissals,
} from "../shared/dismissals";
import {
  formatExactNumber,
  formatPct,
} from "../shared/format";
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

function statusLabel(status: QuotaStatusResult["status"]): string {
  if (status === "critical") return "Critical";
  if (status === "warn") return "Warning";
  return "All clear";
}

function windowColor(
  quotaWindow: QuotaWindowReport,
  status: QuotaStatusResult,
  theme: PluginComposerPillPopoverProps["theme"],
): string {
  if (quotaWindow.usedPct === null) return theme.colors.foregroundMuted;
  if (quotaWindow.usedPct >= 100) return theme.colors.statusDanger;
  if (quotaWindow.usedPct >= status.thresholds.quotaWarnPct) return theme.colors.statusWarning;
  return theme.colors.foreground;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function QuotaGuardPopover({
  agentId,
  theme,
  layout,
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
  const toneColor =
    status?.status === "critical"
      ? theme.colors.statusDanger
      : theme.colors.statusWarning;

  const styles = useMemo(
    () => ({
      root: {
        flex: 1,
        minHeight: 0,
        backgroundColor: theme.colors.surface0,
      },
      header: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        justifyContent: "space-between" as const,
        paddingHorizontal: layout.compact ? 14 : 16,
        paddingTop: 12,
        paddingBottom: 10,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.border,
        gap: 10,
      },
      headerText: {
        flex: 1,
        minWidth: 0,
        gap: 4,
      },
      titleRow: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 8,
        flexWrap: "wrap" as const,
      },
      title: {
        color: theme.colors.foreground,
        fontSize: theme.fontSize?.base ?? 14,
        fontWeight: "600" as const,
      },
      statusBadge: {
        color: toneColor,
        borderColor: toneColor,
        borderWidth: 1,
        borderRadius: 999,
        paddingHorizontal: 7,
        paddingVertical: 1,
        fontSize: theme.fontSize?.sm ?? 12,
        fontWeight: "600" as const,
        overflow: "hidden" as const,
      },
      subtitle: {
        color: theme.colors.foregroundMuted,
        fontSize: theme.fontSize?.sm ?? 12,
      },
      closeButton: {
        width: 28,
        height: 28,
        alignItems: "center" as const,
        justifyContent: "center" as const,
        borderRadius: 8,
      },
      scroll: { flex: 1 },
      body: {
        padding: layout.compact ? 14 : 16,
        gap: 12,
      },
      sectionTitle: {
        color: theme.colors.foregroundMuted,
        fontSize: theme.fontSize?.sm ?? 12,
        fontWeight: "600" as const,
        textTransform: "uppercase" as const,
        letterSpacing: 0.5,
      },
      card: {
        backgroundColor: theme.colors.surface1,
        borderColor: theme.colors.border,
        borderWidth: 1,
        borderRadius: 10,
        padding: 10,
        gap: 8,
      },
      row: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        justifyContent: "space-between" as const,
        gap: 12,
      },
      rowLabel: {
        color: theme.colors.foregroundMuted,
        fontSize: theme.fontSize?.sm ?? 12,
        flexShrink: 1,
      },
      rowValue: {
        color: theme.colors.foreground,
        fontSize: theme.fontSize?.sm ?? 12,
        fontWeight: "600" as const,
        textAlign: "right" as const,
        flexShrink: 1,
      },
      muted: {
        color: theme.colors.foregroundMuted,
        fontSize: theme.fontSize?.sm ?? 12,
        lineHeight: 17,
      },
      reasonRow: {
        flexDirection: "row" as const,
        alignItems: "flex-start" as const,
        gap: 7,
      },
      reasonText: {
        color: theme.colors.foreground,
        fontSize: theme.fontSize?.sm ?? 12,
        lineHeight: 17,
        flex: 1,
      },
      providerHeader: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        justifyContent: "space-between" as const,
        gap: 8,
      },
      providerName: {
        color: theme.colors.foreground,
        fontSize: theme.fontSize?.sm ?? 12,
        fontWeight: "600" as const,
        flexShrink: 1,
      },
      providerStatus: {
        color: theme.colors.foregroundMuted,
        fontSize: theme.fontSize?.sm ?? 12,
        textTransform: "capitalize" as const,
      },
      windowRow: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        justifyContent: "space-between" as const,
        gap: 10,
      },
      windowText: {
        flex: 1,
        minWidth: 0,
        gap: 1,
      },
      windowLabel: {
        color: theme.colors.foreground,
        fontSize: theme.fontSize?.sm ?? 12,
      },
      windowMeta: {
        color: theme.colors.foregroundMuted,
        fontSize: theme.fontSize?.sm ?? 12,
      },
      windowPct: {
        fontSize: theme.fontSize?.sm ?? 12,
        fontWeight: "600" as const,
      },
      footer: {
        paddingHorizontal: layout.compact ? 14 : 16,
        paddingTop: 10,
        paddingBottom: layout.compact ? 14 : 12,
        borderTopWidth: 1,
        borderTopColor: theme.colors.border,
        gap: 8,
      },
      actionRow: {
        flexDirection: "row" as const,
        alignItems: "stretch" as const,
        gap: 8,
      },
      action: {
        flex: 1,
        flexDirection: "row" as const,
        alignItems: "center" as const,
        justifyContent: "center" as const,
        gap: 7,
        minHeight: 36,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 9,
        backgroundColor: theme.colors.accent,
      },
      actionDisabled: {
        opacity: 0.5,
      },
      actionLabel: {
        color: theme.colors.accentForeground,
        fontSize: theme.fontSize?.sm ?? 12,
        fontWeight: "600" as const,
      },
      dismissButton: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        justifyContent: "center" as const,
        minHeight: 36,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 9,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
      },
      dismissLabel: {
        color: theme.colors.foregroundMuted,
        fontSize: theme.fontSize?.sm ?? 12,
        fontWeight: "600" as const,
      },
    }),
    [theme, layout.compact, toneColor],
  );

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
        ? `${formatExactNumber(status.contextTokens)} / ${formatExactNumber(status.contextMaxTokens)} tokens`
        : `${formatExactNumber(status.contextTokens)} tokens`
    : "—";

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>Quota Guard</Text>
            {status ? (
              <Text style={styles.statusBadge}>{statusLabel(status.status)}</Text>
            ) : null}
          </View>
          <Text style={styles.subtitle}>
            {status
              ? `Updated ${new Date(status.updatedAt).toLocaleTimeString()}`
              : "Checking agent usage"}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close quota details"
          onPress={close}
          style={styles.closeButton}
        >
          <Icon name="X" size={16} color={theme.colors.foregroundMuted} />
        </Pressable>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.body}>
        {!status && query.isError ? (
          <Text style={[styles.muted, { color: theme.colors.statusDanger }]}>
            Could not read quota status: {errorMessage(query.error)}
          </Text>
        ) : null}

        {!status && !query.isError ? (
          <Text style={styles.muted}>Checking context and provider quotas…</Text>
        ) : null}

        {status ? (
          <>
            <View style={{ gap: 6 }}>
              <Text style={styles.sectionTitle}>Context</Text>
              <View style={styles.card}>
                <View style={styles.row}>
                  <Text style={styles.rowLabel}>Current</Text>
                  <Text style={styles.rowValue}>{contextValue}</Text>
                </View>
                <View style={styles.row}>
                  <Text style={styles.rowLabel}>Peak observed</Text>
                  <Text style={styles.rowValue}>
                    {status.peakContextTokens === null
                      ? "—"
                      : `${formatExactNumber(status.peakContextTokens)} tokens`}
                  </Text>
                </View>
                <View style={styles.row}>
                  <Text style={styles.rowLabel}>Turns</Text>
                  <Text style={styles.rowValue}>
                    {status.turns === null
                      ? "Unknown"
                      : `${status.turns} (warn at ${status.thresholds.turnsWarn})`}
                  </Text>
                </View>
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={styles.sectionTitle}>Guardrails</Text>
              <View style={styles.card}>
                {status.reasons.length === 0 ? (
                  <Text style={[styles.muted, { color: theme.colors.statusSuccess }]}>
                    No active warnings.
                  </Text>
                ) : (
                  status.reasons.map((reason, index) => (
                    <View
                      key={`${index}-${reason}`}
                      style={styles.reasonRow}
                    >
                      <Icon
                        name={toneColor === theme.colors.statusDanger ? "OctagonAlert" : "TriangleAlert"}
                        size={13}
                        color={toneColor}
                      />
                      <Text style={styles.reasonText}>{reason}</Text>
                    </View>
                  ))
                )}
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={styles.sectionTitle}>Provider quotas</Text>
              {status.quota.length === 0 ? (
                <View style={styles.card}>
                  <Text style={styles.muted}>
                    No Claude or Antigravity quota reports are available. Antigravity usage is
                    fetched manually from Paseo Usage; refresh it there to populate these windows.
                  </Text>
                </View>
              ) : (
                status.quota.map((provider, index) => (
                  <ProviderCard
                    key={`${provider.providerId}-${index}`}
                    provider={provider}
                    status={status}
                    styles={styles}
                    theme={theme}
                  />
                ))
              )}
            </View>
          </>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        <View style={styles.actionRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Insert /compact into the composer"
            accessibilityState={{ disabled: !compactAvailable }}
            disabled={!compactAvailable}
            onPress={() => void insertCompact()}
            style={[styles.action, !compactAvailable ? styles.actionDisabled : null]}
          >
            <Icon name="Scissors" size={15} color={theme.colors.accentForeground} />
            <Text style={styles.actionLabel}>Insert /compact</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss current quota warnings"
            accessibilityState={{ disabled: !dismissAvailable }}
            disabled={!dismissAvailable}
            onPress={() => void dismissWarnings()}
            style={[
              styles.dismissButton,
              !dismissAvailable ? styles.actionDisabled : null,
            ]}
          >
            <Text style={styles.dismissLabel}>
              {dismissing ? "Dismissing…" : "Dismiss"}
            </Text>
          </Pressable>
        </View>
        {!compactAvailable ? (
          <Text style={styles.muted}>
            The agent composer is not available right now.
          </Text>
        ) : null}
      </View>
    </View>
  );
}

interface ProviderCardProps {
  provider: QuotaProviderReport;
  status: QuotaStatusResult;
  styles: Record<string, object>;
  theme: PluginComposerPillPopoverProps["theme"];
}

function ProviderCard({ provider, status, styles, theme }: ProviderCardProps) {
  const title = provider.planLabel
    ? `${provider.displayName} · ${provider.planLabel}`
    : provider.displayName;
  return (
    <View style={styles.card}>
      <View style={styles.providerHeader}>
        <Text style={styles.providerName}>{title}</Text>
        <Text style={styles.providerStatus}>{provider.status}</Text>
      </View>
      {provider.windows.length === 0 ? (
        <Text style={styles.muted}>
          {provider.error ||
            (provider.status === "available"
              ? "No quota windows reported."
              : "Quota is unavailable for this login.")}
        </Text>
      ) : (
        provider.windows.map((quotaWindow, index) => {
          const reset = formatReset(quotaWindow.resetsAt);
          return (
            <View key={`${quotaWindow.id}-${index}`} style={styles.windowRow}>
              <View style={styles.windowText}>
                <Text numberOfLines={1} style={styles.windowLabel}>
                  {quotaWindow.label}
                </Text>
                {reset ? <Text style={styles.windowMeta}>{reset}</Text> : null}
              </View>
              <Text
                style={[
                  styles.windowPct,
                  { color: windowColor(quotaWindow, status, theme) },
                ]}
              >
                {quotaWindow.usedPct === null ? "—" : `${formatPct(quotaWindow.usedPct)}%`}
              </Text>
            </View>
          );
        })
      )}
    </View>
  );
}
