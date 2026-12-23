import {
  type PluginComposerPillItemProps,
  useRpc,
} from "@getpaseo/plugin/client";
import { ComposerPill } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { quotaStatusRpc } from "../shared/status";
import { pillPresentation } from "./presentation";
import { QuotaGuardPopover } from "./quota-popover";

export function QuotaGuardPill({
  agentId,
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
  if (!presentation) return null;

  return (
    <ComposerPill
      icon={presentation.iconName}
      label={presentation.label}
      title={`${presentation.label}. Open quota details`}
      onPress={() => openPopover(QuotaGuardPopover)}
    />
  );
}
