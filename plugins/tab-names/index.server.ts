import type { PluginHookContext, PluginServerContext } from "@getpaseo/plugin/server";
import {
  DEFAULT_PREFIX,
  WorkspaceTabAllocator,
  formatTabTitle,
  hasExplicitTitle,
  type TabTitleEntry,
} from "./server/naming";

const PAGE_LIMIT = 200;
const MAX_PAGES = 10;

async function listWorkspaceTabEntries(
  paseo: PluginHookContext["paseo"],
  workspaceId: string,
  signal: AbortSignal,
): Promise<TabTitleEntry[]> {
  const entries: TabTitleEntry[] = [];
  let cursor: string | undefined;

  for (let pageIndex = 0; pageIndex < MAX_PAGES; pageIndex += 1) {
    const result = await paseo.agents.list({
      filter: {
        workspaceId,
        includeArchived: false,
        includeBackground: false,
        includeInternal: false,
        excludeSubagents: true,
      },
      page: {
        limit: PAGE_LIMIT,
        ...(cursor ? { cursor } : {}),
      },
      signal,
    });

    for (const item of result.entries) {
      if (item.agent.archivedAt || item.agent.internal) continue;
      entries.push({ title: item.agent.title });
    }

    if (!result.pageInfo.hasMore || !result.pageInfo.nextCursor) break;
    cursor = result.pageInfo.nextCursor;
  }

  return entries;
}

export default function contribute(server: PluginServerContext) {
  const allocator = new WorkspaceTabAllocator(DEFAULT_PREFIX);

  const stopWorkspaceHook = server.addHook("workspace.create.before", async ({ request }) => {
    if (request.background || request.internal) return;
    if (!request.agent || request.agent.background || request.agent.internal) return;
    if (hasExplicitTitle(request.agent.config.title)) return;

    return {
      ...request,
      agent: {
        ...request.agent,
        config: {
          ...request.agent.config,
          title: formatTabTitle(1, DEFAULT_PREFIX),
        },
      },
    };
  });

  const stopAgentHook = server.addHook("agent.create.before", async ({ request }, context) => {
    if (request.config.internal) return;
    if (hasExplicitTitle(request.config.title)) return;
    if (!request.workspaceId) return;

    try {
      const { title } = await allocator.allocate(request.workspaceId, () =>
        listWorkspaceTabEntries(context.paseo, request.workspaceId!, context.signal),
      );
      return {
        ...request,
        config: {
          ...request.config,
          title,
        },
      };
    } catch (error) {
      console.error("[tab-names] Failed to assign tab title:", error);
      return;
    }
  });

  return () => {
    stopAgentHook();
    stopWorkspaceHook();
    allocator.clear();
  };
}
