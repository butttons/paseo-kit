import type { PluginClientContext } from "@getpaseo/plugin/client";
import { AgentTreePanel } from "./client/panel";

export default function contribute(client: PluginClientContext) {
	client.addWorkspacePanel({
		id: "tree",
		title: "Agent tree",
		icon: "GitBranch",
		context: "agent",
		Component: AgentTreePanel,
	});
	client.addCommandCenterItem({
		id: "open-tree",
		title: "Open agent tree",
		icon: "GitBranch",
		context: "agent",
		onSelect({ openPanel }) {
			openPanel("tree");
		},
	});
	return () => {};
}
