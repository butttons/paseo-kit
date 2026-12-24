import {
  type PluginSurfaceProps,
  useHosts,
  useSettings,
} from "@getpaseo/plugin/client";
import {
  Icon,
  SettingsCard,
  SettingsRow,
  SettingsSection,
} from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { Image, Pressable, Text, TextInput, View } from "react-native";
import {
  type HostStyle,
  type ProjectGroup,
  groupsSettings,
  hasGroupsData,
  legacyDeviceGroupsSettings,
} from "../shared/groups";

const HOST_PRESET_ICONS = [
  "Server",
  "Laptop",
  "Monitor",
  "Terminal",
  "Cloud",
  "Cpu",
  "Box",
  "Globe",
  "HardDrive",
  "Smartphone",
] as const;

const GROUP_PRESET_ICONS = [
  "Folder",
  "Briefcase",
  "Code",
  "Rocket",
  "Star",
  "Heart",
  "Zap",
  "Layers",
  "Box",
  "Wrench",
] as const;

const PRESET_COLORS = [
  "#3b82f6",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#a855f7",
  "#ec4899",
  "#06b6d4",
  "#f97316",
] as const;

function stripEmpty<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== "") {
      out[k] = v;
    }
  }
  return out as T;
}

function GroupEditorCard({
  group,
  theme,
  onPatch,
}: {
  group: ProjectGroup;
  theme: PluginSurfaceProps["theme"];
  onPatch: (patch: Partial<ProjectGroup>) => Promise<void>;
}) {
  const [iconDraft, setIconDraft] = useState(group.icon ?? "");
  const [imageDraft, setImageDraft] = useState(group.image ?? "");

  useEffect(() => {
    setIconDraft(group.icon ?? "");
  }, [group.icon]);

  useEffect(() => {
    setImageDraft(group.image ?? "");
  }, [group.image]);

  const accentColor = group.color || theme.colors.foregroundMuted;

  return (
    <View style={{ padding: 14, gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        {group.image ? (
          <Image
            source={{ uri: group.image }}
            style={{ width: 18, height: 18, borderRadius: 4 }}
            resizeMode="cover"
          />
        ) : group.icon ? (
          <Icon name={group.icon} size={16} color={accentColor} />
        ) : group.color ? (
          <View
            style={{
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: group.color,
            }}
          />
        ) : null}
        <Text
          style={{
            color: group.color || theme.colors.foreground,
            fontSize: 13,
            fontWeight: "600",
          }}
        >
          {group.name}
        </Text>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
          Icon
        </Text>
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            gap: 6,
            alignItems: "center",
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Clear icon for ${group.name}`}
            onPress={() => {
              setIconDraft("");
              setImageDraft("");
              void onPatch({ icon: undefined, image: undefined });
            }}
            style={({ pressed }) => ({
              paddingHorizontal: 10,
              height: 30,
              borderRadius: 6,
              alignItems: "center",
              justifyContent: "center",
              borderWidth: 1,
              borderColor:
                !group.icon && !group.image
                  ? theme.colors.accent
                  : theme.colors.border,
              backgroundColor: pressed ? theme.colors.surface2 : "transparent",
            })}
          >
            <Text style={{ fontSize: 12, color: theme.colors.foregroundMuted }}>
              None
            </Text>
          </Pressable>
          {GROUP_PRESET_ICONS.map((iconName) => {
            const selected = !group.image && group.icon === iconName;
            return (
              <Pressable
                key={iconName}
                accessibilityRole="button"
                accessibilityLabel={`Use ${iconName} icon for ${group.name}`}
                onPress={() => {
                  setIconDraft(iconName);
                  setImageDraft("");
                  void onPatch({ icon: iconName, image: undefined });
                }}
                style={({ pressed }) => ({
                  width: 30,
                  height: 30,
                  borderRadius: 6,
                  alignItems: "center",
                  justifyContent: "center",
                  borderWidth: 1,
                  borderColor: selected
                    ? theme.colors.accent
                    : theme.colors.border,
                  backgroundColor:
                    selected || pressed
                      ? theme.colors.surface2
                      : "transparent",
                })}
              >
                <Icon
                  name={iconName}
                  size={15}
                  color={selected ? accentColor : theme.colors.foregroundMuted}
                />
              </Pressable>
            );
          })}
        </View>
        <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
          <TextInput
            value={iconDraft}
            onChangeText={setIconDraft}
            onSubmitEditing={() => {
              void onPatch({
                icon: iconDraft.trim() || undefined,
                image: undefined,
              });
            }}
            placeholder="Custom Lucide icon name (e.g. Terminal)"
            placeholderTextColor={theme.colors.foregroundMuted}
            returnKeyType="done"
            style={{
              flex: 1,
              height: 30,
              paddingHorizontal: 10,
              borderRadius: 6,
              borderWidth: 1,
              borderColor: theme.colors.border,
              color: theme.colors.foreground,
              backgroundColor: theme.colors.surface1,
              fontSize: 12,
            }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Apply custom icon for ${group.name}`}
            onPress={() => {
              void onPatch({
                icon: iconDraft.trim() || undefined,
                image: undefined,
              });
            }}
            style={({ pressed }) => ({
              height: 30,
              paddingHorizontal: 12,
              borderRadius: 6,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: pressed
                ? theme.colors.surface2
                : theme.colors.surface1,
              borderWidth: 1,
              borderColor: theme.colors.border,
            })}
          >
            <Text style={{ fontSize: 12, color: theme.colors.foreground }}>
              Apply
            </Text>
          </Pressable>
        </View>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
          PNG / image URL
        </Text>
        <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
          <TextInput
            value={imageDraft}
            onChangeText={setImageDraft}
            onSubmitEditing={() => {
              void onPatch({ image: imageDraft.trim() || undefined });
            }}
            placeholder="https://... or data:image/png;base64,..."
            placeholderTextColor={theme.colors.foregroundMuted}
            returnKeyType="done"
            style={{
              flex: 1,
              height: 30,
              paddingHorizontal: 10,
              borderRadius: 6,
              borderWidth: 1,
              borderColor: theme.colors.border,
              color: theme.colors.foreground,
              backgroundColor: theme.colors.surface1,
              fontSize: 12,
            }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Apply image for ${group.name}`}
            onPress={() => {
              void onPatch({ image: imageDraft.trim() || undefined });
            }}
            style={({ pressed }) => ({
              height: 30,
              paddingHorizontal: 12,
              borderRadius: 6,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: pressed
                ? theme.colors.surface2
                : theme.colors.surface1,
              borderWidth: 1,
              borderColor: theme.colors.border,
            })}
          >
            <Text style={{ fontSize: 12, color: theme.colors.foreground }}>
              Apply
            </Text>
          </Pressable>
          {group.image ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Clear image for ${group.name}`}
              onPress={() => {
                setImageDraft("");
                void onPatch({ image: undefined });
              }}
              style={({ pressed }) => ({
                height: 30,
                paddingHorizontal: 10,
                borderRadius: 6,
                alignItems: "center",
                justifyContent: "center",
                borderWidth: 1,
                borderColor: theme.colors.border,
                backgroundColor: pressed
                  ? theme.colors.surface2
                  : "transparent",
              })}
            >
              <Text
                style={{ fontSize: 12, color: theme.colors.foregroundMuted }}
              >
                Clear
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
          Color
        </Text>
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            gap: 8,
            alignItems: "center",
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Use default color for ${group.name}`}
            onPress={() => {
              void onPatch({ color: undefined });
            }}
            style={({ pressed }) => ({
              paddingHorizontal: 10,
              height: 24,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: !group.color
                ? theme.colors.accent
                : theme.colors.border,
              backgroundColor: pressed ? theme.colors.surface2 : "transparent",
              alignItems: "center",
              justifyContent: "center",
            })}
          >
            <Text style={{ fontSize: 11, color: theme.colors.foregroundMuted }}>
              Default
            </Text>
          </Pressable>
          {PRESET_COLORS.map((hex) => {
            const selected = group.color === hex;
            return (
              <Pressable
                key={hex}
                accessibilityRole="button"
                accessibilityLabel={`Use color ${hex} for ${group.name}`}
                onPress={() => {
                  void onPatch({ color: hex });
                }}
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 12,
                  backgroundColor: hex,
                  borderWidth: selected ? 2 : 1,
                  borderColor: selected
                    ? theme.colors.foreground
                    : "transparent",
                }}
              />
            );
          })}
        </View>
      </View>
    </View>
  );
}

function HostEditorCard({
  host,
  style,
  theme,
  onPatch,
}: {
  host: { serverId: string; label: string };
  style: HostStyle;
  theme: PluginSurfaceProps["theme"];
  onPatch: (patch: Partial<HostStyle>) => Promise<void>;
}) {
  const [iconDraft, setIconDraft] = useState(style.icon ?? "");

  useEffect(() => {
    setIconDraft(style.icon ?? "");
  }, [style.icon]);

  const activeIcon = style.icon || "Server";
  const activeColor = style.color || theme.colors.foregroundMuted;

  return (
    <View style={{ padding: 14, gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Icon name={activeIcon} size={16} color={activeColor} />
        <Text
          style={{
            color: style.color || theme.colors.foreground,
            fontSize: 13,
            fontWeight: "600",
          }}
        >
          {host.label}
        </Text>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
          {host.serverId}
        </Text>
      </View>

      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: 6,
          alignItems: "center",
        }}
      >
        {HOST_PRESET_ICONS.map((iconName) => {
          const selected = activeIcon === iconName;
          return (
            <Pressable
              key={iconName}
              accessibilityRole="button"
              accessibilityLabel={`Use ${iconName} icon for ${host.label}`}
              onPress={() => {
                setIconDraft(iconName);
                void onPatch({ icon: iconName });
              }}
              style={({ pressed }) => ({
                width: 30,
                height: 30,
                borderRadius: 6,
                alignItems: "center",
                justifyContent: "center",
                borderWidth: 1,
                borderColor: selected
                  ? theme.colors.accent
                  : theme.colors.border,
                backgroundColor:
                  selected || pressed ? theme.colors.surface2 : "transparent",
              })}
            >
              <Icon
                name={iconName}
                size={15}
                color={selected ? activeColor : theme.colors.foregroundMuted}
              />
            </Pressable>
          );
        })}
      </View>

      <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
        <TextInput
          value={iconDraft}
          onChangeText={setIconDraft}
          onSubmitEditing={() => {
            void onPatch({ icon: iconDraft.trim() || undefined });
          }}
          placeholder="Custom Lucide icon name"
          placeholderTextColor={theme.colors.foregroundMuted}
          returnKeyType="done"
          style={{
            flex: 1,
            height: 30,
            paddingHorizontal: 10,
            borderRadius: 6,
            borderWidth: 1,
            borderColor: theme.colors.border,
            color: theme.colors.foreground,
            backgroundColor: theme.colors.surface1,
            fontSize: 12,
          }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Apply custom icon for ${host.label}`}
          onPress={() => {
            void onPatch({ icon: iconDraft.trim() || undefined });
          }}
          style={({ pressed }) => ({
            height: 30,
            paddingHorizontal: 12,
            borderRadius: 6,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: pressed
              ? theme.colors.surface2
              : theme.colors.surface1,
            borderWidth: 1,
            borderColor: theme.colors.border,
          })}
        >
          <Text style={{ fontSize: 12, color: theme.colors.foreground }}>
            Apply
          </Text>
        </Pressable>
      </View>

      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: 8,
          alignItems: "center",
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Use default color for ${host.label}`}
          onPress={() => {
            void onPatch({ color: undefined });
          }}
          style={({ pressed }) => ({
            paddingHorizontal: 10,
            height: 24,
            borderRadius: 999,
            borderWidth: 1,
            borderColor: !style.color
              ? theme.colors.accent
              : theme.colors.border,
            backgroundColor: pressed ? theme.colors.surface2 : "transparent",
            alignItems: "center",
            justifyContent: "center",
          })}
        >
          <Text style={{ fontSize: 11, color: theme.colors.foregroundMuted }}>
            Default
          </Text>
        </Pressable>
        {PRESET_COLORS.map((hex) => {
          const selected = style.color === hex;
          return (
            <Pressable
              key={hex}
              accessibilityRole="button"
              accessibilityLabel={`Use color ${hex} for ${host.label}`}
              onPress={() => {
                void onPatch({ color: hex });
              }}
              style={{
                width: 24,
                height: 24,
                borderRadius: 12,
                backgroundColor: hex,
                borderWidth: selected ? 2 : 1,
                borderColor: selected
                  ? theme.colors.foreground
                  : "transparent",
              }}
            />
          );
        })}
      </View>
    </View>
  );
}

export function HostStylesSettings({ theme }: PluginSurfaceProps) {
  const hosts = useHosts();
  const settings = useSettings(groupsSettings);
  const legacySettings = useSettings(legacyDeviceGroupsSettings);
  const autoMigratedRef = useRef(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);

  const readySettings = settings.status === "ready" ? settings : null;
  const readyLegacy = legacySettings.status === "ready" ? legacySettings : null;
  const legacyHasData = readyLegacy ? hasGroupsData(readyLegacy.values) : false;
  const hostHasData = readySettings ? hasGroupsData(readySettings.values) : false;

  const importFromDevice = useCallback(async () => {
    if (!readySettings || !readyLegacy) return;
    setImportStatus(null);
    const saved = await readySettings.save(
      readyLegacy.values,
      readySettings.revision,
    );
    if (saved) {
      setImportStatus("Imported device groups into this host.");
    } else {
      setImportStatus("Could not import device groups.");
    }
  }, [readySettings, readyLegacy]);

  useEffect(() => {
    if (autoMigratedRef.current) return;
    if (!readySettings || !readyLegacy) return;
    if (hostHasData || !legacyHasData) return;
    autoMigratedRef.current = true;
    void importFromDevice();
  }, [readySettings, readyLegacy, hostHasData, legacyHasData, importFromDevice]);

  const updateHostStyle = useCallback(
    async (serverId: string, patch: Partial<HostStyle>) => {
      if (!readySettings) return;
      const current = readySettings.values.hosts[serverId] ?? {};
      const nextStyle = stripEmpty<HostStyle>({ ...current, ...patch });
      await readySettings.save(
        {
          ...readySettings.values,
          hosts: {
            ...readySettings.values.hosts,
            [serverId]: nextStyle,
          },
        },
        readySettings.revision,
      );
    },
    [readySettings],
  );

  const updateGroup = useCallback(
    async (groupId: string, patch: Partial<ProjectGroup>) => {
      if (!readySettings) return;
      await readySettings.save(
        {
          ...readySettings.values,
          groups: readySettings.values.groups.map((group) =>
            group.id === groupId
              ? stripEmpty<ProjectGroup>({ ...group, ...patch })
              : group,
          ),
        },
        readySettings.revision,
      );
    },
    [readySettings],
  );

  if (settings.status === "loading") {
    return (
      <SettingsSection title="Appearance">
        <SettingsCard>
          <SettingsRow label="Loading…" />
        </SettingsCard>
      </SettingsSection>
    );
  }

  if (settings.status === "invalid" || settings.status === "error") {
    return (
      <SettingsSection title="Appearance">
        <SettingsCard>
          <SettingsRow label="Could not load settings" />
        </SettingsCard>
      </SettingsSection>
    );
  }

  return (
    <View style={{ gap: 20 }}>
      {settings.saveError ? (
        <Text style={{ color: theme.colors.statusDanger, fontSize: 12 }}>
          {settings.saveError}
        </Text>
      ) : null}

      {legacyHasData && readyLegacy ? (
        <SettingsSection
          title="Import from this device"
          info="Groups are now stored per host so desktop and mobile clients share the same layout."
        >
          <SettingsCard>
            <View
              style={{
                padding: 14,
                gap: 10,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
              }}
            >
              <View style={{ flex: 1, minWidth: 180, gap: 2 }}>
                <Text
                  style={{
                    color: theme.colors.foreground,
                    fontSize: theme.fontSize?.base ?? 13,
                    fontWeight: "500",
                  }}
                >
                  Found legacy groups on this device
                </Text>
                <Text
                  style={{
                    color: theme.colors.foregroundMuted,
                    fontSize: 12,
                  }}
                >
                  {readyLegacy.values.groups.length} groups,{" "}
                  {Object.keys(readyLegacy.values.assignments).length}{" "}
                  assignments, {Object.keys(readyLegacy.values.hosts).length}{" "}
                  host styles
                </Text>
                {importStatus ? (
                  <Text
                    style={{
                      color: theme.colors.statusSuccess,
                      fontSize: 12,
                      marginTop: 2,
                    }}
                  >
                    {importStatus}
                  </Text>
                ) : null}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Import from this device"
                disabled={settings.saving}
                onPress={() => {
                  void importFromDevice();
                }}
                style={({ pressed }) => ({
                  height: 32,
                  paddingHorizontal: 14,
                  borderRadius: 6,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: settings.saving
                    ? theme.colors.surface2
                    : theme.colors.accent,
                  opacity: pressed ? 0.85 : 1,
                })}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "600",
                    color: "#fff",
                  }}
                >
                  {settings.saving ? "Importing…" : "Import from this device"}
                </Text>
              </Pressable>
            </View>
          </SettingsCard>
        </SettingsSection>
      ) : null}

      <SettingsSection
        title="Group icons, colors & PNGs"
        info="Set a Lucide icon, color, or PNG URL/data URI for each group in the Grouped sidebar."
      >
        <SettingsCard>
          {settings.values.groups.length === 0 ? (
            <SettingsRow label="No groups yet. Create one in the Grouped sidebar." />
          ) : (
            settings.values.groups.map((group) => (
              <GroupEditorCard
                key={group.id}
                group={group}
                theme={theme}
                onPatch={(patch) => updateGroup(group.id, patch)}
              />
            ))
          )}
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        title="Host icons & colors"
        info="Custom Lucide icon name and color shown next to each host in the Grouped sidebar."
      >
        <SettingsCard>
          {hosts.length === 0 ? (
            <SettingsRow label="No connected hosts" />
          ) : (
            hosts.map((host) => (
              <HostEditorCard
                key={host.serverId}
                host={host}
                style={settings.values.hosts[host.serverId] ?? {}}
                theme={theme}
                onPatch={(patch) => updateHostStyle(host.serverId, patch)}
              />
            ))
          )}
        </SettingsCard>
      </SettingsSection>
    </View>
  );
}
