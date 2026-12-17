import type { PluginClientContext } from "@getpaseo/plugin/client";
import { DevServersSurface } from "./client/servers";

export default function contribute(client: PluginClientContext) {
	client.addSurface("devservers", DevServersSurface);
	client.addSidebarItem({
		id: "devservers",
		title: "Dev servers",
		icon: "Server",
		surface: "devservers",
	});
	client.addCommandCenterItem({
		id: "open-devservers",
		title: "Open dev servers",
		icon: "Server",
		context: "global",
		onSelect({ openSurface }) {
			openSurface("devservers");
		},
	});
	return () => {};
}
