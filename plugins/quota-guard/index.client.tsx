import type { PluginClientContext } from "@getpaseo/plugin/client";
import { QuotaGuardPill } from "./client/quota-pill";
import { QuotaGuardSettingsScreen } from "./client/settings-screen";

export default function contribute(client: PluginClientContext) {
  const stopPill = client.addComposerPillItem({
    id: "quota-guard",
    title: "Quota Guard",
    Component: QuotaGuardPill,
  });
  const stopSettings = client.addSettingsScreen({
    id: "settings",
    title: "Thresholds",
    icon: "Gauge",
    Component: QuotaGuardSettingsScreen,
  });
  return () => {
    stopSettings();
    stopPill();
  };
}
