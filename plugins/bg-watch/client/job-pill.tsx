import {
  type PluginComposerPillItemProps,
  type PluginComposerPillPopoverProps,
  useRpc,
  useSubscription,
} from "@getpaseo/plugin/client";
import { ComposerPill, ScrollView } from "@getpaseo/plugin/client/ui";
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

export function BgWatchPopover({ theme, agentId }: PluginComposerPillPopoverProps) {
  const jobs = useAgentJobs(agentId);
  const hasRunning = jobs.some((j) => j.status === "running");
  const now = useNowTick(hasRunning);
  const stopJob = useRpc(stopJobRpc);
  const dismissJob = useRpc(dismissJobRpc);

  const sm = theme.fontSize?.sm ?? 12;
  const base = theme.fontSize?.base ?? 14;
  const codeSize = theme.fontSize?.code ?? 11;

  return (
    <View style={{ flex: 1, minHeight: 0, padding: 12, gap: 10 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={{ color: theme.colors.foreground, fontSize: base, fontWeight: "600" }}>
          Background Jobs
        </Text>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: sm }}>
          {jobs.length} {jobs.length === 1 ? "job" : "jobs"}
        </Text>
      </View>

      <ScrollView style={{ flex: 1 }}>
        <View style={{ gap: 10 }}>
          {jobs.length === 0 ? (
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: sm }}>
              No background jobs for this agent.
            </Text>
          ) : (
            jobs.map((j) => {
              const elapsed = formatElapsed(j.startedAt, j.completedAt ?? now);
              const statusText =
                j.status === "running"
                  ? `running · ${elapsed}`
                  : j.status === "failed"
                    ? `failed (exit ${j.exitCode ?? 1}) · ${elapsed}`
                    : `${j.status} · ${elapsed}`;
              const recentTail = j.tail.slice(-12).join("\n");

              return (
                <View
                  key={j.id}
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
                    <Text
                      numberOfLines={1}
                      style={{ flex: 1, color: theme.colors.foreground, fontSize: base, fontWeight: "600" }}
                    >
                      {j.label}
                    </Text>
                    <Text style={{ color: theme.colors.foregroundMuted, fontSize: sm }}>
                      {statusText}
                    </Text>
                  </View>

                  <Text
                    numberOfLines={2}
                    style={{ color: theme.colors.foregroundMuted, fontSize: codeSize }}
                  >
                    $ {j.command}
                  </Text>

                  {recentTail ? (
                    <View
                      style={{
                        padding: 8,
                        borderRadius: 6,
                        backgroundColor: theme.colors.surface0,
                      }}
                    >
                      <Text
                        style={{
                          color: theme.colors.foreground,
                          fontSize: codeSize,
                          fontFamily: "monospace",
                        }}
                      >
                        {recentTail}
                      </Text>
                    </View>
                  ) : null}

                  <View style={{ flexDirection: "row", gap: 12, marginTop: 2 }}>
                    {j.status === "running" ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => void stopJob({ jobId: j.id })}
                      >
                        <Text style={{ color: theme.colors.foregroundMuted, fontSize: sm }}>
                          Stop
                        </Text>
                      </Pressable>
                    ) : (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => void dismissJob({ jobId: j.id })}
                      >
                        <Text style={{ color: theme.colors.foregroundMuted, fontSize: sm }}>
                          Dismiss
                        </Text>
                      </Pressable>
                    )}
                  </View>
                </View>
              );
            })
          )}
        </View>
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
