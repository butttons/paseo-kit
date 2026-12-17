import type { ChildProcessWithoutNullStreams } from "node:child_process";
import type { PaseoApi } from "@getpaseo/client";
import { spawnProcess, terminateProcess } from "@getpaseo/plugin/server";
import type { BgJob } from "../shared/jobs";

const MAX_BUFFER_LINES = 200;
const UI_TAIL_LINES = 60;
const EMIT_THROTTLE_MS = 400;

interface ActiveJob {
  entry: BgJob;
  paseo: PaseoApi;
  child?: ChildProcessWithoutNullStreams;
  lines: string[];
  partialLine: string;
  notifyTailLines: number;
  stopped: boolean;
  emitTimer?: ReturnType<typeof setTimeout>;
}

type Listener = (jobs: BgJob[]) => void;

function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins === 0) return `${secs}s`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs === 0) return `${mins}m ${secs}s`;
  return `${hrs}h ${remMins}m`;
}

function defaultLabel(command: string): string {
  const compact = command.trim().replace(/\s+/g, " ");
  return compact.length > 32 ? `${compact.slice(0, 31)}…` : compact || "Command";
}

function stripAnsi(text: string): string {
  // Strip common ANSI escape sequences so UI & agent notifications stay clean
  return text.replace(/\x1B\[[0-?]*[ -/]*[@-~]/g, "");
}

async function sendAgentNotification(paseo: PaseoApi, agentId: string, message: string): Promise<void> {
  const ref = paseo.agents.ref(agentId);
  try {
    await ref.send(message, { activeTurnBehavior: "queue" });
  } catch {
    try {
      await ref.send(message);
    } catch (err) {
      console.error("[bg-watch] Failed to notify agent", agentId, err);
    }
  }
}

export class JobRunner {
  private jobs = new Map<string, ActiveJob>();
  private listeners = new Map<string, Set<Listener>>();
  private seq = 0;

  listForAgent(agentId: string): BgJob[] {
    const out: BgJob[] = [];
    for (const j of this.jobs.values()) {
      if (j.entry.agentId === agentId) {
        out.push(j.entry);
      }
    }
    return out.sort((a, b) => b.startedAt - a.startedAt);
  }

  getJob(jobId: string): { entry: BgJob; lines: string[] } | undefined {
    const active = this.jobs.get(jobId);
    if (!active) return undefined;
    return { entry: active.entry, lines: [...active.lines] };
  }

  subscribe(agentId: string, listener: Listener): () => void {
    let set = this.listeners.get(agentId);
    if (!set) {
      set = new Set();
      this.listeners.set(agentId, set);
    }
    set.add(listener);
    listener(this.listForAgent(agentId));
    return () => {
      set?.delete(listener);
      if (set && set.size === 0) {
        this.listeners.delete(agentId);
      }
    };
  }

  private emitNow(agentId: string): void {
    const set = this.listeners.get(agentId);
    if (!set || set.size === 0) return;
    const snapshot = this.listForAgent(agentId);
    for (const listener of set) {
      try {
        listener(snapshot);
      } catch (err) {
        console.error("[bg-watch] subscriber error:", err);
      }
    }
  }

  private scheduleEmit(active: ActiveJob): void {
    if (active.emitTimer) return;
    active.emitTimer = setTimeout(() => {
      active.emitTimer = undefined;
      this.emitNow(active.entry.agentId);
    }, EMIT_THROTTLE_MS);
  }

  startJob(params: {
    agentId: string;
    workspaceId: string;
    command: string;
    label?: string;
    cwd?: string;
    tailLines?: number;
    paseo: PaseoApi;
  }): BgJob {
    const command = params.command.trim();
    if (!command) {
      throw new Error("Command cannot be empty.");
    }

    const id = `bg-${Date.now()}-${++this.seq}`;
    const now = Date.now();
    const label = params.label?.trim() || defaultLabel(command);

    const entry: BgJob = {
      id,
      agentId: params.agentId,
      workspaceId: params.workspaceId,
      label,
      command,
      cwd: params.cwd,
      status: "running",
      exitCode: null,
      tail: [],
      startedAt: now,
      updatedAt: now,
    };

    const shell = process.platform === "win32" ? true : (process.env.SHELL || "/bin/sh");
    const args = process.platform === "win32" ? [] : ["-lc", command];
    const child =
      process.platform === "win32"
        ? spawnProcess(command, [], { cwd: params.cwd, shell: true, stdio: "pipe" })
        : spawnProcess(shell as string, args, { cwd: params.cwd, stdio: "pipe" });

    const active: ActiveJob = {
      entry,
      paseo: params.paseo,
      child,
      lines: [],
      partialLine: "",
      notifyTailLines: Math.min(Math.max(params.tailLines ?? 40, 5), MAX_BUFFER_LINES),
      stopped: false,
    };
    this.jobs.set(id, active);

    const appendChunk = (chunk: Buffer) => {
      const cleaned = stripAnsi(chunk.toString("utf8"));
      const combined = active.partialLine + cleaned;
      const parts = combined.split(/\r?\n/);
      active.partialLine = parts.pop() ?? "";
      for (const line of parts) {
        active.lines.push(line);
      }
      if (active.lines.length > MAX_BUFFER_LINES) {
        active.lines.splice(0, active.lines.length - MAX_BUFFER_LINES);
      }
      active.entry = {
        ...active.entry,
        tail: active.lines.slice(-UI_TAIL_LINES),
        updatedAt: Date.now(),
      };
      this.scheduleEmit(active);
    };

    child.stdout.on("data", appendChunk);
    child.stderr.on("data", appendChunk);

    child.on("error", (err) => {
      active.lines.push(`[spawn error] ${err.message}`);
      void this.finishJob(active, 1, false);
    });

    child.on("close", (code) => {
      if (active.partialLine) {
        active.lines.push(active.partialLine);
        active.partialLine = "";
      }
      void this.finishJob(active, code ?? (active.stopped ? 143 : 1), active.stopped);
    });

    this.emitNow(params.agentId);
    return active.entry;
  }

  private async finishJob(active: ActiveJob, exitCode: number, wasStopped: boolean): Promise<void> {
    if (active.entry.status !== "running") return;
    if (active.emitTimer) {
      clearTimeout(active.emitTimer);
      active.emitTimer = undefined;
    }
    active.child = undefined;

    const completedAt = Date.now();
    const status: BgJob["status"] = wasStopped
      ? "stopped"
      : exitCode === 0
        ? "succeeded"
        : "failed";

    active.entry = {
      ...active.entry,
      status,
      exitCode,
      tail: active.lines.slice(-UI_TAIL_LINES),
      updatedAt: completedAt,
      completedAt,
    };
    this.emitNow(active.entry.agentId);

    if (!wasStopped) {
      const duration = formatDuration(completedAt - active.entry.startedAt);
      const tail = active.lines.slice(-active.notifyTailLines).join("\n");
      const header = `[bg-watch] "${active.entry.label}" ${status.toUpperCase()} (exit ${exitCode}, ${duration})`;
      const message = [
        header,
        `Command: ${active.entry.command}`,
        tail ? `\nLast output:\n\`\`\`\n${tail}\n\`\`\`` : "",
      ]
        .filter(Boolean)
        .join("\n");
      await sendAgentNotification(active.paseo, active.entry.agentId, message);
    }
  }

  async stopJob(jobId: string): Promise<boolean> {
    const active = this.jobs.get(jobId);
    if (!active) return false;
    active.stopped = true;
    if (active.child) {
      const child = active.child;
      active.child = undefined;
      try {
        await terminateProcess(child);
      } catch {
        // already exited
      }
    }
    await this.finishJob(active, 143, true);
    return true;
  }

  async stopAllForAgent(agentId: string): Promise<number> {
    let count = 0;
    for (const active of this.jobs.values()) {
      if (active.entry.agentId === agentId && active.entry.status === "running") {
        await this.stopJob(active.entry.id);
        count++;
      }
    }
    return count;
  }

  async dismissJob(jobId: string): Promise<boolean> {
    const active = this.jobs.get(jobId);
    if (!active) return false;
    if (active.entry.status === "running") {
      await this.stopJob(jobId);
    }
    this.jobs.delete(jobId);
    this.emitNow(active.entry.agentId);
    return true;
  }

  async cleanupAll(): Promise<void> {
    const stops: Promise<void>[] = [];
    for (const active of this.jobs.values()) {
      if (active.emitTimer) {
        clearTimeout(active.emitTimer);
        active.emitTimer = undefined;
      }
      active.stopped = true;
      if (active.child) {
        const child = active.child;
        active.child = undefined;
        stops.push(terminateProcess(child).catch(() => {}));
      }
    }
    await Promise.allSettled(stops);
    this.jobs.clear();
    this.listeners.clear();
  }
}
