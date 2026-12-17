import { readdir, readFile, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Cost, SessionRow, Tokens } from "../shared/contracts";
import { resolvePrice } from "./prices";

const PI_SESSIONS = join(homedir(), ".pi/agent/sessions");
const PASEO_PROJECTS = join(homedir(), ".paseo/projects/projects.json");
const PASEO_WORKSPACES = join(homedir(), ".paseo/projects/workspaces.json");

const zeroTokens = (): Tokens => ({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 });

// Session files are append-only: cache parsed rows per file by mtime+size.
type CacheEntry = { mtimeMs: number; size: number; cwd: string; rows: ParsedRow[] };
const cache = new Map<string, CacheEntry>();

type ParsedRow = {
	ts: number; // epoch ms
	model: string;
	provider: string;
	tokens: Tokens;
	providerCost: number;
};

function tokensOf(u: Record<string, unknown>): Tokens {
	return {
		input: Number(u.input ?? 0),
		output: Number(u.output ?? 0),
		cacheRead: Number(u.cacheRead ?? 0),
		cacheWrite: Number(u.cacheWrite ?? 0),
	};
}

async function parseSessionFile(path: string): Promise<CacheEntry> {
	const s = await stat(path);
	const hit = cache.get(path);
	if (hit && hit.mtimeMs === s.mtimeMs && hit.size === s.size) return hit;
	const rows: ParsedRow[] = [];
	let cwd = "";
	const text = await readFile(path, "utf8");
	for (const line of text.split("\n")) {
		if (line.includes('"cwd"') && !cwd) {
			try {
				const e = JSON.parse(line);
				if (typeof e?.cwd === "string") cwd = e.cwd;
			} catch {}
		}
		if (!line.includes('"usage"')) continue;
		let e: any;
		try {
			e = JSON.parse(line);
		} catch {
			continue;
		}
		if (e?.type !== "message") continue;
		const msg = e.message;
		if (msg?.role !== "assistant" || !msg?.usage) continue;
		rows.push({
			ts: Number(msg.timestamp ?? 0) || Date.parse(msg.timestamp ?? "") || s.mtimeMs,
			model: String(msg.model ?? "unknown"),
			provider: String(msg.provider ?? "unknown"),
			tokens: tokensOf(msg.usage),
			providerCost: Number(msg.usage.cost?.total ?? 0),
		});
	}
	const entry: CacheEntry = { mtimeMs: s.mtimeMs, size: s.size, cwd, rows };
	cache.set(path, entry);
	if (cache.size > 5000) {
		const first = cache.keys().next().value;
		if (first) cache.delete(first);
	}
	return entry;
}

// ── project naming ────────────────────────────────────────────────────────────
// Ground truth: the session's own cwd (header line). Resolve against paseo's
// project registry (rootPath -> displayName); otherwise show the cleaned full
// path (~-collapsed, middle elided when long).

type ProjectEntry = { projectId: string; rootPath: string; displayName: string; customName: string | null };
type WorkspaceEntry = { workspaceId: string; projectId: string; cwd: string; worktreeRoot: string | null };

let projectIndex: Promise<{ byRoot: Map<string, ProjectEntry>; byId: Map<string, ProjectEntry>; wsByCwd: Map<string, ProjectEntry> }> | null = null;

async function loadProjectIndex() {
	if (!projectIndex) {
		projectIndex = (async () => {
			const byRoot = new Map<string, ProjectEntry>();
			const byId = new Map<string, ProjectEntry>();
			const wsByCwd = new Map<string, ProjectEntry>();
			try {
				const projects: ProjectEntry[] = JSON.parse(await readFile(PASEO_PROJECTS, "utf8"));
				for (const p of projects) {
					byRoot.set(p.rootPath, p);
					byId.set(p.projectId, p);
				}
			} catch {}
			try {
				const workspaces: WorkspaceEntry[] = JSON.parse(await readFile(PASEO_WORKSPACES, "utf8"));
				for (const w of workspaces) {
					const p = byId.get(w.projectId);
					if (!p) continue;
					if (w.cwd) wsByCwd.set(w.cwd, p);
					if (w.worktreeRoot) wsByCwd.set(w.worktreeRoot, p);
				}
			} catch {}
			return { byRoot, byId, wsByCwd };
		})();
	}
	return projectIndex;
}

function cleanPath(cwd: string): string {
	const home = homedir();
	let p = cwd.startsWith(home) ? `~${cwd.slice(home.length)}` : cwd;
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
	// cwd under a known project root (worktrees, subdirs, eval runs)
	let best: { p: ProjectEntry; len: number } | null = null;
	for (const [root, p] of byRoot) {
		if (cwd.startsWith(root + "/") && (!best || root.length > best.len)) best = { p, len: root.length };
	}
	if (best) return best.p.customName ?? best.p.displayName;
	return cleanPath(cwd);
}

// ── scan ─────────────────────────────────────────────────────────────────────

export type SessionAgg = {
	id: string;
	project: string;
	agentTitle: string;
	cwd: string;
	startedAt: number;
	lastAt: number;
	messages: number;
	tokens: Tokens;
	cost: Cost;
	providerCost: number;
	models: Set<string>;
	providers: Map<string, { calls: number; tokens: Tokens; cost: Cost }>;
	unmatchedTokens: number;
};

export type ScanResult = {
	sessions: Map<string, SessionAgg>;
	messages: number;
	unmatchedTokens: number;
	unmatchedModels: Map<string, number>;
};

const emptyCost = (): Cost => ({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 });

export async function scanSessions(startMs: number, endMs: number): Promise<ScanResult> {
	const result: ScanResult = { sessions: new Map(), messages: 0, unmatchedTokens: 0, unmatchedModels: new Map() };
	let dirs: string[] = [];
	try {
		dirs = await readdir(PI_SESSIONS);
	} catch {
		return result;
	}
	for (const dir of dirs) {
		const fullDir = join(PI_SESSIONS, dir);
		let files: string[] = [];
		try {
			files = (await readdir(fullDir)).filter((f) => f.endsWith(".jsonl"));
		} catch {
			continue;
		}
		for (const file of files) {
			const parsed = await parseSessionFile(join(fullDir, file));
			const inWindow = parsed.rows.filter((r) => r.ts >= startMs && r.ts <= endMs);
			if (inWindow.length === 0) continue;
			const m = file.match(/([0-9a-f-]{36})\.jsonl$/);
			const sessionId = m ? m[1] : file;
			let agg = result.sessions.get(sessionId);
			if (!agg) {
				agg = {
					id: sessionId,
					project: await projectNameFor(parsed.cwd),
					agentTitle: sessionId.slice(0, 8),
					cwd: parsed.cwd,
					startedAt: inWindow[0].ts,
					lastAt: inWindow[0].ts,
					messages: 0,
					tokens: zeroTokens(),
					cost: emptyCost(),
					providerCost: 0,
					models: new Set(),
					providers: new Map(),
					unmatchedTokens: 0,
				};
				result.sessions.set(sessionId, agg);
			}
			for (const r of inWindow) {
				const { price, matched } = resolvePrice(r.model);
				const cost: Cost = {
					input: (r.tokens.input / 1e6) * price.input,
					output: (r.tokens.output / 1e6) * price.output,
					cacheRead: (r.tokens.cacheRead / 1e6) * price.cacheRead,
					cacheWrite: (r.tokens.cacheWrite / 1e6) * price.cacheWrite,
					total: 0,
				};
				cost.total = cost.input + cost.output + cost.cacheRead + cost.cacheWrite;
				agg.startedAt = Math.min(agg.startedAt, r.ts);
				agg.lastAt = Math.max(agg.lastAt, r.ts);
				agg.messages += 1;
				agg.tokens = {
					input: agg.tokens.input + r.tokens.input,
					output: agg.tokens.output + r.tokens.output,
					cacheRead: agg.tokens.cacheRead + r.tokens.cacheRead,
					cacheWrite: agg.tokens.cacheWrite + r.tokens.cacheWrite,
				};
				agg.cost = {
					input: agg.cost.input + cost.input,
					output: agg.cost.output + cost.output,
					cacheRead: agg.cost.cacheRead + cost.cacheRead,
					cacheWrite: agg.cost.cacheWrite + cost.cacheWrite,
					total: agg.cost.total + cost.total,
				};
				agg.providerCost += r.providerCost;
				agg.models.add(r.model);
				{
					const pe = agg.providers.get(r.provider) ?? { calls: 0, tokens: zeroTokens(), cost: emptyCost() };
					pe.calls += 1;
					pe.tokens = {
						input: pe.tokens.input + r.tokens.input,
						output: pe.tokens.output + r.tokens.output,
						cacheRead: pe.tokens.cacheRead + r.tokens.cacheRead,
						cacheWrite: pe.tokens.cacheWrite + r.tokens.cacheWrite,
					};
					pe.cost = {
						input: pe.cost.input + cost.input,
						output: pe.cost.output + cost.output,
						cacheRead: pe.cost.cacheRead + cost.cacheRead,
						cacheWrite: pe.cost.cacheWrite + cost.cacheWrite,
						total: pe.cost.total + cost.total,
					};
					agg.providers.set(r.provider, pe);
				}
				if (!matched) {
					const t = r.tokens.input + r.tokens.output + r.tokens.cacheRead + r.tokens.cacheWrite;
					agg.unmatchedTokens += t;
					result.unmatchedTokens += t;
					result.unmatchedModels.set(r.model, (result.unmatchedModels.get(r.model) ?? 0) + t);
				}
			}
		}
	}
	for (const s of result.sessions.values()) result.messages += s.messages;
	return result;
}

export type { SessionRow };
