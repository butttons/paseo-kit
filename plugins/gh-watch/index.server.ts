import { defineAgentTool, type PluginServerContext } from "@getpaseo/plugin/server";
import { z } from "zod";
import { WatchManager } from "./server/watcher";
import {
  cancelWatchRpc,
  dismissWatchRpc,
  listWatchesRpc,
  refreshWatchRpc,
  watchEventsSub,
} from "./shared/watch";

export default function contribute(server: PluginServerContext) {
  const manager = new WatchManager();

  const startWatchTool = defineAgentTool({
    name: "gh_watch_start",
    title: "Watch GitHub PR or Action",
    description:
      "Start watching a GitHub PR's CI checks (using native `gh event listen` with automatic polling fallback) or a GitHub Actions workflow run in the background. Returns immediately; when all checks finish, you will automatically receive a queued message with the pass/fail summary and failed check links, and the Paseo UI will update.",
    input: z.object({
      target: z
        .string()
        .optional()
        .describe(
          "PR URL (https://github.com/OWNER/REPO/pull/123), PR number, workflow run URL, or omit to watch the current branch's PR.",
        ),
      kind: z
        .enum(["pr", "run"])
        .optional()
        .describe("Optional: 'pr' (default) or 'run' if passing a bare workflow run ID."),
      repo: z
        .string()
        .optional()
        .describe("Optional OWNER/REPO when passing a bare PR number or run ID outside the repo."),
    }),
    async execute(input, { agent, paseo }) {
      try {
        const entry = await manager.startWatch({
          agentId: agent.id,
          workspaceId: agent.workspaceId ?? "",
          target: input.target,
          kind: input.kind,
          repo: input.repo,
          cwd: agent.cwd,
          paseo,
        });
        return {
          text: `Watching ${entry.label} (${entry.target}) via ${entry.mode}. Status: ${entry.status} — ${entry.summary}. Watch ID: ${entry.id}`,
          structuredContent: entry,
        };
      } catch (err) {
        return {
          isError: true,
          text: `Failed to start GitHub watch: ${err instanceof Error ? err.message : String(err)}`,
        };
      }
    },
  });

  const stopWatchTool = defineAgentTool({
    name: "gh_watch_stop",
    title: "Stop GitHub Watch",
    description: "Stop watching a GitHub PR or workflow run (by watchId, or all active watches for this agent if omitted).",
    input: z.object({
      watchId: z.string().optional().describe("Watch ID returned by gh_watch_start. Omit to stop all active watches."),
    }),
    async execute(input, { agent }) {
      if (input.watchId) {
        const ok = await manager.cancelWatch(input.watchId);
        return { text: ok ? `Stopped watch ${input.watchId}.` : `Watch ${input.watchId} not found.` };
      }
      const count = await manager.cancelAllForAgent(agent.id);
      return { text: `Stopped ${count} active watch(es).` };
    },
  });

  server.addHook("agent.open.before", async ({ request }) => {
    if (request.background) return;
    return {
      ...request,
      ...(request.capabilities.tools
        ? {
            tools: [...(request.tools ?? []), startWatchTool, stopWatchTool],
          }
        : {}),
      ...(request.capabilities.appendSystemPrompt && request.capabilities.tools
        ? {
            appendSystemPrompt: [
              ...(request.appendSystemPrompt ?? []),
              "To wait for GitHub PR checks or Actions runs without blocking, call `gh_watch_start` instead of running `gh run watch` or `sleep`. You will be notified automatically when checks complete.",
            ],
          }
        : {}),
    };
  });

  server.handle(listWatchesRpc, async ({ agentId }) => ({
    watches: manager.listForAgent(agentId),
  }));

  server.handle(watchEventsSub, ({ agentId }, { push }) => {
    return manager.subscribe(agentId, (watches) => {
      void push({ watches });
    });
  });

  server.handle(cancelWatchRpc, async ({ watchId }) => ({
    ok: await manager.cancelWatch(watchId),
  }));

  server.handle(dismissWatchRpc, async ({ watchId }) => ({
    ok: await manager.dismissWatch(watchId),
  }));

  server.handle(refreshWatchRpc, async ({ watchId }) => ({
    ok: await manager.refreshWatch(watchId),
  }));

  return async () => {
    await manager.cleanupAll();
  };
}
