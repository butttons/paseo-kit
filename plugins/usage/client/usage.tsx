import { useRpc } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { WINDOWS, usageSummary, type UsageSummaryInput } from "../shared/contracts";

const MONO = "Menlo, monospace";
const usd = (n: number) => (n >= 100 ? `$${n.toFixed(0)}` : n >= 10 ? `$${n.toFixed(2)}` : n >= 0.01 ? `$${n.toFixed(3)}` : `$${n.toFixed(4)}`);
const compact = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(Math.round(n)));

function ColumnChart({ data, theme, height = 120 }: { data: { label: string; value: number }[]; theme: any; height?: number }) {
	const max = Math.max(...data.map((d) => d.value), 1e-9);
	return (
		<View style={{ flexDirection: "row", alignItems: "flex-end", gap: 3, height, borderBottomWidth: 1, borderBottomColor: theme.colors.border, paddingBottom: 0 }}>
			{data.map((d, i) => (
				<View key={`${d.label}-${i}`} style={{ flex: 1, height: "100%", justifyContent: "flex-end", alignItems: "center", gap: 3 }}>
					<Text style={{ color: theme.colors.foregroundMuted, fontSize: 8, fontFamily: MONO }}>
						{d.value > 0 ? usd(d.value) : ""}
					</Text>
					<View
						style={{
							width: "100%",
							height: `${Math.max(1, (d.value / max) * 82)}%`,
							backgroundColor: d.value > 0 ? theme.colors.accent : theme.colors.surface2,
							borderTopLeftRadius: 2,
							borderTopRightRadius: 2,
						}}
					/>
					<Text style={{ color: theme.colors.foregroundMuted, fontSize: 8, fontFamily: MONO }}>{d.label}</Text>
				</View>
			))}
		</View>
	);
}

function HBars({ rows, theme, colorUnmatched }: { rows: { label: string; value: string; frac: number; warn?: boolean }[]; theme: any; colorUnmatched?: boolean }) {
	return (
		<View style={{ gap: 6 }}>
			{rows.map((r, i) => (
				<View key={`${r.label}-${i}`} style={{ gap: 3 }}>
					<View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" }}>
						<Text style={{ color: theme.colors.foreground, fontSize: 12, fontFamily: MONO, flexShrink: 1 }} numberOfLines={1}>
							{r.label}
						</Text>
						<Text style={{ color: theme.colors.foregroundMuted, fontSize: 11, fontFamily: MONO, marginLeft: 8 }}>{r.value}</Text>
					</View>
					<View style={{ height: 4, borderRadius: 2, backgroundColor: theme.colors.surface2 }}>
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
		<View style={{ flex: 1, minWidth: 130, padding: 10, borderRadius: 10, backgroundColor: theme.colors.surface1, gap: 2 }}>
			<Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>{label}</Text>
			<Text style={{ color: theme.colors.foreground, fontSize: 18, fontWeight: "600", fontFamily: MONO }}>{value}</Text>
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

	const styles = useMemo(
		() => ({
			screen: { flex: 1, padding: layout.compact ? 12 : 20, gap: 14, backgroundColor: theme.colors.surface0 },
			picker: { flexDirection: "row" as const, gap: 8 },
			pill: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, backgroundColor: theme.colors.surface2 },
			pillOn: { backgroundColor: theme.colors.accent },
			pillText: { color: theme.colors.foregroundMuted, fontSize: 12, fontFamily: MONO },
			pillTextOn: { color: theme.colors.accentForeground, fontSize: 12, fontFamily: MONO },
			section: { color: theme.colors.foregroundMuted, fontSize: 11, textTransform: "uppercase" as const, letterSpacing: 0.5 },
			dateInput: {
				flex: 1,
				minWidth: 110,
				maxWidth: 150,
				padding: 8,
				borderRadius: 8,
				borderWidth: 1,
				borderColor: theme.colors.border,
				backgroundColor: theme.colors.surface2,
				color: theme.colors.foreground,
				fontFamily: MONO,
				fontSize: 12,
			},
			warn: { color: theme.colors.statusWarning, fontSize: 11 },
			error: { color: theme.colors.statusDanger },
		}),
		[theme, layout.compact],
	);

	const d = query.data;
	const tok = (t?: { input: number; output: number; cacheRead: number; cacheWrite: number }) => (t ? t.input + t.output + t.cacheRead + t.cacheWrite : 0);

	return (
		<ScrollView style={styles.screen} contentContainerStyle={{ gap: 14, paddingBottom: 24 }}>
			<View style={styles.picker}>
				{WINDOWS.map((w) => (
					<Pressable key={w} accessibilityRole="button" onPress={() => setWin(w)} style={[styles.pill, win === w && styles.pillOn]}>
						<Text style={[styles.pillText, win === w && styles.pillTextOn]}>{w}</Text>
					</Pressable>
				))}
				<Pressable accessibilityRole="button" onPress={() => setWin("range")} style={[styles.pill, win === "range" && styles.pillOn]}>
					<Text style={[styles.pillText, win === "range" && styles.pillTextOn]}>range</Text>
				</Pressable>
			</View>

			{win === "range" ? (
				<View style={{ gap: 8 }}>
					<View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
						<TextInput
							style={[styles.dateInput, !validRange && from !== "" && { borderColor: theme.colors.statusWarning }]}
							placeholder="YYYY-MM-DD"
							placeholderTextColor={theme.colors.foregroundMuted}
							value={from}
							onChangeText={setFrom}
							autoCapitalize="none"
						/>
						<Text style={{ color: theme.colors.foregroundMuted }}>→</Text>
						<TextInput
							style={[styles.dateInput, !validRange && to !== "" && { borderColor: theme.colors.statusWarning }]}
							placeholder="YYYY-MM-DD"
							placeholderTextColor={theme.colors.foregroundMuted}
							value={to}
							onChangeText={setTo}
							autoCapitalize="none"
						/>
						<Pressable accessibilityRole="button" onPress={applyRange} disabled={!validRange} style={[styles.pill, validRange && styles.pillOn, !validRange && { opacity: 0.4 }]}>
							<Text style={[styles.pillText, validRange && styles.pillTextOn]}>Go</Text>
						</Pressable>
					</View>
					{applied && "from" in applied ? <Text style={styles.warn}>{applied.from} → {applied.to} (UTC, inclusive)</Text> : null}
				</View>
			) : null}

			{query.isLoading ? <Text style={styles.warn}>Scanning sessions…</Text> : null}
			{query.error ? <Text style={styles.error}>{String(query.error)}</Text> : null}

			{win === "range" && !input ? <Text style={styles.warn}>Enter a start and end date (inclusive, UTC), then Go.</Text> : null}

			{d ? (
				<>
					<Text style={styles.warn}>{d.range}</Text>
					<View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
						<Stat label="Cost (our prices)" value={usd(d.cost.total)} theme={theme} />
						<Stat label={`Tokens`} value={compact(tok(d.tokens))} theme={theme} />
						<Stat label="Sessions" value={String(d.sessions)} theme={theme} />
						<Stat label="Model calls" value={compact(d.messages)} theme={theme} />
					</View>

					{d.unmatchedTokens > 0 ? (
						<View style={{ gap: 3 }}>
							<Text style={styles.warn}>
								⚠ {compact(d.unmatchedTokens)} tokens on unpriced models — add to server/prices.ts:
							</Text>
							{d.unmatchedModels.slice(0, 8).map((m) => (
								<Text key={m.model} style={styles.warn}>{`   · ${m.model} — ${compact(m.tokens)} tok`}</Text>
							))}
						</View>
					) : null}

					<Text style={styles.section}>Providers</Text>
					<View style={{ gap: 10 }}>
						{d.byProvider.map((p) => {
							const tot = tok(p.tokens);
							const totalCost = d.cost.total || 1e-9;
							return (
								<View key={p.provider} style={{ gap: 4 }}>
									<View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" }}>
										<Text style={{ color: theme.colors.foreground, fontSize: 13, fontWeight: "600" }}>{p.provider}</Text>
										<Text style={{ color: theme.colors.foregroundMuted, fontSize: 11, fontFamily: MONO }}>
											{usd(p.cost.total)} · {compact(tot)} tok · {compact(p.calls)} calls · {((p.cost.total / totalCost) * 100).toFixed(0)}%
										</Text>
									</View>
									<View style={{ flexDirection: "row", height: 8, borderRadius: 4, backgroundColor: theme.colors.surface2, overflow: "hidden" }}>
										<View style={{ width: `${Math.max((p.cost.total / totalCost) * 100, 0.5)}%`, backgroundColor: theme.colors.accent }} />
										<View style={{ width: `${Math.min((tok(p.tokens) / (tok(d.tokens) || 1e-9)) * 100, 100 - Math.max((p.cost.total / totalCost) * 100, 0.5))}%`, backgroundColor: theme.colors.border, opacity: 0.7 }} />
									</View>
								</View>
							);
						})}
					</View>

					<Text style={styles.section}>Daily cost</Text>
					<ColumnChart data={d.byDay.map((x) => ({ label: x.day.slice(5), value: x.cost.total }))} theme={theme} />

					<Text style={styles.section}>By model</Text>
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

					<Text style={styles.section}>By project</Text>
					<HBars
						theme={theme}
						rows={d.byProject.slice(0, 12).map((p) => ({
							label: p.project,
							value: `${usd(p.cost.total)}  ${p.sessions} sess`,
							frac: d.byProject[0].cost.total > 0 ? p.cost.total / d.byProject[0].cost.total : 0,
						}))}
					/>

					<Text style={styles.section}>Top sessions</Text>
					<View style={{ gap: 6 }}>
						{d.topSessions.slice(0, 12).map((s) => (
							<View key={s.sessionId} style={{ padding: 10, borderRadius: 8, backgroundColor: theme.colors.surface1, gap: 3 }}>
								<Text style={{ color: theme.colors.foreground, fontSize: 12 }} numberOfLines={1}>
									{s.agentTitle} — {s.project}
								</Text>
								<Text style={{ color: theme.colors.foregroundMuted, fontSize: 10, fontFamily: MONO }} numberOfLines={1}>
									{usd(s.cost.total)} · {compact(tok(s.tokens))} tok · {s.messages} calls · {s.models.join(", ")} · {s.lastAt.slice(5, 16).replace("T", " ")}
								</Text>
							</View>
						))}
					</View>
				</>
			) : null}
		</ScrollView>
	);
}
