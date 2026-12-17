import type { ChildProcessWithoutNullStreams } from "node:child_process";
import type { PaseoApi } from "@getpaseo/client";
import { execCommand, spawnProcess, terminateProcess } from "@getpaseo/plugin/server";
import type { CheckBucket, CheckItem, WatchEntry } from "../shared/watch";

interface ActiveWatch {
  entry: WatchEntry;
  paseo: PaseoApi;
  cwd?: string;
  runId?: string;
  child?: ChildProcessWithoutNullStreams;
  pollTimer?: ReturnType<typeof setInterval>;
  refreshInFlight?: Promise<void>;
  refreshQueued?: boolean;
  stopped: boolean;
}

type Listener = (watches: WatchEntry[]) => void;

const PR_URL_RE = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/pull\/(\d+)/i;
const RUN_URL_RE = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/actions\/runs\/(\d+)/i;

function normalizeBucket(raw: string | undefined): CheckBucket {
  switch (raw?.toLowerCase()) {
    case "pass":
    case "success":
    case "neutral":
      return "pass";
    case "fail":
    case "failure":
    case "timed_out":
    case "action_required":
    case "startup_failure":
      return "fail";
    case "skipping":
    case "skipped":
      return "skipping";
    case "cancel":
    case "cancelled":
      return "cancel";
    default:
      return "pending";
  }
}

function summarizeChecks(checks: CheckItem[], status: WatchEntry["status"]): string {
  if (checks.length === 0) {
    return status === "watching" ? "Waiting for checks..." : status;
  }
  const passed = checks.filter((c) => c.bucket === "pass").length;
  const failed = checks.filter((c) => c.bucket === "fail" || c.bucket === "cancel").length;
  const pending = checks.filter((c) => c.bucket === "pending").length;
  const skipped = checks.filter((c) => c.bucket === "skipping").length;

  const parts: string[] = [];
  if (passed > 0) parts.push(`${passed} passed`);
  if (failed > 0) parts.push(`${failed} failed`);
  if (pending > 0) parts.push(`${pending} pending`);
  if (skipped > 0) parts.push(`${skipped} skipped`);
  return parts.join(", ") || `${checks.length} checks`;
}

async function execGhAllowExit(
  args: string[],
  cwd?: string,
): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  try {
    const res = await execCommand("gh", args, { cwd, timeout: 20_000 });
    return { stdout: res.stdout, stderr: res.stderr, exitCode: 0 };
  } catch (err) {
    const e = err as { stdout?: string; stderr?: string; code?: number | string; message?: string };
    const exitCode = typeof e.code === "number" ? e.code : 1;
    return {
      stdout: typeof e.stdout === "string" ? e.stdout : "",
      stderr: typeof e.stderr === "string" ? e.stderr : (e.message ?? ""),
      exitCode,
    };
  }
}

async function sendAgentNotification(paseo: PaseoApi, agentId: string, message: string): Promise<void> {
  const ref = paseo.agents.ref(agentId);
  try {
    await ref.send(message, { activeTurnBehavior: "queue" });
  } catch {
    try {
      await ref.send(message);
    } catch (err) {
      console.error("[gh-watch] Failed to notify agent", agentId, err);
    }
  }
}

function formatCompletionMessage(entry: WatchEntry): string {
  const icon = entry.status === "passed" ? "PASSED" : "FAILED";
  const lines = [
    `[gh-watch] ${entry.label} checks ${icon} (${entry.summary})`,
    `Target: ${entry.target}`,
  ];
  const failed = entry.checks.filter((c) => c.bucket === "fail" || c.bucket === "cancel");
  if (failed.length > 0) {
    lines.push("Failed checks:");
    for (const c of failed) {
      const wf = c.workflow ? `${c.workflow} / ` : "";
      lines.push(`- ${wf}${c.name}: ${c.state}${c.link ? ` (${c.link})` : ""}`);
    }
  }
  return lines.join("\n");
}

export class WatchManager {
  private watches = new Map<string, ActiveWatch>();
  private listeners = new Map<string, Set<Listener>>();
  private seq = 0;

  listForAgent(agentId: string): WatchEntry[] {
    const out: WatchEntry[] = [];
    for (const w of this.watches.values()) {
      if (w.entry.agentId === agentId) {
        out.push(w.entry);
      }
    }
    return out.sort((a, b) => b.startedAt - a.startedAt);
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

  private emit(agentId: string): void {
    const set = this.listeners.get(agentId);
    if (!set || set.size === 0) return;
    const snapshot = this.listForAgent(agentId);
    for (const listener of set) {
      try {
        listener(snapshot);
      } catch (err) {
        console.error("[gh-watch] subscriber error:", err);
      }
    }
  }

  async startWatch(params: {
    agentId: string;
    workspaceId: string;
    target?: string;
    kind?: "pr" | "run";
    repo?: string;
    cwd?: string;
    paseo: PaseoApi;
  }): Promise<WatchEntry> {
    const resolved = await this.resolveTarget(params);

    // Replace any existing active watch for the same agent + target
    for (const existing of this.watches.values()) {
      if (existing.entry.agentId === params.agentId && existing.entry.target === resolved.target) {
        await this.stopWatchResources(existing);
        this.watches.delete(existing.entry.id);
      }
    }

    const id = `watch-${Date.now()}-${++this.seq}`;
    const now = Date.now();
    const entry: WatchEntry = {
      id,
      agentId: params.agentId,
      workspaceId: params.workspaceId,
      kind: resolved.kind,
      target: resolved.target,
      label: resolved.label,
      repo: resolved.repo,
      status: "watching",
      mode: resolved.kind === "pr" && resolved.target.startsWith("https://github.com/") ? "events" : "polling",
      checks: [],
      summary: "Starting watch...",
      startedAt: now,
      updatedAt: now,
    };

    const active: ActiveWatch = {
      entry,
      paseo: params.paseo,
      cwd: params.cwd,
      runId: resolved.runId,
      stopped: false,
    };
    this.watches.set(id, active);
    this.emit(params.agentId);

    if (entry.kind === "pr" && entry.mode === "events") {
      this.startPrEventListener(active);
    } else {
      this.startPolling(active, entry.kind === "run" ? 12_000 : 15_000);
    }

    // Kick off an immediate check fetch
    await this.triggerRefresh(active);
    return active.entry;
  }

  async cancelWatch(watchId: string): Promise<boolean> {
    const active = this.watches.get(watchId);
    if (!active) return false;
    active.stopped = true;
    await this.stopWatchResources(active);
    if (active.entry.status === "watching") {
      active.entry = {
        ...active.entry,
        status: "cancelled",
        summary: "Cancelled",
        updatedAt: Date.now(),
        completedAt: Date.now(),
      };
    }
    this.emit(active.entry.agentId);
    return true;
  }

  async cancelAllForAgent(agentId: string): Promise<number> {
    let count = 0;
    for (const active of this.watches.values()) {
      if (active.entry.agentId === agentId && active.entry.status === "watching") {
        await this.cancelWatch(active.entry.id);
        count++;
      }
    }
    return count;
  }

  async dismissWatch(watchId: string): Promise<boolean> {
    const active = this.watches.get(watchId);
    if (!active) return false;
    active.stopped = true;
    await this.stopWatchResources(active);
    this.watches.delete(watchId);
    this.emit(active.entry.agentId);
    return true;
  }

  async refreshWatch(watchId: string): Promise<boolean> {
    const active = this.watches.get(watchId);
    if (!active) return false;
    await this.triggerRefresh(active);
    return true;
  }

  async cleanupAll(): Promise<void> {
    const stops: Promise<void>[] = [];
    for (const active of this.watches.values()) {
      active.stopped = true;
      stops.push(this.stopWatchResources(active));
    }
    await Promise.allSettled(stops);
    this.watches.clear();
    this.listeners.clear();
  }

  private async resolveTarget(params: {
    target?: string;
    kind?: "pr" | "run";
    repo?: string;
    cwd?: string;
  }): Promise<{ kind: "pr" | "run"; target: string; label: string; repo?: string; runId?: string }> {
    const raw = (params.target ?? "").trim();

    const prMatch = raw.match(PR_URL_RE);
    if (prMatch) {
      const repo = prMatch[1];
      const num = prMatch[2];
      return {
        kind: "pr",
        target: `https://github.com/${repo}/pull/${num}`,
        label: `PR #${num}`,
        repo,
      };
    }

    const runMatch = raw.match(RUN_URL_RE);
    if (runMatch) {
      const repo = runMatch[1];
      const runId = runMatch[2];
      return {
        kind: "run",
        target: `https://github.com/${repo}/actions/runs/${runId}`,
        label: `Run #${runId}`,
        repo,
        runId,
      };
    }

    if (params.kind === "run") {
      const runId = raw.replace(/^#/, "");
      if (!runId) {
        throw new Error("A workflow run ID or URL is required when kind is 'run'.");
      }
      const args = ["run", "view", runId, "--json", "url,databaseId,name"];
      if (params.repo) args.push("-R", params.repo);
      const res = await execGhAllowExit(args, params.cwd);
      if (res.exitCode !== 0 || !res.stdout.trim()) {
        throw new Error(`Could not resolve workflow run ${runId}: ${res.stderr.trim() || "gh run view failed"}`);
      }
      const data = JSON.parse(res.stdout) as { url?: string; databaseId?: number; name?: string };
      const url = data.url ?? runId;
      const m = url.match(RUN_URL_RE);
      return {
        kind: "run",
        target: url,
        label: data.name ? `${data.name} (#${runId})` : `Run #${runId}`,
        repo: m?.[1] ?? params.repo,
        runId,
      };
    }

    // Default: resolve as a PR (by number, branch, or current branch if omitted)
    const prRef = raw.replace(/^#/, "");
    const args = ["pr", "view"];
    if (prRef && prRef !== "current") args.push(prRef);
    if (params.repo) args.push("-R", params.repo);
    args.push("--json", "url,number");
    const res = await execGhAllowExit(args, params.cwd);
    if (res.exitCode !== 0 || !res.stdout.trim()) {
      throw new Error(
        `Could not resolve PR${prRef ? ` '${prRef}'` : " for current branch"}: ${res.stderr.trim() || "gh pr view failed"}`,
      );
    }
    const data = JSON.parse(res.stdout) as { url?: string; number?: number };
    if (!data.url) {
      throw new Error("gh pr view did not return a PR URL.");
    }
    const m = data.url.match(PR_URL_RE);
    return {
      kind: "pr",
      target: data.url,
      label: data.number ? `PR #${data.number}` : (m ? `PR #${m[2]}` : "PR"),
      repo: m?.[1] ?? params.repo,
    };
  }

  private startPrEventListener(active: ActiveWatch): void {
    const child = spawnProcess(
      "gh",
      [
        "event",
        "listen",
        "--resource",
        active.entry.target,
        "--follow",
        "--event",
        "com.github.pull_request.check_suite.status.changed.v1",
      ],
      { stdio: "pipe", cwd: active.cwd },
    );
    active.child = child;

    let stdoutBuf = "";
    child.stdout.on("data", (chunk: Buffer) => {
      if (active.stopped) return;
      stdoutBuf += chunk.toString("utf8");
      const lines = stdoutBuf.split(/\r?\n/);
      stdoutBuf = lines.pop() ?? "";
      for (const line of lines) {
        if (line.trim()) {
          void this.triggerRefresh(active);
        }
      }
    });

    let attachedOnce = false;
    child.stderr.on("data", (chunk: Buffer) => {
      if (active.stopped) return;
      const text = chunk.toString("utf8");
      // gh event listen prints a status line to stderr when the stream attaches;
      // refresh once after attach so earlier completions are never missed.
      if (!attachedOnce && text.trim()) {
        attachedOnce = true;
        void this.triggerRefresh(active);
      }
    });

    child.on("error", (err) => {
      if (active.stopped) return;
      console.error("[gh-watch] gh event listen spawn error, falling back to polling:", err);
      this.fallbackToPolling(active);
    });

    child.on("close", (code) => {
      if (active.stopped || active.entry.status !== "watching") return;
      console.log(`[gh-watch] gh event listen exited (code ${code}), falling back to polling`);
      this.fallbackToPolling(active);
    });

    // Low-frequency safety poll in case of silent stream drops
    active.pollTimer = setInterval(() => {
      if (!active.stopped && active.entry.status === "watching") {
        void this.triggerRefresh(active);
      }
    }, 60_000);
  }

  private fallbackToPolling(active: ActiveWatch): void {
    if (active.stopped || active.entry.status !== "watching") return;
    active.child = undefined;
    if (active.pollTimer) {
      clearInterval(active.pollTimer);
      active.pollTimer = undefined;
    }
    active.entry = {
      ...active.entry,
      mode: "polling",
      updatedAt: Date.now(),
    };
    this.emit(active.entry.agentId);
    this.startPolling(active, 15_000);
  }

  private startPolling(active: ActiveWatch, intervalMs: number): void {
    if (active.pollTimer) clearInterval(active.pollTimer);
    active.pollTimer = setInterval(() => {
      if (!active.stopped && active.entry.status === "watching") {
        void this.triggerRefresh(active);
      }
    }, intervalMs);
  }

  private async triggerRefresh(active: ActiveWatch): Promise<void> {
    if (active.stopped) return;
    if (active.refreshInFlight) {
      active.refreshQueued = true;
      return active.refreshInFlight;
    }
    const run = async () => {
      try {
        if (active.entry.kind === "pr") {
          await this.fetchPrChecks(active);
        } else {
          await this.fetchRunStatus(active);
        }
      } finally {
        active.refreshInFlight = undefined;
        if (active.refreshQueued && !active.stopped && active.entry.status === "watching") {
          active.refreshQueued = false;
          void this.triggerRefresh(active);
        }
      }
    };
    active.refreshInFlight = run();
    return active.refreshInFlight;
  }

  private async fetchPrChecks(active: ActiveWatch): Promise<void> {
    const res = await execGhAllowExit(
      ["pr", "checks", active.entry.target, "--json", "name,state,bucket,workflow,link"],
      active.cwd,
    );

    if (!res.stdout.trim()) {
      // No checks reported yet (e.g. PR just opened) or transient error
      if (res.stderr.includes("no checks reported")) {
        active.entry = {
          ...active.entry,
          checks: [],
          summary: "Waiting for checks to register...",
          updatedAt: Date.now(),
        };
        this.emit(active.entry.agentId);
      }
      return;
    }

    let rawChecks: Array<{
      name?: string;
      state?: string;
      bucket?: string;
      workflow?: string;
      link?: string;
    }>;
    try {
      rawChecks = JSON.parse(res.stdout);
    } catch {
      return;
    }

    const checks: CheckItem[] = rawChecks.map((c) => ({
      name: c.name ?? "check",
      workflow: c.workflow ?? "",
      state: c.state ?? "PENDING",
      bucket: normalizeBucket(c.bucket ?? c.state),
      link: c.link ?? "",
    }));

    const hasPending = checks.some((c) => c.bucket === "pending");
    const hasFailed = checks.some((c) => c.bucket === "fail" || c.bucket === "cancel");
    const isDone = checks.length > 0 && !hasPending;

    const nextStatus: WatchEntry["status"] = isDone ? (hasFailed ? "failed" : "passed") : "watching";
    active.entry = {
      ...active.entry,
      checks,
      status: nextStatus,
      summary: summarizeChecks(checks, nextStatus),
      updatedAt: Date.now(),
      ...(isDone ? { completedAt: Date.now() } : {}),
    };
    this.emit(active.entry.agentId);

    if (isDone) {
      active.stopped = true;
      await this.stopWatchResources(active);
      await sendAgentNotification(active.paseo, active.entry.agentId, formatCompletionMessage(active.entry));
    }
  }

  private async fetchRunStatus(active: ActiveWatch): Promise<void> {
    const runId = active.runId ?? active.entry.target;
    const args = ["run", "view", runId, "--json", "status,conclusion,name,url,jobs"];
    if (active.entry.repo) args.push("-R", active.entry.repo);
    const res = await execGhAllowExit(args, active.cwd);
    if (!res.stdout.trim()) return;

    let data: {
      status?: string;
      conclusion?: string;
      name?: string;
      url?: string;
      jobs?: Array<{ name?: string; status?: string; conclusion?: string; url?: string }>;
    };
    try {
      data = JSON.parse(res.stdout);
    } catch {
      return;
    }

    const checks: CheckItem[] = (data.jobs ?? []).map((j) => {
      const rawState = j.conclusion || j.status || "pending";
      return {
        name: j.name ?? "job",
        workflow: data.name ?? "",
        state: rawState.toUpperCase(),
        bucket: normalizeBucket(rawState),
        link: j.url ?? data.url ?? "",
      };
    });

    const isDone = data.status === "completed";
    const isFailed =
      isDone &&
      (data.conclusion === "failure" ||
        data.conclusion === "cancelled" ||
        data.conclusion === "timed_out" ||
        checks.some((c) => c.bucket === "fail" || c.bucket === "cancel"));

    const nextStatus: WatchEntry["status"] = isDone ? (isFailed ? "failed" : "passed") : "watching";
    active.entry = {
      ...active.entry,
      checks,
      status: nextStatus,
      summary: summarizeChecks(checks, nextStatus),
      updatedAt: Date.now(),
      ...(isDone ? { completedAt: Date.now() } : {}),
    };
    this.emit(active.entry.agentId);

    if (isDone) {
      active.stopped = true;
      await this.stopWatchResources(active);
      await sendAgentNotification(active.paseo, active.entry.agentId, formatCompletionMessage(active.entry));
    }
  }

  private async stopWatchResources(active: ActiveWatch): Promise<void> {
    if (active.pollTimer) {
      clearInterval(active.pollTimer);
      active.pollTimer = undefined;
    }
    if (active.child) {
      const child = active.child;
      active.child = undefined;
      try {
        await terminateProcess(child);
      } catch {
        // ignore already-exited child
      }
    }
  }
}
