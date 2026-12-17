import {
  type PluginComposerPillItemProps,
  type PluginComposerPillPopoverProps,
  useRpc,
  useSubscription,
} from "@getpaseo/plugin/client";
import { ComposerPill, ScrollView } from "@getpaseo/plugin/client/ui";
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

function bucketSymbol(bucket: CheckBucket): string {
  switch (bucket) {
    case "pass":
      return "✓";
    case "fail":
      return "✗";
    case "cancel":
      return "⊘";
    case "skipping":
      return "–";
    default:
      return "●";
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
    <View style={{ flex: 1, minHeight: 0, padding: 12, gap: 10 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={{ color: theme.colors.foreground, fontSize: base, fontWeight: "600" }}>
          GitHub Watch
        </Text>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: sm }}>
          {watches.length} {watches.length === 1 ? "item" : "items"}
        </Text>
      </View>

      <ScrollView style={{ flex: 1 }}>
        <View style={{ gap: 10 }}>
          {watches.length === 0 ? (
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: sm }}>
              No watched PRs or runs for this agent.
            </Text>
          ) : (
            watches.map((w) => (
              <View
                key={w.id}
                style={{
                  padding: 10,
                  borderRadius: 8,
                  backgroundColor: theme.colors.surface1,
                  gap: 6,
                }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <Pressable
                    accessibilityRole="link"
                    onPress={() => {
                      if (w.target.startsWith("http")) {
                        void Linking.openURL(w.target);
                      }
                    }}
                    style={{ flex: 1 }}
                  >
                    <Text
                      numberOfLines={1}
                      style={{ color: theme.colors.foreground, fontSize: base, fontWeight: "600" }}
                    >
                      {w.label}
                    </Text>
                  </Pressable>
                  <Text style={{ color: theme.colors.foregroundMuted, fontSize: sm }}>
                    {w.status === "watching" ? w.mode : w.status}
                  </Text>
                </View>

                <Text style={{ color: theme.colors.foregroundMuted, fontSize: sm }}>
                  {w.summary}
                </Text>

                {w.checks.length > 0 ? (
                  <View style={{ gap: 4, marginTop: 2 }}>
                    {w.checks.map((c, idx) => (
                      <Pressable
                        key={`${c.name}-${idx}`}
                        onPress={() => {
                          if (c.link.startsWith("http")) {
                            void Linking.openURL(c.link);
                          }
                        }}
                        style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
                      >
                        <Text style={{ color: theme.colors.foregroundMuted, fontSize: sm }}>
                          {bucketSymbol(c.bucket)}
                        </Text>
                        <Text
                          numberOfLines={1}
                          style={{ flex: 1, color: theme.colors.foreground, fontSize: sm }}
                        >
                          {c.workflow ? `${c.workflow} / ${c.name}` : c.name}
                        </Text>
                        <Text style={{ color: theme.colors.foregroundMuted, fontSize: sm }}>
                          {c.bucket}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}

                <View style={{ flexDirection: "row", gap: 12, marginTop: 4 }}>
                  {w.status === "watching" ? (
                    <>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => void refreshWatch({ watchId: w.id })}
                      >
                        <Text style={{ color: theme.colors.foregroundMuted, fontSize: sm }}>
                          Refresh
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => void cancelWatch({ watchId: w.id })}
                      >
                        <Text style={{ color: theme.colors.foregroundMuted, fontSize: sm }}>
                          Stop
                        </Text>
                      </Pressable>
                    </>
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => void dismissWatch({ watchId: w.id })}
                    >
                      <Text style={{ color: theme.colors.foregroundMuted, fontSize: sm }}>
                        Dismiss
                      </Text>
                    </Pressable>
                  )}
                </View>
              </View>
            ))
          )}
        </View>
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
