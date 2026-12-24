import type { PluginClientContext } from "@getpaseo/plugin/client";
import { HostStylesSettings } from "./client/settings-screen";
import { GroupedSidebarView } from "./client/sidebar-view";

export default function contribute(client: PluginClientContext) {
  const stopView = client.addSidebarView({
    id: "grouped",
    title: "Grouped",
    description: "Organize projects into one level of groups",
    Component: GroupedSidebarView,
  });

  const stopSettings = client.addSettingsScreen({
    id: "hosts",
    title: "Appearance",
    icon: "Palette",
    Component: HostStylesSettings,
  });

  const stopCommand = client.addCommandCenterItem({
    id: "toggle-grouped-sidebar",
    title: "Toggle grouped sidebar",
    icon: "FolderTree",
    context: "global",
    async onSelect() {
      await client.sidebarView.toggle("grouped");
    },
  });

  return () => {
    stopCommand();
    stopSettings();
    stopView();
  };
}
