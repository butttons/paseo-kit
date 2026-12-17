import {
  type PluginComposerPillItemProps,
  type PluginComposerPillPopoverProps,
  useRpc,
  useSubscription,
} from "@getpaseo/plugin/client";
import { ComposerPill, Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { type BgJob, dismissJobRpc, jobsSub, stopJobRpc } from "../shared/jobs";

function useAgentJobs(agentId: string): BgJob[] {
  const [jobs, setJobs] = useState<BgJob[]>([]);
  useSubscription(jobsSub, { agentId }, (event) => {
    setJobs(event.jobs);
  });
  return jobs;
}

function useNowTick(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

function formatElapsed(startMs: number, endMs: number): string {
  const totalSec = Math.max(0, Math.floor((endMs - startMs) / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins === 0) return `${secs}s`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs === 0) return `${mins}m ${secs}s`;
  return `${hrs}h ${remMins}m`;
}

function pillSummary(jobs: BgJob[], now: number): { icon: string; label: string } {
  const running = jobs.filter((j) => j.status === "running");
  if (running.length === 1) {
    const j = running[0];
    return { icon: "Terminal", label: `${j.label} · ${formatElapsed(j.startedAt, now)}` };
  }
  if (running.length > 1) {
    return { icon: "Terminal", label: `${running.length} jobs running` };
  }

  const latest = jobs[0];
  if (latest.status === "succeeded") {
    return { icon: "CheckCircle2", label: `${latest.label} · done` };
  }
  if (latest.status === "failed") {
    return { icon: "XCircle", label: `${latest.label} · exit ${latest.exitCode ?? 1}` };
  }
  return { icon: "Square", label: `${latest.label} · stopped` };
}

function statusMeta(
  job: BgJob,
  theme: PluginComposerPillPopoverProps["theme"],
): { label: string; color: string } {
  switch (job.status) {
    case "running":
      return { label: "Running", color: theme.colors.statusWarning };
    case "succeeded":
      return { label: "Succeeded", color: theme.colors.statusSuccess };
    case "failed":
      return { label: `Failed (${job.exitCode ?? 1})`, color: theme.colors.statusDanger };
    default:
      return { label: "Stopped", color: theme.colors.foregroundMuted };
  }
}

export function BgWatchPopover({ theme, agentId }: PluginComposerPillPopoverProps) {
  const jobs = useAgentJobs(agentId);
  const hasRunning = jobs.some((j) => j.status === "running");
  const now = useNowTick(hasRunning);
  const stopJob = useRpc(stopJobRpc);
  const dismissJob = useRpc(dismissJobRpc);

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
          <Icon name="Terminal" size={14} color={theme.colors.foregroundMuted} />
          <Text style={{ color: theme.colors.foreground, fontSize: base, fontWeight: "600" }}>
            Background Jobs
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
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11, fontWeight: "500" }}>
            {jobs.length} {jobs.length === 1 ? "job" : "jobs"}
          </Text>
        </View>
      </View>

      {/* Body */}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 10 }}>
        {jobs.length === 0 ? (
          <View style={{ paddingVertical: 24, alignItems: "center", gap: 6 }}>
            <Icon name="Terminal" size={20} color={theme.colors.foregroundMuted} />
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: sm }}>
              No background jobs for this agent.
            </Text>
          </View>
        ) : (
          jobs.map((j) => {
            const elapsed = formatElapsed(j.startedAt, j.completedAt ?? now);
            const meta = statusMeta(j, theme);
            const logText = j.tail.join("\n");

            return (
              <View
                key={j.id}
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
                  <Text
                    numberOfLines={1}
                    style={{
                      flex: 1,
                      color: theme.colors.foreground,
                      fontSize: base,
                      fontWeight: "600",
                    }}
                  >
                    {j.label}
                  </Text>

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
                    <Text
                      style={{
                        color: theme.colors.foregroundMuted,
                        fontSize: 11,
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      {elapsed}
                    </Text>
                  </View>
                </View>

                {/* Command bar */}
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
                    numberOfLines={1}
                    style={{
                      color: theme.colors.foregroundMuted,
                      fontSize: 11,
                      fontFamily: "monospace",
                    }}
                  >
                    $ {j.command}
                  </Text>
                </View>

                {/* Fixed-height scrollable log box */}
                {logText ? (
                  <View
                    style={{
                      height: 150,
                      borderRadius: 8,
                      backgroundColor: theme.colors.surface0,
                      borderWidth: 1,
                      borderColor: theme.colors.border,
                      overflow: "hidden",
                    }}
                  >
                    <ScrollView
                      nestedScrollEnabled
                      style={{ flex: 1 }}
                      contentContainerStyle={{ padding: 10 }}
                    >
                      <Text
                        selectable
                        style={{
                          color: theme.colors.foreground,
                          fontSize: 11,
                          lineHeight: 16,
                          fontFamily: "monospace",
                        }}
                      >
                        {logText}
                      </Text>
                    </ScrollView>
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
                  <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
                    {j.tail.length > 0
                      ? `${j.tail.length} ${j.tail.length === 1 ? "line" : "lines"}`
                      : "Waiting for output..."}
                  </Text>

                  {j.status === "running" ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => void stopJob({ jobId: j.id })}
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
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => void dismissJob({ jobId: j.id })}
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
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

export function BgWatchPill({ agentId, openPopover }: PluginComposerPillItemProps) {
  const jobs = useAgentJobs(agentId);
  const hasRunning = jobs.some((j) => j.status === "running");
  const now = useNowTick(hasRunning);

  if (jobs.length === 0) return null;

  const { icon, label } = pillSummary(jobs, now);
  return <ComposerPill icon={icon} label={label} onPress={() => openPopover(BgWatchPopover)} />;
}
