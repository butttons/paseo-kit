import {
  type PluginComposerPillItemProps,
  type PluginComposerPillPopoverProps,
  useRpc,
  useSubscription,
} from "@getpaseo/plugin/client";
import { ComposerPill, Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import {
  type CheckBucket,
  type WatchEntry,
  cancelWatchRpc,
  dismissWatchRpc,
  refreshWatchRpc,
  watchEventsSub,
} from "../shared/watch";

function useAgentWatches(agentId: string): WatchEntry[] {
  const [watches, setWatches] = useState<WatchEntry[]>([]);
  useSubscription(
    watchEventsSub,
    { agentId },
    (event) => {
      setWatches(event.watches);
    },
  );
  return watches;
}

function bucketMeta(
  bucket: CheckBucket,
  theme: PluginComposerPillPopoverProps["theme"],
): { icon: string; color: string; label: string } {
  switch (bucket) {
    case "pass":
      return { icon: "CheckCircle2", color: theme.colors.statusSuccess, label: "pass" };
    case "fail":
      return { icon: "XCircle", color: theme.colors.statusDanger, label: "fail" };
    case "cancel":
      return { icon: "Ban", color: theme.colors.foregroundMuted, label: "cancel" };
    case "skipping":
      return { icon: "MinusCircle", color: theme.colors.foregroundMuted, label: "skip" };
    default:
      return { icon: "CircleDot", color: theme.colors.statusWarning, label: "pending" };
  }
}

function watchStatusMeta(
  watch: WatchEntry,
  theme: PluginComposerPillPopoverProps["theme"],
): { label: string; color: string } {
  switch (watch.status) {
    case "watching":
      return { label: "Watching", color: theme.colors.statusWarning };
    case "passed":
      return { label: "Passed", color: theme.colors.statusSuccess };
    case "failed":
      return { label: "Failed", color: theme.colors.statusDanger };
    default:
      return { label: "Cancelled", color: theme.colors.foregroundMuted };
  }
}

function pillSummary(watches: WatchEntry[]): { icon: string; label: string } {
  const active = watches.filter((w) => w.status === "watching");
  if (active.length === 1) {
    const w = active[0];
    const done = w.checks.filter((c) => c.bucket !== "pending").length;
    const total = w.checks.length;
    const detail = total > 0 ? `${done}/${total}` : "waiting";
    return { icon: "Activity", label: `${w.label} · ${detail}` };
  }
  if (active.length > 1) {
    return { icon: "Activity", label: `${active.length} checks running` };
  }

  const latest = watches[0];
  if (latest.status === "passed") {
    return { icon: "CheckCircle2", label: `${latest.label} · passed` };
  }
  if (latest.status === "failed") {
    return { icon: "XCircle", label: `${latest.label} · failed` };
  }
  return { icon: "GitPullRequest", label: `${latest.label} · ${latest.status}` };
}

export function GhWatchPopover({ theme, agentId }: PluginComposerPillPopoverProps) {
  const watches = useAgentWatches(agentId);
  const cancelWatch = useRpc(cancelWatchRpc);
  const dismissWatch = useRpc(dismissWatchRpc);
  const refreshWatch = useRpc(refreshWatchRpc);

  const sm = theme.fontSize?.sm ?? 12;
  const base = theme.fontSize?.base ?? 14;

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
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
          <Icon name="GitPullRequest" size={14} color={theme.colors.foregroundMuted} />
          <Text style={{ color: theme.colors.foreground, fontSize: base, fontWeight: "600" }}>
            GitHub Watch
          </Text>
        </View>
        <View
          style={{
            paddingHorizontal: 8,
            paddingVertical: 2,
            borderRadius: 999,
            backgroundColor: theme.colors.surface1,
            borderWidth: 1,
            borderColor: theme.colors.border,
          }}
        >
          <Text
            style={{
              color: theme.colors.foregroundMuted,
              fontSize: 11,
              fontWeight: "500",
              fontVariant: ["tabular-nums"],
            }}
          >
            {watches.length} {watches.length === 1 ? "watch" : "watches"}
          </Text>
        </View>
      </View>

      {/* Body */}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 10 }}>
        {watches.length === 0 ? (
          <View style={{ paddingVertical: 24, alignItems: "center", gap: 6 }}>
            <Icon name="GitPullRequest" size={20} color={theme.colors.foregroundMuted} />
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: sm }}>
              No watched PRs or runs for this agent.
            </Text>
          </View>
        ) : (
          watches.map((w) => {
            const meta = watchStatusMeta(w, theme);
            const hasLink = w.target.startsWith("http");
            const doneCount = w.checks.filter((c) => c.bucket !== "pending").length;

            return (
              <View
                key={w.id}
                style={{
                  padding: 12,
                  borderRadius: 10,
                  backgroundColor: theme.colors.surface1,
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                  gap: 9,
                }}
              >
                {/* Title + Status pill */}
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <Pressable
                    accessibilityRole={hasLink ? "link" : "button"}
                    disabled={!hasLink}
                    onPress={() => {
                      if (hasLink) void Linking.openURL(w.target);
                    }}
                    style={({ pressed }) => ({
                      flex: 1,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 5,
                      opacity: hasLink && pressed ? 0.7 : 1,
                    })}
                  >
                    <Text
                      numberOfLines={1}
                      style={{
                        flexShrink: 1,
                        color: theme.colors.foreground,
                        fontSize: base,
                        fontWeight: "600",
                      }}
                    >
                      {w.label}
                    </Text>
                    {hasLink ? (
                      <Icon name="ExternalLink" size={11} color={theme.colors.foregroundMuted} />
                    ) : null}
                  </Pressable>

                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 5,
                        paddingHorizontal: 8,
                        paddingVertical: 3,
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
                          backgroundColor: meta.color,
                        }}
                      />
                      <Text style={{ color: meta.color, fontSize: 11, fontWeight: "600" }}>
                        {meta.label}
                      </Text>
                    </View>
                    {w.status === "watching" ? (
                      <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
                        {w.mode}
                      </Text>
                    ) : null}
                  </View>
                </View>

                {/* Summary bar */}
                {w.summary ? (
                  <View
                    style={{
                      paddingHorizontal: 8,
                      paddingVertical: 5,
                      borderRadius: 6,
                      backgroundColor: theme.colors.surface0,
                      borderWidth: 1,
                      borderColor: theme.colors.border,
                    }}
                  >
                    <Text
                      numberOfLines={2}
                      style={{
                        color: theme.colors.foregroundMuted,
                        fontSize: 11,
                      }}
                    >
                      {w.summary}
                    </Text>
                  </View>
                ) : null}

                {/* Checks list */}
                {w.checks.length > 0 ? (
                  <View
                    style={{
                      borderRadius: 8,
                      backgroundColor: theme.colors.surface0,
                      borderWidth: 1,
                      borderColor: theme.colors.border,
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      gap: 6,
                    }}
                  >
                    {w.checks.map((c, idx) => {
                      const checkMeta = bucketMeta(c.bucket, theme);
                      const checkLinkable = c.link.startsWith("http");
                      return (
                        <Pressable
                          key={`${c.name}-${idx}`}
                          disabled={!checkLinkable}
                          onPress={() => {
                            if (checkLinkable) void Linking.openURL(c.link);
                          }}
                          style={({ pressed }) => ({
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 7,
                            paddingVertical: 2,
                            opacity: checkLinkable && pressed ? 0.7 : 1,
                          })}
                        >
                          <Icon name={checkMeta.icon} size={13} color={checkMeta.color} />
                          <Text
                            numberOfLines={1}
                            style={{ flex: 1, color: theme.colors.foreground, fontSize: 11 }}
                          >
                            {c.workflow ? `${c.workflow} / ${c.name}` : c.name}
                          </Text>
                          <Text
                            style={{
                              color: checkMeta.color,
                              fontSize: 10,
                              fontWeight: "600",
                              fontFamily: "monospace",
                            }}
                          >
                            {checkMeta.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}

                {/* Footer action bar */}
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                    paddingTop: 2,
                  }}
                >
                  <Text
                    style={{
                      color: theme.colors.foregroundMuted,
                      fontSize: 11,
                      fontVariant: ["tabular-nums"],
                    }}
                  >
                    {w.checks.length > 0
                      ? `${doneCount}/${w.checks.length} ${w.checks.length === 1 ? "check" : "checks"} complete`
                      : "Waiting for checks..."}
                  </Text>

                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    {w.status === "watching" ? (
                      <>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => void refreshWatch({ watchId: w.id })}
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
                            opacity: pressed ? 0.7 : 1,
                          })}
                        >
                          <Icon name="RefreshCw" size={11} color={theme.colors.foregroundMuted} />
                          <Text
                            style={{
                              color: theme.colors.foreground,
                              fontSize: 11,
                              fontWeight: "500",
                            }}
                          >
                            Refresh
                          </Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => void cancelWatch({ watchId: w.id })}
                          style={({ pressed }) => ({
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 5,
                            paddingHorizontal: 10,
                            paddingVertical: 5,
                            borderRadius: 6,
                            backgroundColor: theme.colors.surface0,
                            borderWidth: 1,
                            borderColor: theme.colors.statusDanger,
                            opacity: pressed ? 0.7 : 1,
                          })}
                        >
                          <Icon name="Square" size={11} color={theme.colors.statusDanger} />
                          <Text
                            style={{
                              color: theme.colors.statusDanger,
                              fontSize: 11,
                              fontWeight: "600",
                            }}
                          >
                            Stop
                          </Text>
                        </Pressable>
                      </>
                    ) : (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => void dismissWatch({ watchId: w.id })}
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
                          opacity: pressed ? 0.7 : 1,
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
                          Dismiss
                        </Text>
                      </Pressable>
                    )}
                  </View>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

export function GhWatchPill({ agentId, openPopover }: PluginComposerPillItemProps) {
  const watches = useAgentWatches(agentId);
  if (watches.length === 0) return null;

  const { icon, label } = pillSummary(watches);
  return (
    <ComposerPill
      icon={icon}
      label={label}
      onPress={() => openPopover(GhWatchPopover)}
    />
  );
}
