import { useRpc } from "@getpaseo/plugin/client";
import { Icon, ScrollView, TextInput, copyText } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { devServers, killServer, type DevServer } from "../shared/contracts";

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

function TunnelLine({ port, hostLabel, theme }: { port: number; hostLabel: string; theme: any }) {
	const [copied, setCopied] = useState(false);
	const cmd = `ssh -N -L ${port}:127.0.0.1:${port} ${hostLabel}`;
	async function copy() {
		try {
			await copyText(cmd);
			setCopied(true);
			setTimeout(() => setCopied(false), 1500);
		} catch {}
	}
	return (
		<View style={{ gap: 4 }}>
			<View
				style={{
					flexDirection: "row",
					alignItems: "center",
					justifyContent: "space-between",
					gap: 8,
					paddingHorizontal: 8,
					paddingVertical: 5,
					borderRadius: 6,
					backgroundColor: theme.colors.surface1,
					borderWidth: 1,
					borderColor: theme.colors.border,
				}}
			>
				<Text
					selectable
					style={{ color: theme.colors.foreground, fontSize: 11, fontFamily: "monospace", flex: 1 }}
					numberOfLines={1}
				>
					$ {cmd}
				</Text>
				<Pressable
					accessibilityRole="button"
					onPress={() => void copy()}
					style={({ pressed }) => ({
						flexDirection: "row",
						alignItems: "center",
						gap: 4,
						paddingHorizontal: 8,
						paddingVertical: 3,
						borderRadius: 5,
						backgroundColor: theme.colors.surface0,
						borderWidth: 1,
						borderColor: theme.colors.border,
						opacity: pressed ? 0.7 : 1,
					})}
				>
					<Icon
						name={copied ? "Check" : "Copy"}
						size={11}
						color={copied ? theme.colors.statusSuccess : theme.colors.foregroundMuted}
					/>
					<Text
						style={{
							color: copied ? theme.colors.statusSuccess : theme.colors.foreground,
							fontSize: 10,
							fontWeight: "500",
						}}
					>
						{copied ? "Copied" : "Copy"}
					</Text>
				</Pressable>
			</View>
			<Text style={{ color: theme.colors.foregroundMuted, fontSize: 10 }}>
				Then open http://localhost:{port}
			</Text>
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
	const history = useRef(new Map<number, boolean[]>());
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

	const sm = theme.fontSize?.sm ?? 12;
	const base = theme.fontSize?.base ?? 14;

	async function kill(s: DevServer) {
		setKilling(s.pid);
		setNotice(null);
		try {
			const res = await killRpc({ pid: s.pid, port: s.port });
			setNotice(res.killed ? `Killed ${s.process} on :${s.port}` : `Couldn't kill: ${res.detail} — try: kill -9 ${s.pid}`);
		} catch (e) {
			setNotice(`Couldn't kill: ${String(e).slice(0, 160)} — try: kill -9 ${s.pid}`);
		} finally {
			setKilling(null);
			setExpanded(null);
			void query.refetch();
		}
	}

	function headerCell(key: SortKey, label: string, flex: number) {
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
			>
				<Text
					style={{
						color: active ? theme.colors.foreground : theme.colors.foregroundMuted,
						fontSize: 11,
						fontWeight: "600",
						textTransform: "uppercase",
						letterSpacing: 0.5,
					}}
				>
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

	const colW = { port: 0.12, proc: 0.17, proj: 0.33, pid: 0.1, spark: 0.16, dot: 0.08 };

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
				<View style={{ flexDirection: "row", alignItems: "center", gap: 7, flex: 1 }}>
					<Icon name="Server" size={14} color={theme.colors.foregroundMuted} />
					<Text style={{ color: theme.colors.foreground, fontSize: base, fontWeight: "600" }}>
						Dev Servers
					</Text>
					{query.data?.platform ? (
						<Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
							· {query.data.platform}
						</Text>
					) : null}
				</View>

				<View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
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
							{servers.length} listening
						</Text>
					</View>

					<Pressable
						accessibilityRole="button"
						onPress={() => void query.refetch()}
						style={({ pressed }) => ({
							flexDirection: "row",
							alignItems: "center",
							gap: 5,
							paddingHorizontal: 10,
							paddingVertical: 5,
							borderRadius: 6,
							backgroundColor: theme.colors.surface1,
							borderWidth: 1,
							borderColor: theme.colors.border,
							opacity: pressed ? 0.7 : 1,
						})}
					>
						<Icon name="RefreshCw" size={11} color={theme.colors.foregroundMuted} />
						<Text style={{ color: theme.colors.foreground, fontSize: 11, fontWeight: "500" }}>
							{query.isFetching ? "Refreshing..." : "Refresh"}
						</Text>
					</Pressable>
				</View>
			</View>

			{/* Body */}
			<ScrollView
				style={{ flex: 1 }}
				contentContainerStyle={{ padding: layout.compact ? 12 : 16, gap: 10, paddingBottom: 24 }}
			>
				{query.error ? (
					<View
						style={{
							padding: 10,
							borderRadius: 10,
							backgroundColor: theme.colors.surface1,
							borderWidth: 1,
							borderColor: theme.colors.statusDanger,
						}}
					>
						<Text style={{ color: theme.colors.statusDanger, fontSize: sm }}>{String(query.error)}</Text>
					</View>
				) : null}

				{notice ? (
					<View
						style={{
							flexDirection: "row",
							alignItems: "center",
							justifyContent: "space-between",
							gap: 8,
							paddingHorizontal: 12,
							paddingVertical: 8,
							borderRadius: 10,
							backgroundColor: theme.colors.surface1,
							borderWidth: 1,
							borderColor: theme.colors.border,
						}}
					>
						<Text style={{ flex: 1, color: theme.colors.statusWarning, fontSize: 11 }}>{notice}</Text>
						<Pressable
							accessibilityRole="button"
							onPress={() => setNotice(null)}
							style={({ pressed }) => ({
								flexDirection: "row",
								alignItems: "center",
								gap: 5,
								paddingHorizontal: 10,
								paddingVertical: 5,
								borderRadius: 6,
								backgroundColor: theme.colors.surface0,
								borderWidth: 1,
								borderColor: theme.colors.border,
								opacity: pressed ? 0.7 : 1,
							})}
						>
							<Icon name="X" size={12} color={theme.colors.foregroundMuted} />
							<Text style={{ color: theme.colors.foreground, fontSize: 11, fontWeight: "500" }}>
								Dismiss
							</Text>
						</Pressable>
					</View>
				) : null}

				{/* Filter input */}
				<TextInput
					style={{
						paddingHorizontal: 10,
						paddingVertical: 8,
						borderRadius: 8,
						borderWidth: 1,
						borderColor: theme.colors.border,
						backgroundColor: theme.colors.surface1,
						color: theme.colors.foreground,
						fontSize: sm,
					}}
					placeholder="Filter by port, process, project..."
					placeholderTextColor={theme.colors.foregroundMuted}
					value={filter}
					onChangeText={setFilter}
					autoCapitalize="none"
				/>

				{/* Table Card */}
				<View
					style={{
						padding: 12,
						borderRadius: 10,
						backgroundColor: theme.colors.surface1,
						borderWidth: 1,
						borderColor: theme.colors.border,
						gap: 4,
					}}
				>
					<View
						style={{
							flexDirection: "row",
							alignItems: "center",
							paddingBottom: 8,
							borderBottomWidth: 1,
							borderBottomColor: theme.colors.border,
							gap: 8,
						}}
					>
						{headerCell("port", "port", colW.port)}
						{headerCell("process", "proc", colW.proc)}
						{headerCell("project", "project", colW.proj)}
						{headerCell("pid", "pid", colW.pid)}
						<View style={{ flex: colW.spark }}>
							<Text
								style={{
									color: theme.colors.foregroundMuted,
									fontSize: 11,
									fontWeight: "600",
									textTransform: "uppercase",
									letterSpacing: 0.5,
								}}
							>
								activity
							</Text>
						</View>
						<View style={{ flex: colW.dot }} />
					</View>

					{!query.isLoading && servers.length === 0 ? (
						<View style={{ paddingVertical: 24, alignItems: "center", gap: 6 }}>
							<Icon name="Server" size={20} color={theme.colors.foregroundMuted} />
							<Text style={{ color: theme.colors.foregroundMuted, fontSize: sm }}>
								{filter ? "No matching servers." : "Nothing listening right now."}
							</Text>
						</View>
					) : null}

					{servers.map((s, idx) => {
						const external = s.address === "0.0.0.0" || s.address === "*" || s.address.startsWith("[::]");
						const isOpen = expanded === s.pid;
						const statusColor = external ? theme.colors.statusWarning : theme.colors.statusSuccess;
						return (
							<View
								key={`${s.pid}:${s.port}`}
								style={{
									borderBottomWidth: idx < servers.length - 1 ? 1 : 0,
									borderBottomColor: theme.colors.border,
									paddingVertical: 4,
									gap: 8,
								}}
							>
								<Pressable
									accessibilityRole="button"
									onPress={() => setExpanded(isOpen ? null : s.pid)}
									style={({ pressed }) => ({
										flexDirection: "row",
										alignItems: "center",
										paddingVertical: 6,
										gap: 8,
										opacity: pressed ? 0.75 : 1,
									})}
								>
									<View style={{ flex: colW.port }}>
										<Text
											style={{
												color: theme.colors.foreground,
												fontSize: 13,
												fontFamily: "monospace",
												fontWeight: "600",
												fontVariant: ["tabular-nums"],
											}}
										>
											{s.port}
										</Text>
									</View>
									<View style={{ flex: colW.proc }}>
										<Text style={{ color: theme.colors.foregroundMuted, fontSize: sm, fontFamily: "monospace" }} numberOfLines={1}>
											{s.process}
										</Text>
									</View>
									<View style={{ flex: colW.proj }}>
										<Text style={{ color: theme.colors.foreground, fontSize: sm }} numberOfLines={1}>
											{s.project}
										</Text>
									</View>
									<View style={{ flex: colW.pid }}>
										<Text
											style={{
												color: theme.colors.foregroundMuted,
												fontSize: sm,
												fontFamily: "monospace",
												fontVariant: ["tabular-nums"],
											}}
										>
											{s.pid}
										</Text>
									</View>
									<View style={{ flex: colW.spark }}>
										<Sparkline samples={history.current.get(s.port) ?? []} theme={theme} />
									</View>
									<View style={{ flex: colW.dot, alignItems: "flex-end" }}>
										<View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: statusColor }} />
									</View>
								</Pressable>

								{isOpen ? (
									<View
										style={{
											padding: 10,
											borderRadius: 8,
											backgroundColor: theme.colors.surface0,
											borderWidth: 1,
											borderColor: theme.colors.border,
											gap: 8,
											marginBottom: 4,
										}}
									>
										<View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
											<View
												style={{
													flexDirection: "row",
													alignItems: "center",
													gap: 5,
													paddingHorizontal: 8,
													paddingVertical: 2,
													borderRadius: 999,
													backgroundColor: theme.colors.surface1,
													borderWidth: 1,
													borderColor: theme.colors.border,
												}}
											>
												<View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: statusColor }} />
												<Text style={{ color: statusColor, fontSize: 11, fontWeight: "600" }}>
													{external ? "Public" : "Local"} · {s.address}:{s.port}
												</Text>
											</View>

											<Pressable
												accessibilityRole="button"
												onPress={() => void kill(s)}
												disabled={killing === s.pid}
												style={({ pressed }) => ({
													flexDirection: "row",
													alignItems: "center",
													gap: 5,
													paddingHorizontal: 10,
													paddingVertical: 5,
													borderRadius: 6,
													backgroundColor: theme.colors.surface0,
													borderWidth: 1,
													borderColor: theme.colors.statusDanger,
													opacity: killing === s.pid ? 0.5 : pressed ? 0.7 : 1,
												})}
											>
												<Icon name="Square" size={11} color={theme.colors.statusDanger} />
												<Text style={{ color: theme.colors.statusDanger, fontSize: 11, fontWeight: "600" }}>
													{killing === s.pid ? "Killing..." : `Kill (${s.pid})`}
												</Text>
											</Pressable>
										</View>

										{s.cwd ? (
											<Text style={{ color: theme.colors.foregroundMuted, fontSize: 11, fontFamily: "monospace" }} numberOfLines={2}>
												cwd  {s.cwd}
											</Text>
										) : null}
										{s.command ? (
											<Text style={{ color: theme.colors.foregroundMuted, fontSize: 11, fontFamily: "monospace" }} numberOfLines={3}>
												cmd  {s.command}
											</Text>
										) : null}

										<TunnelLine port={s.port} hostLabel={hostLabel} theme={theme} />
									</View>
								) : null}
							</View>
						);
					})}
				</View>
			</ScrollView>
		</View>
	);
}
