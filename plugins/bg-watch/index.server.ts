import { defineAgentTool, type PluginServerContext } from "@getpaseo/plugin/server";
import { z } from "zod";
import { JobRunner } from "./server/runner";
import { dismissJobRpc, jobsSub, listJobsRpc, stopJobRpc } from "./shared/jobs";

export default function contribute(server: PluginServerContext) {
  const runner = new JobRunner();

  const bgRunTool = defineAgentTool({
    name: "bg_run",
    title: "Run Long Command in Background",
    description:
      "Run a long-running shell command (e.g. EAS build, deploy, test suite, migration) in the background without blocking. Returns immediately with a jobId. The Paseo UI shows live elapsed time and log tail, and you will automatically receive a queued message with the exit code, duration, and output tail when it finishes.",
    input: z.object({
      command: z.string().describe("Shell command to execute."),
      label: z
        .string()
        .optional()
        .describe("Short human-readable label for the UI pill (e.g. 'EAS iOS Build')."),
      cwd: z
        .string()
        .optional()
        .describe("Working directory (defaults to the agent's current working directory)."),
      tailLines: z
        .number()
        .int()
        .min(5)
        .max(200)
        .optional()
        .describe("Number of output lines to include in the completion notification (default 40)."),
    }),
    async execute(input, { agent, paseo }) {
      try {
        const job = runner.startJob({
          agentId: agent.id,
          workspaceId: agent.workspaceId ?? "",
          command: input.command,
          label: input.label,
          cwd: input.cwd ?? agent.cwd,
          tailLines: input.tailLines,
          paseo,
        });
        return {
          text: `Started background job "${job.label}" (id: ${job.id}). You will be notified automatically when it exits.`,
          structuredContent: job,
        };
      } catch (err) {
        return {
          isError: true,
          text: `Failed to start background job: ${err instanceof Error ? err.message : String(err)}`,
        };
      }
    },
  });

  const bgStopTool = defineAgentTool({
    name: "bg_stop",
    title: "Stop Background Command",
    description: "Stop a running background job by jobId (or all running jobs for this agent if omitted).",
    input: z.object({
      jobId: z.string().optional().describe("Job ID returned by bg_run. Omit to stop all running jobs."),
    }),
    async execute(input, { agent }) {
      if (input.jobId) {
        const ok = await runner.stopJob(input.jobId);
        return { text: ok ? `Stopped job ${input.jobId}.` : `Job ${input.jobId} not found.` };
      }
      const count = await runner.stopAllForAgent(agent.id);
      return { text: `Stopped ${count} running job(s).` };
    },
  });

  const bgLogsTool = defineAgentTool({
    name: "bg_logs",
    title: "Read Background Command Logs",
    description: "Read the current status and recent output tail of a background job.",
    input: z.object({
      jobId: z.string().describe("Job ID returned by bg_run."),
      lines: z.number().int().min(1).max(200).optional().describe("Number of recent lines to return (default 40)."),
    }),
    async execute(input) {
      const found = runner.getJob(input.jobId);
      if (!found) {
        return { isError: true, text: `Job ${input.jobId} not found.` };
      }
      const tail = found.lines.slice(-(input.lines ?? 40)).join("\n");
      return {
        text: `Job "${found.entry.label}" (${found.entry.status}, exit: ${found.entry.exitCode ?? "running"}):\n${tail || "(no output yet)"}`,
        structuredContent: found.entry,
      };
    },
  });

  server.addHook("agent.open.before", async ({ request }) => {
    if (request.background) return;
    return {
      ...request,
      ...(request.capabilities.tools
        ? {
            tools: [...(request.tools ?? []), bgRunTool, bgStopTool, bgLogsTool],
          }
        : {}),
      ...(request.capabilities.appendSystemPrompt && request.capabilities.tools
        ? {
            appendSystemPrompt: [
              ...(request.appendSystemPrompt ?? []),
              "For long-running commands (e.g. EAS builds, deploys, long test suites, migrations) that take more than ~30 seconds, use `bg_run` instead of blocking or polling with `sleep`. You will be notified automatically when the command exits.",
            ],
          }
        : {}),
    };
  });

  server.handle(listJobsRpc, async ({ agentId }) => ({
    jobs: runner.listForAgent(agentId),
  }));

  server.handle(jobsSub, ({ agentId }, { push }) => {
    return runner.subscribe(agentId, (jobs) => {
      void push({ jobs });
    });
  });

  server.handle(stopJobRpc, async ({ jobId }) => ({
    ok: await runner.stopJob(jobId),
  }));

  server.handle(dismissJobRpc, async ({ jobId }) => ({
    ok: await runner.dismissJob(jobId),
  }));

  return async () => {
    await runner.cleanupAll();
  };
}
