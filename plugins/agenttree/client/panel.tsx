import { usePaseo } from "@getpaseo/plugin/client";
import { Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";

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
const compact = (n: number) =>
	n >= 1e9 ? `${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(Math.round(n));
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
	const dotColor = (theme.colors as any)[colorKey] ?? theme.colors.foregroundMuted;
	const usage = agent.lastUsage;

	return (
		<View style={{ marginLeft: depth * 14, gap: 4 }}>
			<Pressable
				accessibilityRole="button"
				onPress={() => setExpandedId(isOpen ? null : agent.id)}
				style={({ pressed }) => ({
					flexDirection: "row" as const,
					alignItems: "center" as const,
					gap: 7,
					paddingHorizontal: 8,
					paddingVertical: 6,
					borderRadius: 6,
					backgroundColor: isOpen ? theme.colors.surface0 : "transparent",
					borderWidth: 1,
					borderColor: isOpen ? theme.colors.border : "transparent",
					opacity: pressed ? 0.75 : 1,
				})}
			>
				<View
					style={{
						width: 6,
						height: 6,
						borderRadius: 3,
						backgroundColor: dotColor,
					}}
				/>
				<Text
					style={{
						color: theme.colors.foreground,
						fontSize: theme.fontSize?.sm ?? 12,
						fontWeight: isOpen ? "600" : "500",
						flexShrink: 1,
					}}
					numberOfLines={1}
				>
					{agent.title || agent.id.slice(0, 8)}
					{children.length > 0 ? ` · ${children.length} sub` : ""}
				</Text>
				<Text
					style={{
						color: theme.colors.foregroundMuted,
						fontSize: 10,
						fontFamily: "monospace",
						fontVariant: ["tabular-nums"],
						marginLeft: "auto",
					}}
					numberOfLines={1}
				>
					{String(agent.model ?? agent.runtimeInfo?.model ?? "").split("/").pop()}
					{usage ? `  ${compact(tokensOf(usage))} tok${usage.cost?.total ? ` · ${usd(usage.cost.total)}` : ""}` : ""}
				</Text>
			</Pressable>
			{isOpen ? (
				<View
					style={{
						marginLeft: 12,
						paddingHorizontal: 10,
						paddingVertical: 6,
						borderRadius: 6,
						backgroundColor: theme.colors.surface0,
						borderWidth: 1,
						borderColor: theme.colors.border,
						gap: 3,
					}}
				>
					<Text
						style={{
							color: theme.colors.foregroundMuted,
							fontSize: 10,
							fontFamily: "monospace",
							fontVariant: ["tabular-nums"],
						}}
					>
						{agent.status}
						{agent.activeTurn ? " · turn in flight" : ""}
						{usage ? ` · ctx ${compact(usage.contextWindowUsed ?? 0)}/${compact(usage.contextWindow ?? 0)}` : ""}
					</Text>
					{agent.lastError ? (
						<Text style={{ color: theme.colors.statusDanger, fontSize: 10, fontFamily: "monospace" }} numberOfLines={3}>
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
	const all = useMemo(() => new Map((tree.data ?? []).map((a) => ((a = { ...a, id: String(a.id) }), [String(a.id), a]))), [tree.data]);
	const roots = useMemo(() => {
		const list = [...all.values()].filter((a) => !a.parentAgentId || a.id === agentId || !all.has(String(a.parentAgentId)));
		const own = all.get(agentId);
		if (own && !list.some((a) => a.id === agentId)) list.unshift(own);
		return list.sort(
			(a, b) =>
				(a.parentAgentId === agentId ? -1 : 0) - (b.parentAgentId === agentId ? -1 : 0) ||
				String(a.lastActivityAt ?? "").localeCompare(String(b.lastActivityAt ?? "")),
		);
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

	const sm = theme.fontSize?.sm ?? 12;
	const base = theme.fontSize?.base ?? 14;
	const agentCount = tree.data?.length ?? 0;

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
		<View style={{ flex: 1, minHeight: 0, backgroundColor: theme.colors.surface0 }}>
			{/* Header */}
			<View
				style={{
					flexDirection: "row",
					justifyContent: "space-between",
					alignItems: "center",
					paddingHorizontal: 14,
					paddingVertical: 11,
					borderBottomWidth: 1,
					borderBottomColor: theme.colors.border,
				}}
			>
				<View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
					<Icon name="GitBranch" size={14} color={theme.colors.foregroundMuted} />
					<Text style={{ color: theme.colors.foreground, fontSize: base, fontWeight: "600" }}>
						Agent Tree
					</Text>
				</View>
				<View
					style={{
						paddingHorizontal: 8,
						paddingVertical: 2,
						borderRadius: 999,
						backgroundColor: theme.colors.surface1,
						borderWidth: 1,
						borderColor: theme.colors.border,
					}}
				>
					<Text
						style={{
							color: theme.colors.foregroundMuted,
							fontSize: 11,
							fontWeight: "500",
							fontVariant: ["tabular-nums"],
						}}
					>
						{agentCount} {agentCount === 1 ? "agent" : "agents"}
					</Text>
				</View>
			</View>

			{/* Body */}
			<ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: layout.compact ? 10 : 12, gap: 10, paddingBottom: 20 }}>
				{/* Hierarchy Card */}
				<View
					style={{
						padding: 12,
						borderRadius: 10,
						backgroundColor: theme.colors.surface1,
						borderWidth: 1,
						borderColor: theme.colors.border,
						gap: 6,
					}}
				>
					<Text
						style={{
							color: theme.colors.foregroundMuted,
							fontSize: 11,
							fontWeight: "600",
							textTransform: "uppercase",
							letterSpacing: 0.6,
							marginBottom: 2,
						}}
					>
						Hierarchy
					</Text>
					{roots.length === 0 ? (
						<View style={{ paddingVertical: 18, alignItems: "center", gap: 6 }}>
							<Icon name="GitBranch" size={18} color={theme.colors.foregroundMuted} />
							<Text style={{ color: theme.colors.foregroundMuted, fontSize: sm }}>
								No agents found.
							</Text>
						</View>
					) : (
						roots.map((a) => (
							<Node
								key={a.id}
								agent={a}
								depth={0}
								all={all}
								expandedId={expandedIdOf(a, focusId)}
								setExpandedId={(id) => setSelected(id ?? focusId)}
								theme={theme}
							/>
						))
					)}
				</View>

				{/* Agent selector chips */}
				{all.size > 1 ? (
					<View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
						{[...all.values()].slice(0, 12).map((a) => {
							const active = focusId === a.id;
							return (
								<Pressable
									key={a.id}
									accessibilityRole="button"
									onPress={() => setSelected(a.id)}
									style={({ pressed }) => ({
										paddingHorizontal: 10,
										paddingVertical: 4,
										borderRadius: 999,
										backgroundColor: active ? theme.colors.accent : theme.colors.surface1,
										borderWidth: 1,
										borderColor: active ? theme.colors.accent : theme.colors.border,
										opacity: pressed ? 0.7 : 1,
									})}
								>
									<Text
										style={{
											color: active ? theme.colors.accentForeground : theme.colors.foregroundMuted,
											fontSize: 11,
											fontWeight: active ? "600" : "500",
										}}
										numberOfLines={1}
									>
										{(a.title || a.id.slice(0, 6)).slice(0, 18)}
									</Text>
								</Pressable>
							);
						})}
					</View>
				) : null}

				{/* Timeline Card */}
				<View
					style={{
						padding: 12,
						borderRadius: 10,
						backgroundColor: theme.colors.surface1,
						borderWidth: 1,
						borderColor: theme.colors.border,
						gap: 8,
					}}
				>
					<View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
						<Text
							numberOfLines={1}
							style={{
								flex: 1,
								color: theme.colors.foregroundMuted,
								fontSize: 11,
								fontWeight: "600",
								textTransform: "uppercase",
								letterSpacing: 0.6,
							}}
						>
							Timeline · {(all.get(focusId)?.title ?? focusId.slice(0, 8)) as string}
						</Text>
						{timeline.isFetching ? (
							<Text style={{ color: theme.colors.foregroundMuted, fontSize: 10 }}>updating...</Text>
						) : null}
					</View>

					{timeline.isLoading ? (
						<Text style={{ color: theme.colors.foregroundMuted, fontSize: sm }}>Loading timeline...</Text>
					) : (timeline.data ?? []).length === 0 ? (
						<View style={{ paddingVertical: 16, alignItems: "center", gap: 6 }}>
							<Icon name="MessageSquare" size={18} color={theme.colors.foregroundMuted} />
							<Text style={{ color: theme.colors.foregroundMuted, fontSize: sm }}>
								No timeline activity yet.
							</Text>
						</View>
					) : (
						<View
							style={{
								borderRadius: 8,
								backgroundColor: theme.colors.surface0,
								borderWidth: 1,
								borderColor: theme.colors.border,
								paddingHorizontal: 10,
								paddingVertical: 4,
							}}
						>
							{(timeline.data ?? []).map((item: any, i: number, arr: any[]) => (
								<View
									key={item?.id ?? i}
									style={{
										paddingVertical: 6,
										borderBottomWidth: i < arr.length - 1 ? 1 : 0,
										borderBottomColor: theme.colors.border,
										gap: 2,
									}}
								>
									<Text
										style={{
											color: theme.colors.foregroundMuted,
											fontSize: 10,
											fontFamily: "monospace",
											fontVariant: ["tabular-nums"],
										}}
									>
										{String(item?.type ?? "item")}
										{item?.message?.role ? ` · ${item.message.role}` : ""}
										{item?.timestamp ? ` · ${String(item.timestamp).slice(11, 19)}` : ""}
									</Text>
									<Text style={{ color: theme.colors.foreground, fontSize: sm }} numberOfLines={2}>
										{snippet(item) || "—"}
									</Text>
								</View>
							))}
						</View>
					)}
				</View>
			</ScrollView>
		</View>
	);
}

function expandedIdOf(a: AnyAgent, focusId: string): string | null {
	return focusId === a.id ? a.id : null;
}
