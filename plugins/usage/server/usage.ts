import type { RpcInput, RpcOutput } from "@getpaseo/plugin";
import type { Cost, Tokens, UsageSummaryInput } from "../shared/contracts";
import { usageSummary } from "../shared/contracts";
import { resolvePrice } from "./prices";
import { scanSessions } from "./scan";

const emptyTokens = (): Tokens => ({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 });
const emptyCost = (): Cost => ({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 });

type Agg = { count: number; tokens: Tokens; cost: Cost };

function addTo(map: Map<string, Agg>, key: string, tokens: Tokens, cost: Cost, count = 1): void {
	const e = map.get(key) ?? { count: 0, tokens: emptyTokens(), cost: emptyCost() };
	e.count += count;
	e.tokens = {
		input: e.tokens.input + tokens.input,
		output: e.tokens.output + tokens.output,
		cacheRead: e.tokens.cacheRead + tokens.cacheRead,
		cacheWrite: e.tokens.cacheWrite + tokens.cacheWrite,
	};
	e.cost = {
		input: e.cost.input + cost.input,
		output: e.cost.output + cost.output,
		cacheRead: e.cost.cacheRead + cost.cacheRead,
		cacheWrite: e.cost.cacheWrite + cost.cacheWrite,
		total: e.cost.total + cost.total,
	};
	map.set(key, e);
}

function resolveRange(input: UsageSummaryInput): { startMs: number; endMs: number; label: string } {
	const now = Date.now();
	if ("window" in input) {
		const startOfDay = new Date();
		startOfDay.setUTCHours(0, 0, 0, 0);
		switch (input.window) {
			case "today":
				return { startMs: startOfDay.getTime(), endMs: now, label: "today" };
			case "7d":
				return { startMs: now - 7 * 86_400_000, endMs: now, label: "7d" };
			case "30d":
				return { startMs: now - 30 * 86_400_000, endMs: now, label: "30d" };
			case "all":
				return { startMs: 0, endMs: now, label: "all" };
		}
	}
	// explicit inclusive UTC date range
	const startMs = Date.parse(`${input.from}T00:00:00Z`);
	const endMs = Math.min(Date.parse(`${input.to}T23:59:59.999Z`), now);
	if (Number.isNaN(startMs) || Number.isNaN(endMs) || startMs > endMs) throw new Error(`invalid range: ${input.from}..${input.to}`);
	return { startMs, endMs, label: `${input.from} → ${input.to}` };
}

export async function usageSummaryHandler(input: RpcInput<typeof usageSummary>): Promise<RpcOutput<typeof usageSummary>> {
	const { startMs, endMs, label } = resolveRange(input);
	const { sessions, messages, unmatchedTokens, unmatchedModels } = await scanSessions(startMs, endMs);

	const byModel = new Map<string, Agg>();
	const byProvider = new Map<string, { calls: number; tokens: Tokens; cost: Cost }>();
	const byProject = new Map<string, Agg>();
	const byDay = new Map<string, Agg>();
	const totals = { tokens: emptyTokens(), cost: emptyCost(), sessions: 0 };

	const sorted = [...sessions.values()].sort((a, b) => b.lastAt - a.lastAt);
	for (const s of sorted) {
		totals.sessions += 1;
		totals.tokens = {
			input: totals.tokens.input + s.tokens.input,
			output: totals.tokens.output + s.tokens.output,
			cacheRead: totals.tokens.cacheRead + s.tokens.cacheRead,
			cacheWrite: totals.tokens.cacheWrite + s.tokens.cacheWrite,
		};
		totals.cost = {
			input: totals.cost.input + s.cost.input,
			output: totals.cost.output + s.cost.output,
			cacheRead: totals.cost.cacheRead + s.cost.cacheRead,
			cacheWrite: totals.cost.cacheWrite + s.cost.cacheWrite,
			total: totals.cost.total + s.cost.total,
		};
		// per-model attribution: tokens/cost split evenly across the session's models
		for (const model of s.models) {
			addTo(
				byModel,
				model,
				{
					input: s.tokens.input / s.models.size,
					output: s.tokens.output / s.models.size,
					cacheRead: s.tokens.cacheRead / s.models.size,
					cacheWrite: s.tokens.cacheWrite / s.models.size,
				},
				{
					input: s.cost.input / s.models.size,
					output: s.cost.output / s.models.size,
					cacheRead: s.cost.cacheRead / s.models.size,
					cacheWrite: s.cost.cacheWrite / s.models.size,
					total: s.cost.total / s.models.size,
				},
				1 / s.models.size,
			);
		}
		addTo(byProject, s.project, s.tokens, s.cost);
		for (const [provider, pe] of s.providers) {
			const e = byProvider.get(provider) ?? { calls: 0, tokens: emptyTokens(), cost: emptyCost() };
			e.calls += pe.calls;
			e.tokens = {
				input: e.tokens.input + pe.tokens.input,
				output: e.tokens.output + pe.tokens.output,
				cacheRead: e.tokens.cacheRead + pe.tokens.cacheRead,
				cacheWrite: e.tokens.cacheWrite + pe.tokens.cacheWrite,
			};
			e.cost = {
				input: e.cost.input + pe.cost.input,
				output: e.cost.output + pe.cost.output,
				cacheRead: e.cost.cacheRead + pe.cost.cacheRead,
				cacheWrite: e.cost.cacheWrite + pe.cost.cacheWrite,
				total: e.cost.total + pe.cost.total,
			};
			byProvider.set(provider, e);
		}
		addTo(byDay, new Date(s.lastAt).toISOString().slice(0, 10), s.tokens, s.cost);
	}

	return {
		range: label,
		startMs,
		endMs,
		sessions: totals.sessions,
		messages,
		tokens: totals.tokens,
		cost: totals.cost,
		unmatchedTokens,
		unmatchedModels: [...unmatchedModels.entries()]
			.map(([model, tokens]) => ({ model, tokens }))
			.sort((a, b) => b.tokens - a.tokens),
		byModel: [...byModel.entries()]
			.map(([model, e]) => ({
				model,
				matched: resolvePrice(model).matched,
				sessions: Math.max(1, Math.round(e.count)),
				tokens: e.tokens,
				cost: e.cost,
			}))
			.sort((a, b) => b.cost.total - a.cost.total),
		byProvider: [...byProvider.entries()]
			.map(([provider, e]) => ({ provider, calls: e.calls, tokens: e.tokens, cost: e.cost }))
			.sort((a, b) => b.cost.total - a.cost.total),
		byProject: [...byProject.entries()]
			.map(([project, e]) => ({ project, sessions: e.count, tokens: e.tokens, cost: e.cost }))
			.sort((a, b) => b.cost.total - a.cost.total),
		byDay: [...byDay.entries()]
			.map(([day, e]) => ({ day, tokens: e.tokens, cost: e.cost }))
			.sort((a, b) => a.day.localeCompare(b.day)),
		topSessions: sorted.slice(0, 20).map((s) => ({
			sessionId: s.id,
			agentTitle: s.agentTitle,
			project: s.project,
			models: [...s.models],
			startedAt: new Date(s.startedAt).toISOString(),
			lastAt: new Date(s.lastAt).toISOString(),
			messages: s.messages,
			tokens: s.tokens,
			cost: s.cost,
		})),
	};
}
