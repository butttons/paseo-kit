import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const TOKENS = z.object({
	input: z.number(),
	output: z.number(),
	cacheRead: z.number(),
	cacheWrite: z.number(),
});
export type Tokens = z.output<typeof TOKENS>;

export const COST = z.object({
	input: z.number(),
	output: z.number(),
	cacheRead: z.number(),
	cacheWrite: z.number(),
	total: z.number(),
});
export type Cost = z.output<typeof COST>;

export const ModelRollup = z.object({
	model: z.string(),
	matched: z.boolean(), // false = no price entry; cost shown but flagged
	sessions: z.number(),
	tokens: TOKENS,
	cost: COST,
});
export type ModelRollup = z.output<typeof ModelRollup>;

export const ProjectRollup = z.object({
	project: z.string(),
	sessions: z.number(),
	tokens: TOKENS,
	cost: COST,
});
export type ProjectRollup = z.output<typeof ProjectRollup>;

export const ProviderRollup = z.object({
	provider: z.string(),
	calls: z.number(),
	tokens: TOKENS,
	cost: COST,
});
export type ProviderRollup = z.output<typeof ProviderRollup>;

export const SessionRow = z.object({
	sessionId: z.string(),
	agentTitle: z.string(),
	project: z.string(),
	models: z.array(z.string()),
	startedAt: z.string(),
	lastAt: z.string(),
	messages: z.number(),
	tokens: TOKENS,
	cost: COST,
});
export type SessionRow = z.output<typeof SessionRow>;

export const DayRollup = z.object({
	day: z.string(), // YYYY-MM-DD (UTC)
	tokens: TOKENS,
	cost: COST,
});

export const UsageSummary = z.object({
	range: z.string(), // human label of the resolved range
	startMs: z.number(),
	endMs: z.number(),
	sessions: z.number(),
	messages: z.number(),
	tokens: TOKENS,
	cost: COST,
	unmatchedTokens: z.number(), // tokens on models with no price entry
	unmatchedModels: z.array(z.object({ model: z.string(), tokens: z.number() })),
	byModel: z.array(ModelRollup),
	byProvider: z.array(ProviderRollup),
	byProject: z.array(ProjectRollup),
	byDay: z.array(DayRollup),
	topSessions: z.array(SessionRow),
});
export type UsageSummary = z.output<typeof UsageSummary>;

export const WINDOWS = ["today", "7d", "30d", "all"] as const;

export const usageSummaryInput = z.union([
	z.object({ window: z.enum(WINDOWS) }),
	z.object({
		from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), // inclusive, UTC
		to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), // inclusive, UTC
	}),
]);
export type UsageSummaryInput = z.input<typeof usageSummaryInput>;

export const usageSummary = defineRpc({
	name: "usage.summary",
	input: usageSummaryInput,
	output: UsageSummary,
});
