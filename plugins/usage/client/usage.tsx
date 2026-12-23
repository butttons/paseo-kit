import { useRpc } from "@getpaseo/plugin/client";
import { Icon, ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { WINDOWS, usageSummary, type UsageSummaryInput } from "../shared/contracts";

const usd = (n: number) => (n >= 100 ? `$${n.toFixed(0)}` : n >= 10 ? `$${n.toFixed(2)}` : n >= 0.01 ? `$${n.toFixed(3)}` : `$${n.toFixed(4)}`);
const compact = (n: number) =>
	n >= 1e9 ? `${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(Math.round(n));

function ColumnChart({ data, theme, height = 120 }: { data: { label: string; value: number }[]; theme: any; height?: number }) {
	const max = Math.max(...data.map((d) => d.value), 1e-9);
	return (
		<View style={{ flexDirection: "row", alignItems: "flex-end", gap: 3, height, borderBottomWidth: 1, borderBottomColor: theme.colors.border }}>
			{data.map((d, i) => (
				<View key={`${d.label}-${i}`} style={{ flex: 1, height: "100%", justifyContent: "flex-end", alignItems: "center", gap: 3 }}>
					<Text style={{ color: theme.colors.foregroundMuted, fontSize: 8, fontFamily: "monospace", fontVariant: ["tabular-nums"] }}>
						{d.value > 0 ? usd(d.value) : ""}
					</Text>
					<View
						style={{
							width: "100%",
							height: `${Math.max(1, (d.value / max) * 82)}%`,
							backgroundColor: d.value > 0 ? theme.colors.accent : theme.colors.surface2,
							borderTopLeftRadius: 3,
							borderTopRightRadius: 3,
						}}
					/>
					<Text style={{ color: theme.colors.foregroundMuted, fontSize: 8, fontFamily: "monospace" }}>{d.label}</Text>
				</View>
			))}
		</View>
	);
}

function HBars({
	rows,
	theme,
	colorUnmatched,
}: {
	rows: { label: string; value: string; frac: number; warn?: boolean }[];
	theme: any;
	colorUnmatched?: boolean;
}) {
	return (
		<View style={{ gap: 8 }}>
			{rows.map((r, i) => (
				<View key={`${r.label}-${i}`} style={{ gap: 4 }}>
					<View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" }}>
						<Text style={{ color: theme.colors.foreground, fontSize: 12, fontFamily: "monospace", flexShrink: 1 }} numberOfLines={1}>
							{r.label}
						</Text>
						<Text
							style={{
								color: theme.colors.foregroundMuted,
								fontSize: 11,
								fontFamily: "monospace",
								fontVariant: ["tabular-nums"],
								marginLeft: 8,
							}}
						>
							{r.value}
						</Text>
					</View>
					<View style={{ height: 4, borderRadius: 2, backgroundColor: theme.colors.surface0, overflow: "hidden" }}>
						<View
							style={{
								height: 4,
								borderRadius: 2,
								width: `${Math.max(r.frac * 100, 1)}%`,
								backgroundColor: r.warn && colorUnmatched ? theme.colors.statusWarning : theme.colors.accent,
							}}
						/>
					</View>
				</View>
			))}
		</View>
	);
}

function Stat({ label, value, theme }: { label: string; value: string; theme: any }) {
	return (
		<View
			style={{
				flex: 1,
				minWidth: 130,
				padding: 12,
				borderRadius: 10,
				backgroundColor: theme.colors.surface1,
				borderWidth: 1,
				borderColor: theme.colors.border,
				gap: 3,
			}}
		>
			<Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>{label}</Text>
			<Text
				style={{
					color: theme.colors.foreground,
					fontSize: 18,
					fontWeight: "600",
					fontFamily: "monospace",
					fontVariant: ["tabular-nums"],
				}}
			>
				{value}
			</Text>
		</View>
	);
}

export function UsageSurface({ theme, layout }: { theme: any; layout: any }) {
	const run = useRpc(usageSummary);
	const [win, setWin] = useState<(typeof WINDOWS)[number] | "range">("7d");
	const [from, setFrom] = useState("");
	const [to, setTo] = useState("");
	const [applied, setApplied] = useState<UsageSummaryInput | null>(null);

	const input: UsageSummaryInput | null =
		win === "range"
			? applied && "from" in applied
				? applied
				: null
			: { window: win };
	const query = useQuery({
		queryKey: ["usage", JSON.stringify(input ?? win)],
		queryFn: () => run(input!),
		enabled: input !== null,
	});

	const validRange = /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to) && from <= to;
	function applyRange() {
		if (validRange) setApplied({ from, to });
	}

	const sm = theme.fontSize?.sm ?? 12;
	const base = theme.fontSize?.base ?? 14;
	const d = query.data;
	const tok = (t?: { input: number; output: number; cacheRead: number; cacheWrite: number }) =>
		t ? t.input + t.output + t.cacheRead + t.cacheWrite : 0;

	const cardStyle = {
		padding: 12,
		borderRadius: 10,
		backgroundColor: theme.colors.surface1,
		borderWidth: 1,
		borderColor: theme.colors.border,
		gap: 10,
	};

	const sectionTitleStyle = {
		color: theme.colors.foregroundMuted,
		fontSize: 11,
		fontWeight: "600" as const,
		textTransform: "uppercase" as const,
		letterSpacing: 0.6,
	};

	const dateInputStyle = {
		flex: 1,
		minWidth: 110,
		maxWidth: 150,
		paddingHorizontal: 10,
		paddingVertical: 6,
		borderRadius: 6,
		borderWidth: 1,
		borderColor: theme.colors.border,
		backgroundColor: theme.colors.surface0,
		color: theme.colors.foreground,
		fontFamily: "monospace",
		fontSize: 12,
	};

	return (
		<View style={{ flex: 1, minHeight: 0, backgroundColor: theme.colors.surface0 }}>
			{/* Header */}
			<View
				style={{
					flexDirection: "row",
					justifyContent: "space-between",
					alignItems: "center",
					paddingHorizontal: layout.compact ? 14 : 20,
					paddingVertical: 11,
					borderBottomWidth: 1,
					borderBottomColor: theme.colors.border,
					gap: 10,
				}}
			>
				<View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
					<Icon name="BarChart3" size={14} color={theme.colors.foregroundMuted} />
					<Text style={{ color: theme.colors.foreground, fontSize: base, fontWeight: "600" }}>
						Usage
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
						numberOfLines={1}
						style={{
							color: theme.colors.foregroundMuted,
							fontSize: 11,
							fontWeight: "500",
							fontVariant: ["tabular-nums"],
						}}
					>
						{d?.range ?? win}
					</Text>
				</View>
			</View>

			{/* Body */}
			<ScrollView
				style={{ flex: 1 }}
				contentContainerStyle={{ padding: layout.compact ? 12 : 16, gap: 12, paddingBottom: 24 }}
			>
				{/* Window picker */}
				<View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
					{WINDOWS.map((w) => {
						const active = win === w;
						return (
							<Pressable
								key={w}
								accessibilityRole="button"
								onPress={() => setWin(w)}
								style={({ pressed }) => ({
									paddingHorizontal: 11,
									paddingVertical: 5,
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
										fontFamily: "monospace",
									}}
								>
									{w}
								</Text>
							</Pressable>
						);
					})}
					<Pressable
						accessibilityRole="button"
						onPress={() => setWin("range")}
						style={({ pressed }) => ({
							paddingHorizontal: 11,
							paddingVertical: 5,
							borderRadius: 999,
							backgroundColor: win === "range" ? theme.colors.accent : theme.colors.surface1,
							borderWidth: 1,
							borderColor: win === "range" ? theme.colors.accent : theme.colors.border,
							opacity: pressed ? 0.7 : 1,
						})}
					>
						<Text
							style={{
								color: win === "range" ? theme.colors.accentForeground : theme.colors.foregroundMuted,
								fontSize: 11,
								fontWeight: win === "range" ? "600" : "500",
								fontFamily: "monospace",
							}}
						>
							range
						</Text>
					</Pressable>
				</View>

				{win === "range" ? (
					<View style={cardStyle}>
						<View style={{ flexDirection: "row", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
							<TextInput
								style={[dateInputStyle, !validRange && from !== "" && { borderColor: theme.colors.statusWarning }]}
								placeholder="YYYY-MM-DD"
								placeholderTextColor={theme.colors.foregroundMuted}
								value={from}
								onChangeText={setFrom}
								autoCapitalize="none"
							/>
							<Text style={{ color: theme.colors.foregroundMuted, fontSize: sm }}>→</Text>
							<TextInput
								style={[dateInputStyle, !validRange && to !== "" && { borderColor: theme.colors.statusWarning }]}
								placeholder="YYYY-MM-DD"
								placeholderTextColor={theme.colors.foregroundMuted}
								value={to}
								onChangeText={setTo}
								autoCapitalize="none"
							/>
							<Pressable
								accessibilityRole="button"
								onPress={applyRange}
								disabled={!validRange}
								style={({ pressed }) => ({
									flexDirection: "row",
									alignItems: "center",
									gap: 5,
									paddingHorizontal: 10,
									paddingVertical: 6,
									borderRadius: 6,
									backgroundColor: validRange ? theme.colors.accent : theme.colors.surface0,
									borderWidth: 1,
									borderColor: validRange ? theme.colors.accent : theme.colors.border,
									opacity: !validRange ? 0.45 : pressed ? 0.7 : 1,
								})}
							>
								<Text
									style={{
										color: validRange ? theme.colors.accentForeground : theme.colors.foregroundMuted,
										fontSize: 11,
										fontWeight: "600",
									}}
								>
									Apply
								</Text>
							</Pressable>
						</View>
						{applied && "from" in applied ? (
							<Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
								{applied.from} → {applied.to} (UTC, inclusive)
							</Text>
						) : (
							<Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
								Enter a start and end date (inclusive, UTC), then Apply.
							</Text>
						)}
					</View>
				) : null}

				{query.isLoading ? (
					<View style={{ paddingVertical: 24, alignItems: "center", gap: 6 }}>
						<Icon name="BarChart3" size={20} color={theme.colors.foregroundMuted} />
						<Text style={{ color: theme.colors.foregroundMuted, fontSize: sm }}>Scanning sessions...</Text>
					</View>
				) : null}

				{query.error ? (
					<View
						style={{
							padding: 12,
							borderRadius: 10,
							backgroundColor: theme.colors.surface1,
							borderWidth: 1,
							borderColor: theme.colors.statusDanger,
						}}
					>
						<Text style={{ color: theme.colors.statusDanger, fontSize: sm }}>{String(query.error)}</Text>
					</View>
				) : null}

				{d ? (
					<>
						{/* KPI Stat cards */}
						<View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
							<Stat label="Cost (our prices)" value={usd(d.cost.total)} theme={theme} />
							<Stat label="Tokens" value={compact(tok(d.tokens))} theme={theme} />
							<Stat label="Sessions" value={String(d.sessions)} theme={theme} />
							<Stat label="Model calls" value={compact(d.messages)} theme={theme} />
						</View>

						{d.unmatchedTokens > 0 ? (
							<View
								style={{
									padding: 12,
									borderRadius: 10,
									backgroundColor: theme.colors.surface1,
									borderWidth: 1,
									borderColor: theme.colors.statusWarning,
									gap: 4,
								}}
							>
								<View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
									<Icon name="TriangleAlert" size={13} color={theme.colors.statusWarning} />
									<Text style={{ color: theme.colors.statusWarning, fontSize: 11, fontWeight: "600" }}>
										{compact(d.unmatchedTokens)} tokens on unpriced models — add to server/prices.ts:
									</Text>
								</View>
								{d.unmatchedModels.slice(0, 8).map((m) => (
									<Text key={m.model} style={{ color: theme.colors.foregroundMuted, fontSize: 11, fontFamily: "monospace" }}>
										· {m.model} — {compact(m.tokens)} tok
									</Text>
								))}
							</View>
						) : null}

						{/* Providers */}
						<View style={cardStyle}>
							<Text style={sectionTitleStyle}>Providers</Text>
							<View style={{ gap: 10 }}>
								{d.byProvider.map((p) => {
									const tot = tok(p.tokens);
									const totalCost = d.cost.total || 1e-9;
									return (
										<View key={p.provider} style={{ gap: 4 }}>
											<View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" }}>
												<Text style={{ color: theme.colors.foreground, fontSize: 13, fontWeight: "600" }}>{p.provider}</Text>
												<Text
													style={{
														color: theme.colors.foregroundMuted,
														fontSize: 11,
														fontFamily: "monospace",
														fontVariant: ["tabular-nums"],
													}}
												>
													{usd(p.cost.total)} · {compact(tot)} tok · {compact(p.calls)} calls · {((p.cost.total / totalCost) * 100).toFixed(0)}%
												</Text>
											</View>
											<View
												style={{
													flexDirection: "row",
													height: 6,
													borderRadius: 3,
													backgroundColor: theme.colors.surface0,
													overflow: "hidden",
												}}
											>
												<View style={{ width: `${Math.max((p.cost.total / totalCost) * 100, 0.5)}%`, backgroundColor: theme.colors.accent }} />
												<View
													style={{
														width: `${Math.min((tok(p.tokens) / (tok(d.tokens) || 1e-9)) * 100, 100 - Math.max((p.cost.total / totalCost) * 100, 0.5))}%`,
														backgroundColor: theme.colors.border,
														opacity: 0.7,
													}}
												/>
											</View>
										</View>
									);
								})}
							</View>
						</View>

						{/* Daily cost */}
						<View style={cardStyle}>
							<Text style={sectionTitleStyle}>Daily Cost</Text>
							<ColumnChart data={d.byDay.map((x) => ({ label: x.day.slice(5), value: x.cost.total }))} theme={theme} />
						</View>

						{/* By model */}
						<View style={cardStyle}>
							<Text style={sectionTitleStyle}>By Model</Text>
							<HBars
								theme={theme}
								colorUnmatched
								rows={d.byModel.slice(0, 12).map((m) => ({
									label: `${m.matched ? "" : "· "}${m.model}`,
									value: `${usd(m.cost.total)}  ${compact(tok(m.tokens))} tok`,
									frac: d.byModel[0].cost.total > 0 ? m.cost.total / d.byModel[0].cost.total : 0,
									warn: !m.matched,
								}))}
							/>
						</View>

						{/* By project */}
						<View style={cardStyle}>
							<Text style={sectionTitleStyle}>By Project</Text>
							<HBars
								theme={theme}
								rows={d.byProject.slice(0, 12).map((p) => ({
									label: p.project,
									value: `${usd(p.cost.total)}  ${p.sessions} sess`,
									frac: d.byProject[0].cost.total > 0 ? p.cost.total / d.byProject[0].cost.total : 0,
								}))}
							/>
						</View>

						{/* Top sessions */}
						<View style={cardStyle}>
							<Text style={sectionTitleStyle}>Top Sessions</Text>
							<View style={{ gap: 6 }}>
								{d.topSessions.slice(0, 12).map((s) => (
									<View
										key={s.sessionId}
										style={{
											padding: 10,
											borderRadius: 8,
											backgroundColor: theme.colors.surface0,
											borderWidth: 1,
											borderColor: theme.colors.border,
											gap: 3,
										}}
									>
										<Text style={{ color: theme.colors.foreground, fontSize: sm, fontWeight: "500" }} numberOfLines={1}>
											{s.agentTitle} — {s.project}
										</Text>
										<Text
											style={{
												color: theme.colors.foregroundMuted,
												fontSize: 10,
												fontFamily: "monospace",
												fontVariant: ["tabular-nums"],
											}}
											numberOfLines={1}
										>
											{usd(s.cost.total)} · {compact(tok(s.tokens))} tok · {s.messages} calls · {s.models.join(", ")} · {s.lastAt.slice(5, 16).replace("T", " ")}
										</Text>
									</View>
								))}
							</View>
						</View>
					</>
				) : null}
			</ScrollView>
		</View>
	);
}
