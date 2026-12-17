import type { PluginServerContext } from "@getpaseo/plugin/server";
import { usageSummaryHandler } from "./server/usage";
import { usageSummary } from "./shared/contracts";

export default function contribute(server: PluginServerContext) {
	server.handle(usageSummary, usageSummaryHandler);
	return () => {};
}
