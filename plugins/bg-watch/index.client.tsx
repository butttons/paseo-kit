import type { PluginClientContext } from "@getpaseo/plugin/client";
import { BgWatchPill } from "./client/job-pill";

export default function contribute(client: PluginClientContext) {
  return client.addComposerPillItem({
    id: "bg-watch",
    title: "Background Watch",
    Component: BgWatchPill,
  });
}
