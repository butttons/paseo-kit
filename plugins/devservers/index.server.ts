import type { PluginServerContext } from "@getpaseo/plugin/server";
import { devServers, killServer } from "./shared/contracts";
import { killServer as kill, listServers } from "./server/servers";

export default function contribute(server: PluginServerContext) {
	server.handle(devServers, () => listServers());
	server.handle(killServer, (input) => kill(input.pid, input.port));
	return () => {};
}
