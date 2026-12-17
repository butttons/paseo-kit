import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { homedir, platform } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { DevServer } from "../shared/contracts";

const pexec = promisify(execFile);
const HOME = homedir();

// ── paseo project registry (same join as the usage plugin) ──────────────────
type ProjectEntry = { projectId: string; rootPath: string; displayName: string; customName: string | null };
type WorkspaceEntry = { projectId: string; cwd: string; worktreeRoot: string | null };

let projectIndex: Promise<{ byRoot: Map<string, ProjectEntry>; wsByCwd: Map<string, ProjectEntry> }> | null = null;

function loadProjectIndex() {
	if (!projectIndex) {
		projectIndex = (async () => {
			const byRoot = new Map<string, ProjectEntry>();
			const wsByCwd = new Map<string, ProjectEntry>();
			try {
				const projects: ProjectEntry[] = JSON.parse(await readFile(join(HOME, ".paseo/projects/projects.json"), "utf8"));
				for (const p of projects) byRoot.set(p.rootPath, p);
				const workspaces: WorkspaceEntry[] = JSON.parse(await readFile(join(HOME, ".paseo/projects/workspaces.json"), "utf8"));
				for (const w of workspaces) {
					const p = byRoot.get(w.projectId) ?? [...byRoot.values()].find((x) => x.projectId === w.projectId);
					if (!p) continue;
					if (w.cwd) wsByCwd.set(w.cwd, p);
					if (w.worktreeRoot) wsByCwd.set(w.worktreeRoot, p);
				}
			} catch {}
			return { byRoot, wsByCwd };
		})();
	}
	return projectIndex;
}

function cleanPath(cwd: string): string {
	let p = cwd.startsWith(HOME) ? `~${cwd.slice(HOME.length)}` : cwd;
	if (p.length > 48) {
		const parts = p.split("/");
		p = `${parts.slice(0, 2).join("/")}/…/${parts.slice(-2).join("/")}`;
	}
	return p;
}

async function projectNameFor(cwd: string): Promise<string> {
	if (!cwd) return "unknown";
	const { byRoot, wsByCwd } = await loadProjectIndex();
	const direct = wsByCwd.get(cwd) ?? byRoot.get(cwd);
	if (direct) return direct.customName ?? direct.displayName;
	let best: { p: ProjectEntry; len: number } | null = null;
	for (const [root, p] of byRoot) {
		if (cwd.startsWith(root + "/") && (!best || root.length > best.len)) best = { p, len: root.length };
	}
	if (best) return best.p.customName ?? best.p.displayName;
	return cleanPath(cwd);
}

async function cwdOfPid(pid: number, plat: string): Promise<string> {
	try {
		if (plat === "darwin") {
			const { stdout } = await pexec("lsof", ["-a", "-p", String(pid), "-d", "cwd", "-Fn"], { timeout: 5000 });
			const line = stdout.split("\n").find((l) => l.startsWith("n"));
			return line ? line.slice(1) : "";
		}
		return (await readFile(`/proc/${pid}/cwd`, "utf8").catch(() => "")) || (await pexec("readlink", [`/proc/${pid}/cwd`], { timeout: 5000 })).stdout.trim();
	} catch {
		return "";
	}
}

async function commandOfPid(pid: number, plat: string): Promise<string | undefined> {
	try {
		if (plat === "darwin") {
			const { stdout } = await pexec("ps", ["-p", String(pid), "-o", "command="], { timeout: 5000 });
			return stdout.trim() || undefined;
		}
		const raw = await readFile(`/proc/${pid}/cmdline`, "utf8").catch(() => "");
		return raw ? raw.replace(/\0/g, " ").trim() : undefined;
	} catch {
		return undefined;
	}
}

type Listener = { port: number; address: string; pid: number; process: string };

async function listenersLinux(): Promise<Listener[]> {
	const { stdout } = await pexec("ss", ["-H", "-tlnp"], { timeout: 10000 });
	const out: Listener[] = [];
	for (const line of stdout.split("\n")) {
		// LISTEN 0 511 0.0.0.0:3000 0.0.0.0:* users:(("node",pid=123,fd=18))
		const m = line.match(/\s([\d.]+|\[[^\]]+\]|\*):(\d+)\s+.*users:\(\("([^"]+)",pid=(\d+)/);
		if (!m) continue;
		out.push({ address: m[1], port: Number(m[2]), process: m[3], pid: Number(m[4]) });
	}
	return out;
}

async function listenersDarwin(): Promise<Listener[]> {
	const { stdout } = await pexec("lsof", ["-iTCP", "-sTCP:LISTEN", "-P", "-n"], { timeout: 10000 });
	const out: Listener[] = [];
	const seen = new Set<string>();
	for (const line of stdout.split("\n").slice(1)) {
		// node 12345 user 24u IPv4 ... TCP *:3000 (LISTEN) — or 127.0.0.1:3000
		const m = line.match(/^(\S+)\s+(\d+)\s+\S+\s+.*TCP\s+(\S+):(\d+)\s+\(LISTEN\)/);
		if (!m) continue;
		const key = `${m[2]}:${m[4]}`;
		if (seen.has(key)) continue;
		seen.add(key);
		out.push({ process: m[1], pid: Number(m[2]), address: m[3], port: Number(m[4]) });
	}
	return out;
}

export async function listServers(): Promise<{ platform: string; servers: DevServer[] }> {
	const plat = platform();
	let listeners: Listener[] = [];
	try {
		listeners = plat === "darwin" ? await listenersDarwin() : await listenersLinux();
	} catch (e) {
		throw new Error(`port scan failed (${plat}): ${String(e).slice(0, 200)}`);
	}
	const servers = await Promise.all(
		listeners
			.sort((a, b) => a.port - b.port)
			.map(async (l): Promise<DevServer> => {
				const cwd = await cwdOfPid(l.pid, plat);
				const command = await commandOfPid(l.pid, plat);
				return {
					port: l.port,
					address: l.address,
					pid: l.pid,
					process: l.process,
					command,
					cwd,
					project: await projectNameFor(cwd),
				};
			}),
	);
	return { platform: plat, servers };
}

export async function killServer(pid: number, port: number): Promise<{ killed: boolean; detail: string }> {
	const plat = platform();
	try {
		if (plat === "win32") throw new Error("unsupported platform");
		await pexec("kill", ["-9", String(pid)], { timeout: 5000 });
		// brief settle, then verify the port actually freed
		await new Promise((r) => setTimeout(r, 400));
		const after = plat === "darwin" ? await listenersDarwin() : await listenersLinux();
		const still = after.some((l) => l.port === port && l.pid === pid);
		return still ? { killed: false, detail: `pid ${pid} still listening on :${port}` } : { killed: true, detail: `killed pid ${pid}` };
	} catch (e) {
		return { killed: false, detail: String(e).slice(0, 200) };
	}
}
