import type { PluginServerContext } from "@getpaseo/plugin/server";
import { groupsSettings } from "./shared/groups";

export default function contribute(server: PluginServerContext) {
  server.registerSettings(groupsSettings);
  return () => {};
}
