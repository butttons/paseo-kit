import { useRpc } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { devServers, killServer, type DevServer } from "../shared/contracts";

const MONO = "Menlo, monospace";
const HISTORY = 30; // poll samples kept per port for the sparkline

type SortKey = "port" | "process" | "project" | "pid";

function Sparkline({ samples, theme }: { samples: boolean[]; theme: any }) {
	return (
		<View style={{ flexDirection: "row", gap: 1, alignItems: "flex-end", height: 14 }}>
			{Array.from({ length: HISTORY }).map((_, i) => {
				const v = samples[samples.length - HISTORY + i];
				return (
					<View
						key={i}
						style={{
							width: 2,
							flexGrow: 1,
							height: v ? 12 : 3,
							alignSelf: "flex-end",
							backgroundColor: v ? theme.colors.statusSuccess : theme.colors.surface2,
							borderRadius: 1,
						}}
					/>
				);
			})}
		</View>
	);
}

function TunnelLine({ port, hostLabel, theme, platform }: { port: number; hostLabel: string; theme: any; platform: string }) {
	const [copied, setCopied] = useState(false);
	const cmd = `ssh -N -L ${port}:127.0.0.1:${port} ${hostLabel}`;
	function copy() {
		try {
			(navigator as any).clipboard?.writeText(cmd);
			setCopied(true);
			setTimeout(() => setCopied(false), 1500);
		} catch {}
	}
	return (
		<View style={{ gap: 2 }}>
			<View style={{ flexDirection: "row" as const, alignItems: "center" as const, gap: 8 }}>
				<Text selectable style={{ color: theme.colors.foreground, fontSize: 10, fontFamily: MONO, flexShrink: 1 }} numberOfLines={1}>
					{cmd}
				</Text>
				{platform === "web" ? (
					<Pressable accessibilityRole="button" onPress={copy}>
						<Text style={{ color: theme.colors.accent, fontSize: 11 }}>{copied ? "copied ✓" : "copy"}</Text>
					</Pressable>
				) : null}
			</View>
			<Text style={{ color: theme.colors.foregroundMuted, fontSize: 9 }}>then open http://localhost:{port}</Text>
		</View>
	);
}

export function DevServersSurface({ theme, layout, host }: { theme: any; layout: any; host?: { id: string; label: string } }) {
	const list = useRpc(devServers);
	const killRpc = useRpc(killServer);
	const query = useQuery({ queryKey: ["devservers"], queryFn: () => list({}), refetchInterval: 10000 });
	const [killing, setKilling] = useState<number | null>(null);
	const [notice, setNotice] = useState<string | null>(null);
	const [sortKey, setSortKey] = useState<SortKey>("port");
	const [sortAsc, setSortAsc] = useState(true);
	const [filter, setFilter] = useState("");
	const [expanded, setExpanded] = useState<number | null>(null);

	// per-port up/down history across polls (client-side)
	const history = useRef(new Map<number, boolean[]>);
	if (query.data) {
		const nowPorts = new Set(query.data.servers.map((s) => s.port));
		for (const p of nowPorts) {
			const arr = history.current.get(p) ?? [];
			arr.push(true);
			if (arr.length > HISTORY) arr.shift();
			history.current.set(p, arr);
		}
		for (const [p, arr] of history.current) {
			if (!nowPorts.has(p)) {
				arr.push(false);
				if (arr.length > HISTORY) arr.shift();
				history.current.set(p, arr);
			}
		}
	}

	const styles = useMemo(
		() => ({
			screen: { flex: 1, padding: layout.compact ? 12 : 20, gap: 10, backgroundColor: theme.colors.surface0 },
			header: { flexDirection: "row" as const, justifyContent: "space-between" as const, alignItems: "center" as const },
			title: { color: theme.colors.foreground, fontSize: layout.compact ? 18 : 22 },
			sub: { color: theme.colors.foregroundMuted, fontSize: 11 },
			refresh: { color: theme.colors.accent, fontSize: 13 },
			error: { color: theme.colors.statusDanger, fontSize: 12 },
			notice: { color: theme.colors.statusWarning, fontSize: 11 },
			empty: { color: theme.colors.foregroundMuted, fontSize: 13 },
			search: {
				padding: 8,
				borderRadius: 8,
				borderWidth: 1,
				borderColor: theme.colors.border,
				backgroundColor: theme.colors.surface2,
				color: theme.colors.foreground,
				fontSize: 13,
			},
			headRow: { flexDirection: "row" as const, alignItems: "center" as const, paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: theme.colors.border, gap: 8 },
			headCell: { color: theme.colors.foregroundMuted, fontSize: 11, textTransform: "uppercase" as const, letterSpacing: 0.5 },
			row: { flexDirection: "row" as const, alignItems: "center" as const, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.colors.surface2, gap: 8 },
			port: { color: theme.colors.foreground, fontSize: 14, fontFamily: MONO, fontWeight: "600" as const },
			proc: { color: theme.colors.foregroundMuted, fontSize: 12, fontFamily: MONO },
			proj: { color: theme.colors.foreground, fontSize: 13 },
			pid: { color: theme.colors.foregroundMuted, fontSize: 12, fontFamily: MONO },
			dot: { width: 6, height: 6, borderRadius: 3 },
			detail: { padding: 10, borderRadius: 8, backgroundColor: theme.colors.surface1, gap: 3 },
			kv: { color: theme.colors.foregroundMuted, fontSize: 10, fontFamily: MONO },
			killBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 7, backgroundColor: theme.colors.statusDanger, alignSelf: "flex-start" as const },
			killText: { color: theme.colors.accentForeground, fontSize: 11, fontWeight: "600" as const },
			pub: { color: theme.colors.statusWarning },
			loc: { color: theme.colors.statusSuccess },
		}),
		[theme, layout.compact],
	);

	async function kill(s: DevServer) {
		setKilling(s.pid);
		setNotice(null);
		try {
			const res = await killRpc({ pid: s.pid, port: s.port });
			setNotice(res.killed ? `Killed ${s.process} on :${s.port}` : `Couldn't kill: ${res.detail} — by hand:  kill -9 ${s.pid}`);
		} catch (e) {
			setNotice(`Couldn't kill: ${String(e).slice(0, 160)} — by hand:  kill -9 ${s.pid}`);
		} finally {
			setKilling(null);
			setExpanded(null);
			void query.refetch();
		}
	}

	function header(key: SortKey, label: string, flex: number, extra?: any) {
		const active = sortKey === key;
		return (
			<Pressable
				accessibilityRole="button"
				onPress={() => {
					if (active) setSortAsc(!sortAsc);
					else {
						setSortKey(key);
						setSortAsc(true);
					}
				}}
				style={{ flexDirection: "row", alignItems: "center", flex }}
				{...extra}
			>
				<Text style={[styles.headCell, active && { color: theme.colors.accent }]}>
					{label}
					{active ? (sortAsc ? " ↑" : " ↓") : ""}
				</Text>
			</Pressable>
		);
	}

	const hostLabel = host?.label && /\.[a-z]/i.test(host.label) ? host.label : "<vm-hostname>";
	const servers = (query.data?.servers ?? []).filter((s) => {
		if (!filter) return true;
		const q = filter.toLowerCase();
		return `${s.port} ${s.process} ${s.project} ${s.cwd}`.toLowerCase().includes(q);
	});
	servers.sort((a, b) => {
		const dir = sortAsc ? 1 : -1;
		const va = a[sortKey];
		const vb = b[sortKey];
		return typeof va === "number" && typeof vb === "number" ? (va - vb) * dir : String(va).localeCompare(String(vb)) * dir;
	});

	const colW = { port: 0.11, proc: 0.17, proj: 0.34, pid: 0.1, spark: 0.16, dot: 0.06 };

	return (
		<ScrollView style={styles.screen} contentContainerStyle={{ gap: 10, paddingBottom: 24 }}>
			<View style={styles.header}>
				<View>
					<Text style={styles.title}>Dev servers ({servers.length})</Text>
					<Text style={styles.sub}>{query.data?.platform ?? ""} · auto-refresh 10s · tap a row for details</Text>
				</View>
				<Pressable accessibilityRole="button" onPress={() => void query.refetch()}>
					<Text style={styles.refresh}>{query.isFetching ? "…" : "Refresh"}</Text>
				</Pressable>
			</View>

			{query.error ? <Text style={styles.error}>{String(query.error)}</Text> : null}
			{notice ? <Text style={styles.notice}>{notice}</Text> : null}

			<TextInput style={styles.search} placeholder="Filter by port, process, project…" placeholderTextColor={theme.colors.foregroundMuted} value={filter} onChangeText={setFilter} autoCapitalize="none" />

			<View>
				<View style={styles.headRow}>
					{header("port", "port", colW.port)}
					{header("process", "proc", colW.proc)}
					{header("project", "project", colW.proj)}
					{header("pid", "pid", colW.pid)}
					<View style={{ flex: colW.spark }}>
						<Text style={styles.headCell}>activity</Text>
					</View>
					<View style={{ flex: colW.dot }} />
				</View>

				{!query.isLoading && servers.length === 0 ? <Text style={[styles.empty, { paddingTop: 12 }]}>{filter ? "No matches." : "Nothing listening."}</Text> : null}

				{servers.map((s) => {
					const external = s.address === "0.0.0.0" || s.address === "*" || s.address.startsWith("[::]");
					const isOpen = expanded === s.pid;
					return (
						<View key={`${s.pid}:${s.port}`}>
							<Pressable accessibilityRole="button" onPress={() => setExpanded(isOpen ? null : s.pid)} style={styles.row}>
								<View style={{ flex: colW.port }}>
									<Text style={styles.port}>{s.port}</Text>
								</View>
								<View style={{ flex: colW.proc }}>
									<Text style={styles.proc} numberOfLines={1}>
										{s.process}
									</Text>
								</View>
								<View style={{ flex: colW.proj }}>
									<Text style={styles.proj} numberOfLines={1}>
										{s.project}
									</Text>
								</View>
								<View style={{ flex: colW.pid }}>
									<Text style={styles.pid}>{s.pid}</Text>
								</View>
								<View style={{ flex: colW.spark }}>
									<Sparkline samples={history.current.get(s.port) ?? []} theme={theme} />
								</View>
								<View style={{ flex: colW.dot, alignItems: "flex-end" as const }}>
									<View style={[styles.dot, { backgroundColor: external ? theme.colors.statusWarning : theme.colors.statusSuccess }]} />
								</View>
							</Pressable>
							{isOpen ? (
								<View style={styles.detail}>
									<Text style={styles.kv} numberOfLines={1}>
										{s.address}:{s.port} · {external ? "public" : "local"}
									</Text>
									{s.cwd ? (
										<Text style={styles.kv} numberOfLines={2}>
											cwd  {s.cwd}
										</Text>
									) : null}
									{s.command ? (
										<Text style={styles.kv} numberOfLines={3}>
											cmd  {s.command}
										</Text>
									) : null}
									<Pressable accessibilityRole="button" onPress={() => kill(s)} style={styles.killBtn} disabled={killing === s.pid}>
										<Text style={styles.killText}>{killing === s.pid ? "killing…" : `Kill ${s.process} (pid ${s.pid})`}</Text>
									</Pressable>
									<TunnelLine port={s.port} hostLabel={hostLabel} theme={theme} platform={layout.platform} />
								</View>
								) : null}
						</View>
					);
				})}
			</View>
		</ScrollView>
	);
}
