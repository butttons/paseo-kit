import type { PluginClientContext } from "@getpaseo/plugin/client";
import { GhWatchPill } from "./client/watch-pill";

export default function contribute(client: PluginClientContext) {
  return client.addComposerPillItem({
    id: "gh-watch",
    title: "GitHub Watch",
    Component: GhWatchPill,
  });
}
