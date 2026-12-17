import type { PluginClientContext } from "@getpaseo/plugin/client";
import { UsageSurface } from "./client/usage";

export default function contribute(client: PluginClientContext) {
	client.addSurface("usage", UsageSurface);
	client.addSidebarItem({
		id: "usage",
		title: "Usage",
		icon: "BarChart3",
		surface: "usage",
	});
	client.addCommandCenterItem({
		id: "open-usage",
		title: "Open usage dashboard",
		icon: "BarChart3",
		context: "global",
		onSelect({ openSurface }) {
			openSurface("usage");
		},
	});
	return () => {};
}
