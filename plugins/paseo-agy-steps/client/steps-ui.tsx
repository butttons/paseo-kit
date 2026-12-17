import type {
  PluginComposerPillItemProps,
  PluginComposerPillPopoverProps,
  PluginHostProps,
  PluginTimelineItemProps,
} from "@getpaseo/plugin/client";

type PluginTheme = PluginHostProps["theme"];
import { ComposerPill, ScrollView } from "@getpaseo/plugin/client/ui";
import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { Step, StepStatus, StepsPayload } from "./steps-parser";
import { recordAgentSteps, useAgentSteps } from "./steps-store";

function summarizeSteps(steps: Step[]) {
  const total = steps.length;
  let done = 0;
  let failed = 0;
  let inProgressStep: Step | undefined;

  for (const step of steps) {
    if (step.status === "done" || step.status === "skipped") {
      done += 1;
    } else if (step.status === "failed") {
      failed += 1;
    } else if (step.status === "in_progress" && !inProgressStep) {
      inProgressStep = step;
    }
  }

  return {
    total,
    done,
    failed,
    allDone: total > 0 && done === total && failed === 0,
    inProgressStep,
  };
}

function getStatusGlyph(status: StepStatus): string {
  switch (status) {
    case "done":
      return "✓";
    case "in_progress":
      return "●";
    case "failed":
      return "✕";
    case "skipped":
      return "–";
    case "pending":
    default:
      return "○";
  }
}

function getStatusColor(status: StepStatus, theme: PluginTheme): string {
  switch (status) {
    case "done":
      return theme.colors.statusSuccess;
    case "in_progress":
      return theme.colors.accent;
    case "failed":
      return theme.colors.statusDanger;
    case "skipped":
    case "pending":
    default:
      return theme.colors.foregroundMuted;
  }
}

function StepRow({
  step,
  theme,
  compact,
}: {
  step: Step;
  theme: PluginTheme;
  compact: boolean;
}) {
  const fontSize = theme.fontSize?.sm ?? (compact ? 12 : 13);
  const glyphColor = getStatusColor(step.status, theme);
  const isMuted = step.status === "done" || step.status === "skipped";
  const textColor =
    step.status === "failed"
      ? theme.colors.statusDanger
      : isMuted
        ? theme.colors.foregroundMuted
        : theme.colors.foreground;

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 8,
        paddingVertical: compact ? 3 : 4,
      }}
    >
      <Text
        style={{
          color: glyphColor,
          fontSize,
          fontWeight: "600",
          width: 14,
          textAlign: "center",
          lineHeight: fontSize * 1.4,
        }}
      >
        {getStatusGlyph(step.status)}
      </Text>
      <Text
        style={{
          flex: 1,
          color: textColor,
          fontSize,
          fontWeight: step.status === "in_progress" ? "600" : "400",
          textDecorationLine: isMuted ? "line-through" : "none",
          lineHeight: fontSize * 1.4,
        }}
      >
        {step.title}
      </Text>
    </View>
  );
}

export function StepsTimelineCard({
  agentId,
  item,
  timestamp,
  theme,
  layout,
}: PluginTimelineItemProps<StepsPayload>) {
  const { steps } = item.data;
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const ts =
      typeof timestamp === "number"
        ? timestamp
        : timestamp instanceof Date
          ? timestamp.getTime()
          : Date.now();
    recordAgentSteps(agentId, steps, ts);
  }, [agentId, steps, timestamp]);

  const summary = useMemo(() => summarizeSteps(steps), [steps]);
  const progressRatio = summary.total > 0 ? summary.done / summary.total : 0;

  const baseFont = theme.fontSize?.sm ?? (layout.compact ? 12 : 13);
  const badgeColor = summary.failed > 0
    ? theme.colors.statusDanger
    : summary.allDone
      ? theme.colors.statusSuccess
      : theme.colors.foregroundMuted;

  return (
    <View
      style={{
        borderRadius: 10,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
        paddingHorizontal: layout.compact ? 10 : 12,
        paddingVertical: layout.compact ? 8 : 10,
        gap: 6,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Steps checklist, ${summary.done} of ${summary.total} done`}
        onPress={() => setCollapsed((prev) => !prev)}
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
          <Text
            style={{
              color: theme.colors.foregroundMuted,
              fontSize: baseFont - 1,
            }}
          >
            {collapsed ? "▸" : "▾"}
          </Text>
          <Text
            style={{
              color: theme.colors.foreground,
              fontSize: baseFont,
              fontWeight: "600",
            }}
          >
            Steps
          </Text>
          {collapsed && summary.inProgressStep ? (
            <Text
              numberOfLines={1}
              style={{
                flex: 1,
                color: theme.colors.foregroundMuted,
                fontSize: baseFont - 1,
              }}
            >
              · {summary.inProgressStep.title}
            </Text>
          ) : null}
        </View>
        <Text
          style={{
            color: badgeColor,
            fontSize: baseFont - 1,
            fontWeight: "600",
          }}
        >
          {summary.allDone ? `Done (${summary.total}/${summary.total})` : `${summary.done}/${summary.total}`}
        </Text>
      </Pressable>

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
            width: `${Math.round(progressRatio * 100)}%`,
            backgroundColor:
              summary.failed > 0
                ? theme.colors.statusDanger
                : summary.allDone
                  ? theme.colors.statusSuccess
                  : theme.colors.accent,
          }}
        />
      </View>

      {!collapsed ? (
        <View style={{ gap: 2, paddingTop: 2 }}>
          {steps.map((step, index) => (
            <StepRow
              key={`${index}-${step.title}`}
              step={step}
              theme={theme}
              compact={layout.compact}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function StepsPopover({ theme, layout, agentId }: PluginComposerPillPopoverProps) {
  const steps = useAgentSteps(agentId);
  const summary = useMemo(() => summarizeSteps(steps ?? []), [steps]);
  const titleSize = theme.fontSize?.base ?? 14;
  const metaSize = theme.fontSize?.sm ?? 12;

  return (
    <View style={{ flex: 1, minHeight: 0, backgroundColor: theme.colors.surface0 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 14,
          paddingVertical: 10,
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.border,
        }}
      >
        <Text style={{ color: theme.colors.foreground, fontSize: titleSize, fontWeight: "600" }}>
          Steps
        </Text>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: metaSize }}>
          {summary.done}/{summary.total}
        </Text>
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 4 }}>
        {steps && steps.length > 0 ? (
          steps.map((step, index) => (
            <StepRow
              key={`${index}-${step.title}`}
              step={step}
              theme={theme}
              compact={layout.compact}
            />
          ))
        ) : (
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: metaSize }}>
            No steps reported yet.
          </Text>
        )}
      </ScrollView>
    </View>
  );
}

export function StepsComposerPill({ agentId, openPopover }: PluginComposerPillItemProps) {
  const steps = useAgentSteps(agentId);
  if (!steps || steps.length === 0) return null;

  const summary = summarizeSteps(steps);
  const label = summary.allDone
    ? `Steps ${summary.done}/${summary.total}`
    : `Steps ${summary.done}/${summary.total}`;

  return (
    <ComposerPill
      icon="ListChecks"
      label={label}
      onPress={() => openPopover(StepsPopover)}
    />
  );
}
