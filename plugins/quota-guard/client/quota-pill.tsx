import {
  type PluginComposerPillItemProps,
  useRpc,
} from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { Pressable, Text } from "react-native";
import { quotaStatusRpc } from "../shared/status";
import { pillPresentation } from "./presentation";
import { QuotaGuardPopover } from "./quota-popover";

export function QuotaGuardPill({
  agentId,
  theme,
  openPopover,
}: PluginComposerPillItemProps) {
  const getStatus = useRpc(quotaStatusRpc);
  const query = useQuery({
    queryKey: ["quota-guard", "status", agentId],
    queryFn: () => getStatus({ agentId }),
    refetchInterval: 15_000,
    staleTime: 10_000,
    retry: false,
  });

  const presentation = query.data ? pillPresentation(query.data) : null;
  const toneColor =
    presentation?.tone === "critical"
      ? theme.colors.statusDanger
      : theme.colors.statusWarning;

  const styles = useMemo(
    () => ({
      pill: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 6,
        minHeight: 32,
        paddingHorizontal: 12,
        paddingVertical: 4,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: toneColor,
        backgroundColor: theme.colors.surface1,
        maxWidth: 260,
      },
      label: {
        color: toneColor,
        fontSize: theme.fontSize?.sm ?? 12,
        fontWeight: "600" as const,
        flexShrink: 1,
      },
    }),
    [theme, toneColor],
  );

  if (!presentation) return null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${presentation.label}. Open quota details`}
      onPress={() => openPopover(QuotaGuardPopover)}
      style={styles.pill}
    >
      <Icon
        name={presentation.iconName}
        size={14}
        color={toneColor}
      />
      <Text numberOfLines={1} style={styles.label}>
        {presentation.label}
      </Text>
    </Pressable>
  );
}
