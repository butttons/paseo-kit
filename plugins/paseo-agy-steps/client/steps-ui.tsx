import type {
  PluginComposerPillItemProps,
  PluginComposerPillPopoverProps,
  PluginHostProps,
  PluginTimelineItemProps,
} from "@getpaseo/plugin/client";
import { ComposerPill, Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { Step, StepStatus, StepsPayload } from "./steps-parser";
import { recordAgentSteps, useAgentSteps } from "./steps-store";

type PluginTheme = PluginHostProps["theme"];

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

function getStatusMeta(status: StepStatus, theme: PluginTheme): { icon: string; color: string } {
  switch (status) {
    case "done":
      return { icon: "CheckCircle2", color: theme.colors.statusSuccess };
    case "in_progress":
      return { icon: "CircleDot", color: theme.colors.statusWarning };
    case "failed":
      return { icon: "XCircle", color: theme.colors.statusDanger };
    case "skipped":
      return { icon: "MinusCircle", color: theme.colors.foregroundMuted };
    case "pending":
    default:
      return { icon: "Circle", color: theme.colors.foregroundMuted };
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
  const fontSize = theme.fontSize?.sm ?? (compact ? 12 : 12);
  const meta = getStatusMeta(step.status, theme);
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
      <View style={{ paddingTop: 2 }}>
        <Icon name={meta.icon} size={13} color={meta.color} />
      </View>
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

  const sm = theme.fontSize?.sm ?? 12;
  const statusColor = summary.failed > 0
    ? theme.colors.statusDanger
    : summary.allDone
      ? theme.colors.statusSuccess
      : summary.inProgressStep
        ? theme.colors.statusWarning
        : theme.colors.foregroundMuted;

  return (
    <View
      style={{
        borderRadius: 10,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
        padding: layout.compact ? 10 : 12,
        gap: 8,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Steps checklist, ${summary.done} of ${summary.total} done`}
        onPress={() => setCollapsed((prev) => !prev)}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          opacity: pressed ? 0.75 : 1,
        })}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
          <Icon
            name={collapsed ? "ChevronRight" : "ChevronDown"}
            size={13}
            color={theme.colors.foregroundMuted}
          />
          <Icon name="ListChecks" size={13} color={theme.colors.foregroundMuted} />
          <Text
            style={{
              color: theme.colors.foreground,
              fontSize: sm,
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
                fontSize: 11,
              }}
            >
              · {summary.inProgressStep.title}
            </Text>
          ) : null}
        </View>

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
              backgroundColor: statusColor,
            }}
          />
          <Text
            style={{
              color: statusColor,
              fontSize: 11,
              fontWeight: "600",
              fontVariant: ["tabular-nums"],
            }}
          >
            {summary.allDone ? `Done · ${summary.total}/${summary.total}` : `${summary.done}/${summary.total}`}
          </Text>
        </View>
      </Pressable>

      <View
        style={{
          height: 3,
          borderRadius: 2,
          backgroundColor: theme.colors.surface0,
          overflow: "hidden",
        }}
      >
        <View
          style={{
            height: 3,
            width: `${Math.round(progressRatio * 100)}%`,
            backgroundColor: statusColor,
          }}
        />
      </View>

      {!collapsed ? (
        <View
          style={{
            borderRadius: 8,
            backgroundColor: theme.colors.surface0,
            borderWidth: 1,
            borderColor: theme.colors.border,
            paddingHorizontal: 10,
            paddingVertical: 6,
            gap: 2,
          }}
        >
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
  const progressRatio = summary.total > 0 ? summary.done / summary.total : 0;
  const base = theme.fontSize?.base ?? 14;
  const sm = theme.fontSize?.sm ?? 12;

  const statusColor = summary.failed > 0
    ? theme.colors.statusDanger
    : summary.allDone
      ? theme.colors.statusSuccess
      : summary.inProgressStep
        ? theme.colors.statusWarning
        : theme.colors.foregroundMuted;

  return (
    <View style={{ flex: 1, minHeight: 0, backgroundColor: theme.colors.surface0 }}>
      {/* Header */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 14,
          paddingVertical: 11,
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.border,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
          <Icon name="ListChecks" size={14} color={theme.colors.foregroundMuted} />
          <Text style={{ color: theme.colors.foreground, fontSize: base, fontWeight: "600" }}>
            Steps
          </Text>
        </View>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 5,
            paddingHorizontal: 8,
            paddingVertical: 2,
            borderRadius: 999,
            backgroundColor: theme.colors.surface1,
            borderWidth: 1,
            borderColor: theme.colors.border,
          }}
        >
          {summary.total > 0 ? (
            <View
              style={{
                width: 6,
                height: 6,
                borderRadius: 3,
                backgroundColor: statusColor,
              }}
            />
          ) : null}
          <Text
            style={{
              color: summary.total > 0 ? statusColor : theme.colors.foregroundMuted,
              fontSize: 11,
              fontWeight: "600",
              fontVariant: ["tabular-nums"],
            }}
          >
            {summary.done}/{summary.total}
          </Text>
        </View>
      </View>

      {/* Body */}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 10 }}>
        {steps && steps.length > 0 ? (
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
                height: 3,
                borderRadius: 2,
                backgroundColor: theme.colors.surface0,
                overflow: "hidden",
              }}
            >
              <View
                style={{
                  height: 3,
                  width: `${Math.round(progressRatio * 100)}%`,
                  backgroundColor: statusColor,
                }}
              />
            </View>

            <View
              style={{
                borderRadius: 8,
                backgroundColor: theme.colors.surface0,
                borderWidth: 1,
                borderColor: theme.colors.border,
                paddingHorizontal: 10,
                paddingVertical: 6,
                gap: 2,
              }}
            >
              {steps.map((step, index) => (
                <StepRow
                  key={`${index}-${step.title}`}
                  step={step}
                  theme={theme}
                  compact={layout.compact}
                />
              ))}
            </View>
          </View>
        ) : (
          <View style={{ paddingVertical: 24, alignItems: "center", gap: 6 }}>
            <Icon name="ListChecks" size={20} color={theme.colors.foregroundMuted} />
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: sm }}>
              No steps reported yet.
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

export function StepsComposerPill({ agentId, openPopover }: PluginComposerPillItemProps) {
  const steps = useAgentSteps(agentId);
  if (!steps || steps.length === 0) return null;

  const summary = summarizeSteps(steps);
  const label = `Steps ${summary.done}/${summary.total}`;

  return (
    <ComposerPill
      icon={summary.allDone ? "CheckCircle2" : "ListChecks"}
      label={label}
      onPress={() => openPopover(StepsPopover)}
    />
  );
}
