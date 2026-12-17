// Our own pricing registry (USD per million tokens), models.dev-derived.
// Lookup is case-insensitive; lane prefixes and upstream org prefixes are
// stripped ("command-code/xiaomi/mimo-v2.5" -> "mimo-v2.5"), then aliases,
// then dash-family fallback ("deepseek-v4-flash-vision-exp" -> "deepseek-v4-flash").
// Unmatched models still count their tokens (surfaced as unmatchedTokens)
// so gaps in the registry are visible instead of silently $0.

export type Price = {
	input: number;
	output: number;
	cacheRead: number;
	cacheWrite: number;
};

// Bare model ids (lanes + org prefixes stripped), lowercase. Keep alphabetical.
export const PRICES: Record<string, Price> = {
	"claude-3-5-haiku": { input: 0.8, output: 4, cacheRead: 0.08, cacheWrite: 1 },
	"claude-3-5-haiku-latest": { input: 0.8, output: 4, cacheRead: 0.08, cacheWrite: 1 },
	"claude-haiku-4-5": { input: 1, output: 5, cacheRead: 0.1, cacheWrite: 1.25 },
	"claude-opus-4-6": { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 },
	"claude-opus-4-8": { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 },
	"claude-opus-5": { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 },
	"claude-sonnet-4-6": { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 },
	"claude-sonnet-5": { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 },
	"deepseek-v4-flash": { input: 0.27, output: 1.1, cacheRead: 0.07, cacheWrite: 0.27 },
	"deepseek-flash": { input: 0.15, output: 0.6, cacheRead: 0.003, cacheWrite: 0.15 },
	"deepseek-v4-pro": { input: 0.5, output: 2.0, cacheRead: 0.1, cacheWrite: 0.5 },
	"gemini-3.8-flash": { input: 0.15, output: 0.6, cacheRead: 0.04, cacheWrite: 0.15 },
	"glm-5": { input: 0.6, output: 2.2, cacheRead: 0.11, cacheWrite: 0.6 },
	"glm-5.1": { input: 0.6, output: 2.2, cacheRead: 0.11, cacheWrite: 0.6 },
	"glm-5.2": { input: 0.6, output: 2.2, cacheRead: 0.11, cacheWrite: 0.6 },
	"glm-5.3": { input: 0.6, output: 2.2, cacheRead: 0.11, cacheWrite: 0.6 },
	"glm-5.3-flash": { input: 0.1, output: 0.4, cacheRead: 0.02, cacheWrite: 0.1 },
	"gpt-5.4": { input: 1.25, output: 10, cacheRead: 0.13, cacheWrite: 1.25 },
	"gpt-5.4-mini": { input: 0.25, output: 2, cacheRead: 0.03, cacheWrite: 0.25 },
	"gpt-5.5": { input: 1.25, output: 10, cacheRead: 0.13, cacheWrite: 1.25 },
	"gpt-5.6-luna": { input: 1.75, output: 14, cacheRead: 0.18, cacheWrite: 1.75 },
	"gpt-5.6-sol": { input: 1.75, output: 14, cacheRead: 0.18, cacheWrite: 1.75 },
	"gpt-5.6-terra": { input: 1.75, output: 14, cacheRead: 0.18, cacheWrite: 1.75 },
	"gpt-6-astra": { input: 2.5, output: 20, cacheRead: 0.25, cacheWrite: 2.5 },
	"grok-4.5": { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 },
	"grok-4.6": { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 },
	"hy3": { input: 0.14, output: 0.58, cacheRead: 0.035, cacheWrite: 0.14 },
	"hy3-preview": { input: 0.18, output: 0.6, cacheRead: 0.06, cacheWrite: 0.18 },
	"hy4-preview": { input: 0.834, output: 2.501, cacheRead: 0.042, cacheWrite: 0.834 },
	"kimi-k2.5": { input: 0.6, output: 2.5, cacheRead: 0.15, cacheWrite: 0.6 },
	"kimi-k2.6": { input: 0.6, output: 2.5, cacheRead: 0.15, cacheWrite: 0.6 },
	"kimi-k2.7-code": { input: 0.6, output: 2.5, cacheRead: 0.15, cacheWrite: 0.6 },
	"kimi-k3": { input: 0.6, output: 2.5, cacheRead: 0.15, cacheWrite: 0.6 },
	"kimi-k3-256k": { input: 0.6, output: 2.5, cacheRead: 0.15, cacheWrite: 0.6 },
	"mimo-v2-omni": { input: 0.4, output: 2, cacheRead: 0.08, cacheWrite: 0.4 },
	"laguna-s-2.1": { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, // poolside free tier
	"laguna-s-2.1-free": { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	"longcat-2.0": { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, // free lane
	"minimax-m2.5": { input: 0.3, output: 1.2, cacheRead: 0.03, cacheWrite: 0.3 },
	"minimax-m2.7": { input: 0.3, output: 1.2, cacheRead: 0.03, cacheWrite: 0.3 },
	"minimax-m3": { input: 0.3, output: 1.2, cacheRead: 0.03, cacheWrite: 0.3 },
	"mimo-v2.5": { input: 0.2, output: 0.8, cacheRead: 0.02, cacheWrite: 0.2 },
	"mimo-v2.5-pro": { input: 0.35, output: 1.4, cacheRead: 0.04, cacheWrite: 0.35 },
	"mimo-v2-pro": { input: 0.35, output: 1.4, cacheRead: 0.04, cacheWrite: 0.35 },
	"muse-spark-1.2": { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, // contributor lanes = free
	"muse-spark-1.2-contributor": { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	"muse-spark-1.3": { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	"muse-spark-1.3-contributor": { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	"ox-alpha": { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, // stealth lane, free
	"ox-alpha-free": { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	"free": { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, // openrouter/free etc.
	"qwen3.7-flash": { input: 0.1, output: 0.4, cacheRead: 0.02, cacheWrite: 0.1 },
	"qwen3.8-max": { input: 0.4, output: 1.6, cacheRead: 0.04, cacheWrite: 0.4 },
};

// Wire ids that don't resolve by stripping prefixes.
export const ALIASES: Record<string, string> = {
	"kimi-for-coding": "kimi-k2.7-code",
	"kimi-for-coding-highspeed": "kimi-k2.7-code",
	k3: "kimi-k3",
	"k3-256k": "kimi-k3-256k",
	k2p7: "kimi-k2.7-code",
	"omen-alpha": "ox-alpha-free",
};

// Gateway lane prefixes, may repeat (poolside/poolside/...).
const LANE_RE = /^(opencode-go|command-code|kimi-coding|kimi-code|chatgpt|openai|openrouter|poolside|zai|exe)\//;
// Upstream org prefixes seen on command-code/openrouter style ids.
const ORG_RE = /^(meta|xiaomi|deepseek|z-ai|zai-org|qwen|Qwen|moonshotai|google|xai|stepfun|tencent|thinkingmachines|nvidia|sakana|poolside|minimaxai|inclusionai|meituan|MiniMaxAI|stealth)\//i;

export function stripPrefixes(id: string): string {
	let bare = id;
	while (LANE_RE.test(bare)) bare = bare.replace(LANE_RE, "");
	if (ORG_RE.test(bare)) bare = bare.replace(ORG_RE, "");
	return bare;
}

const ZERO: Price = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };

export function resolvePrice(modelId: string): { price: Price; matched: boolean } {
	const bare = stripPrefixes(modelId).toLowerCase();
	const candidates = [modelId.toLowerCase(), bare, ALIASES[bare]].filter(Boolean) as string[];
	const parts = bare.split("-");
	for (let i = parts.length - 1; i > 1; i--) candidates.push(parts.slice(0, i).join("-"));
	for (const c of candidates) {
		const p = PRICES[c] ?? PRICES[ALIASES[c] ?? ""];
		if (p) return { price: p, matched: true };
	}
	return { price: ZERO, matched: false };
}
