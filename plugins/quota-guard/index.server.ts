import type { PluginServerContext } from "@getpaseo/plugin/server";
import { createQuotaStatusHandler } from "./server/status";
import { quotaGuardDismissals } from "./shared/dismissals";
import { quotaGuardSettings } from "./shared/settings";
import { quotaStatusRpc } from "./shared/status";

export default function contribute(server: PluginServerContext) {
  const settings = server.registerSettings(quotaGuardSettings);
  const dismissals = server.registerSettings(quotaGuardDismissals);
  server.handle(quotaStatusRpc, createQuotaStatusHandler(settings, dismissals));
  return () => {};
}
