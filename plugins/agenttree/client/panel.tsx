import { usePaseo } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

const MONO = "Menlo, monospace";

type AnyAgent = any; // SDK snapshot; fields we touch: id, title, status, model, parentAgentId, lastUsage, activeTurn, lastActivityAt

const STATUS_COLOR: Record<string, string> = {
	running: "statusSuccess",
	error: "statusDanger",
	idle: "foregroundMuted",
	initializing: "statusWarning",
	closed: "foregroundMuted",
};

function tokensOf(u: any): number {
	if (!u) return 0;
	return (u.input ?? 0) + (u.output ?? 0) + (u.cacheRead ?? 0) + (u.cacheWrite ?? 0);
}
const compact = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(Math.round(n)));
const usd = (n: number) => (n >= 10 ? `$${n.toFixed(2)}` : `$${n.toFixed(4)}`);

function Node({
	agent,
	depth,
	all,
	expandedId,
	setExpandedId,
	theme,
}: {
	agent: AnyAgent;
	depth: number;
	all: Map<string, AnyAgent>;
	expandedId: string | null;
	setExpandedId: (id: string | null) => void;
	theme: any;
}) {
	const children = [...all.values()].filter((a) => a.parentAgentId === agent.id);
	const isOpen = expandedId === agent.id;
	const colorKey = STATUS_COLOR[agent.status] ?? "foregroundMuted";
	const usage = agent.lastUsage;

	return (
		<View style={{ marginLeft: depth * 14 }}>
			<Pressable
				accessibilityRole="button"
				onPress={() => setExpandedId(isOpen ? null : agent.id)}
				style={{ flexDirection: "row" as const, alignItems: "center" as const, gap: 6, paddingVertical: 5 }}
			>
				<View
					style={{
						width: 8,
						height: 8,
						borderRadius: 4,
						backgroundColor: (theme.colors as any)[colorKey] ?? theme.colors.foregroundMuted,
					}}
				/>
				<Text style={{ color: theme.colors.foreground, fontSize: 13, flexShrink: 1 }} numberOfLines={1}>
					{agent.title || agent.id.slice(0, 8)}
					{children.length > 0 ? `  ·  ${children.length} sub` : ""}
				</Text>
				<Text style={{ color: theme.colors.foregroundMuted, fontSize: 10, fontFamily: MONO, marginLeft: "auto" }} numberOfLines={1}>
					{String(agent.model ?? agent.runtimeInfo?.model ?? "").split("/").pop()}
					{usage ? `  ${compact(tokensOf(usage))} tok${usage.cost?.total ? ` · ${usd(usage.cost.total)}` : ""}` : ""}
				</Text>
			</Pressable>
			{isOpen ? (
				<View style={{ marginLeft: 14, paddingLeft: 10, borderLeftWidth: 1, borderLeftColor: theme.colors.border, gap: 2, paddingVertical: 4 }}>
					<Text style={{ color: theme.colors.foregroundMuted, fontSize: 10, fontFamily: MONO }}>
						{agent.status}
						{agent.activeTurn ? " · turn in flight" : ""}
						{usage ? ` · ctx ${compact(usage.contextWindowUsed ?? 0)}/${compact(usage.contextWindow ?? 0)}` : ""}
					</Text>
					{agent.lastError ? (
						<Text style={{ color: theme.colors.statusDanger, fontSize: 10, fontFamily: MONO }} numberOfLines={3}>
							{agent.lastError}
						</Text>
					) : null}
				</View>
			) : null}
			{children.map((c) => (
				<Node key={c.id} agent={c} depth={depth + 1} all={all} expandedId={expandedId} setExpandedId={setExpandedId} theme={theme} />
			))}
		</View>
	);
}

export function AgentTreePanel({ theme, layout, agentId }: { theme: any; layout: any; agentId: string }) {
	const paseo = usePaseo();
	const [selected, setSelected] = useState<string | null>(null);

	const tree = useQuery({
		queryKey: ["agenttree"],
		queryFn: async () => {
			const res: any = await (paseo as any).agents.list({});
			const agents: AnyAgent[] = res?.agents ?? res?.items ?? [];
			return agents;
		},
		refetchInterval: 5000,
	});

	// roots: agents with no parent, plus the panel's own agent even if parented
	const all = useMemo(() => new Map((tree.data ?? []).map((a) => (a = { ...a, id: String(a.id) }, [String(a.id), a]))), [tree.data]);
	const roots = useMemo(() => {
		const list = [...all.values()].filter((a) => !a.parentAgentId || a.id === agentId || !all.has(String(a.parentAgentId)));
		const own = all.get(agentId);
		if (own && !list.some((a) => a.id === agentId)) list.unshift(own);
		return list.sort((a, b) => (a.parentAgentId === agentId ? -1 : 0) - (b.parentAgentId === agentId ? -1 : 0) || String(a.lastActivityAt ?? "").localeCompare(String(b.lastActivityAt ?? "")));
	}, [all, agentId]);

	const focusId = selected ?? agentId;
	const timeline = useQuery({
		queryKey: ["agenttree-tl", focusId],
		queryFn: async () => {
			const res: any = await (paseo as any).agents.ref(focusId).timeline.refetch({ direction: "backward", limit: 15 });
			return res?.items ?? [];
		},
		refetchInterval: 5000,
		enabled: !!focusId,
	});

	const styles = useMemo(
		() => ({
			screen: { flex: 1, padding: layout.compact ? 10 : 16, gap: 10, backgroundColor: theme.colors.surface0 },
			section: { color: theme.colors.foregroundMuted, fontSize: 11, textTransform: "uppercase" as const, letterSpacing: 0.5 },
			tlRow: { paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: theme.colors.surface2, gap: 2 },
			tlHead: { color: theme.colors.foregroundMuted, fontSize: 10, fontFamily: MONO },
			tlText: { color: theme.colors.foreground, fontSize: 12 },
			tab: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: theme.colors.surface2 },
			tabOn: { backgroundColor: theme.colors.accent },
			tabText: { color: theme.colors.foregroundMuted, fontSize: 11, fontFamily: MONO },
			tabTextOn: { color: theme.colors.accentForeground, fontSize: 11, fontFamily: MONO },
		}),
		[theme, layout.compact],
	);

	function snippet(item: any): string {
		const t = item?.text ?? item?.content ?? item?.message?.content ?? item?.message?.text ?? "";
		if (Array.isArray(t)) {
			return t
				.map((c: any) => (typeof c === "string" ? c : c?.text ?? ""))
				.join(" ")
				.slice(0, 140);
		}
		return String(t).slice(0, 140);
	}

	return (
		<ScrollView style={styles.screen} contentContainerStyle={{ gap: 10, paddingBottom: 20 }}>
			<Text style={styles.section}>Agent tree ({tree.data?.length ?? 0})</Text>
			{roots.map((a) => (
				<Node key={a.id} agent={a} depth={0} all={all} expandedId={expandedIdOf(a, focusId)} setExpandedId={(id) => setSelected(id ?? focusId)} theme={theme} />
			))}

			<View style={{ flexDirection: "row" as const, gap: 6, flexWrap: "wrap" as const }}>
				{(all.size > 0 ? [...all.values()] : []).slice(0, 12).map((a) => (
					<Pressable key={a.id} accessibilityRole="button" onPress={() => setSelected(a.id)} style={[styles.tab, focusId === a.id && styles.tabOn]}>
						<Text style={[styles.tabText, focusId === a.id && styles.tabTextOn]} numberOfLines={1}>
							{(a.title || a.id.slice(0, 6)).slice(0, 18)}
						</Text>
					</Pressable>
				))}
			</View>

			<Text style={styles.section}>Timeline · {(all.get(focusId)?.title ?? focusId.slice(0, 8)) as string}</Text>
			{timeline.isLoading ? <Text style={styles.tlHead}>loading…</Text> : null}
			{(timeline.data ?? []).map((item: any, i: number) => (
				<View key={item?.id ?? i} style={styles.tlRow}>
					<Text style={styles.tlHead}>
						{String(item?.type ?? "item")}
						{item?.message?.role ? ` · ${item.message.role}` : ""}
						{item?.timestamp ? ` · ${String(item.timestamp).slice(11, 19)}` : ""}
					</Text>
					<Text style={styles.tlText} numberOfLines={2}>
						{snippet(item)}
					</Text>
				</View>
			))}
		</ScrollView>
	);
}

function expandedIdOf(a: AnyAgent, focusId: string): string | null {
	return focusId === a.id ? a.id : null;
}
