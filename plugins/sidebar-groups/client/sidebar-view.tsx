import type { WorkspaceIndicator } from "@getpaseo/plugin";
import {
  type PluginSidebarViewProps,
  type ProjectRef,
  type WorkspaceRef,
  useHosts,
  usePaseo,
  useProject,
  useProjects,
  useSettings,
  useWorkspace,
  useWorkspaces,
} from "@getpaseo/plugin/client";
import { Icon, ProjectIcon } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View, Image } from "react-native";
import {
  type HostStyle,
  type ProjectGroup,
  type SidebarViewMode,
  groupsSettings,
  hasGroupsData,
  legacyDeviceGroupsSettings,
} from "../shared/groups";

type StatusSectionMeta = {
  key: WorkspaceIndicator;
  label: string;
  colorKey: "statusWarning" | "statusDanger" | "accent" | "foregroundMuted";
};

const STATUS_SECTIONS: readonly StatusSectionMeta[] = [
  { key: "needs_input", label: "Needs input", colorKey: "statusWarning" },
  { key: "failed", label: "Failed", colorKey: "statusDanger" },
  { key: "running", label: "Running", colorKey: "accent" },
  { key: "waiting", label: "Waiting", colorKey: "statusWarning" },
  { key: "attention", label: "Attention", colorKey: "statusWarning" },
  { key: "done", label: "Done", colorKey: "foregroundMuted" },
];

function makeGroupId(): string {
  return `grp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function IconButton({
  accessibilityLabel,
  onPress,
  label,
  iconName,
  color,
  hoverColor,
  hoverBg,
  active,
  fontSize = 14,
  iconSize = 12,
  minWidth = 22,
  lineHeight = 16,
}: {
  accessibilityLabel: string;
  onPress: () => void;
  label?: string;
  iconName?: string;
  color: string;
  hoverColor?: string;
  hoverBg: string;
  active?: boolean;
  fontSize?: number;
  iconSize?: number;
  minWidth?: number;
  lineHeight?: number;
}) {
  const [hovered, setHovered] = useState(false);
  const effectiveColor = hovered && hoverColor ? hoverColor : color;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => ({
        minWidth,
        height: 22,
        paddingHorizontal: 4,
        borderRadius: 4,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: active || hovered || pressed ? hoverBg : "transparent",
      })}
    >
      {iconName ? (
        <Icon name={iconName} size={iconSize} color={effectiveColor} />
      ) : (
        <Text
          style={{
            color: effectiveColor,
            fontSize,
            lineHeight,
          }}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

function WorkspaceRow({
  reference,
  hostLabel,
  hostStyle,
  showHost,
  showProject = false,
  active,
  indent,
  navigation,
  theme,
}: {
  reference: WorkspaceRef;
  hostLabel: string | undefined;
  hostStyle: HostStyle | undefined;
  showHost: boolean;
  showProject?: boolean;
  active: boolean;
  indent: number;
  navigation: PluginSidebarViewProps["navigation"];
  theme: PluginSidebarViewProps["theme"];
}) {
  const paseo = usePaseo();
  const [hovered, setHovered] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [archiveWarnings, setArchiveWarnings] = useState<string[] | null>(null);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  const workspace = useWorkspace(reference, (item) => ({
    title: item.title,
    name: item.name,
    branch: item.branch,
    projectDisplayName: item.projectDisplayName,
    indicator: item.indicator,
    indicatorLabel: item.indicatorLabel,
    pinnedAt: item.pinnedAt,
  }));

  if (!workspace) return null;

  const label = workspace.title ?? workspace.name;
  const isPinned = workspace.pinnedAt !== null;
  const fontSize = theme.fontSize?.base ?? 13;
  const branch = workspace.branch;
  const metaProject = showProject ? workspace.projectDisplayName : undefined;
  const metaHost = showHost ? hostLabel : undefined;
  const hasMeta = Boolean(metaProject || metaHost || branch);

  const handleArchive = async (force = false) => {
    if (archiving) return;
    setArchiving(true);
    setArchiveError(null);
    try {
      const result = await paseo.workspaces
        .ref(reference)
        .archive(force ? { force: true } : undefined);
      if (result.archivedAt) {
        setArchiveWarnings(null);
        return;
      }
      if (result.warnings && result.warnings.length > 0) {
        setArchiveWarnings(result.warnings.map((w) => w.message));
        return;
      }
      if (result.error) {
        setArchiveError(result.error);
      }
    } catch (err) {
      setArchiveError(err instanceof Error ? err.message : "Could not archive workspace");
    } finally {
      setArchiving(false);
    }
  };

  return (
    <View>
      <View
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        style={{
          minHeight: hasMeta ? 40 : 30,
          paddingLeft: indent,
          paddingRight: 4,
          paddingVertical: hasMeta ? 5 : 0,
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
          backgroundColor: active
            ? theme.colors.surface2
            : hovered
              ? theme.colors.surface1
              : "transparent",
          borderRadius: 6,
          marginHorizontal: 4,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            workspace.indicatorLabel ? `${label}, ${workspace.indicatorLabel}` : label
          }
          onPress={() => navigation.openWorkspace(reference)}
          style={{
            flex: 1,
            minHeight: 24,
            flexDirection: "row",
            alignItems: "center",
          }}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text
              numberOfLines={1}
              style={{
                color: active
                  ? theme.colors.foreground
                  : theme.colors.foregroundMuted,
                fontSize,
                lineHeight: 18,
                fontWeight: active ? "500" : "400",
              }}
            >
              {label}
            </Text>
            {hasMeta ? (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 5,
                  marginTop: 1,
                }}
              >
                {metaProject ? (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 3,
                      flexShrink: 1,
                    }}
                  >
                    <Icon
                      name="Folder"
                      size={11}
                      color={theme.colors.foregroundMuted}
                    />
                    <Text
                      numberOfLines={1}
                      style={{
                        color: theme.colors.foregroundMuted,
                        fontSize: 11,
                        lineHeight: 14,
                        opacity: 0.9,
                        flexShrink: 1,
                      }}
                    >
                      {metaProject}
                    </Text>
                  </View>
                ) : null}
                {metaProject && (metaHost || branch) ? (
                  <Text
                    style={{
                      color: theme.colors.foregroundMuted,
                      fontSize: 11,
                      lineHeight: 14,
                      opacity: 0.5,
                    }}
                  >
                    ·
                  </Text>
                ) : null}
                {metaHost ? (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 3,
                      flexShrink: 1,
                    }}
                  >
                    <Icon
                      name={hostStyle?.icon || "Server"}
                      size={11}
                      color={hostStyle?.color || theme.colors.foregroundMuted}
                    />
                    <Text
                      numberOfLines={1}
                      style={{
                        color: hostStyle?.color || theme.colors.foregroundMuted,
                        fontSize: 11,
                        lineHeight: 14,
                        opacity: 0.9,
                        flexShrink: 1,
                      }}
                    >
                      {metaHost}
                    </Text>
                  </View>
                ) : null}
                {metaHost && branch ? (
                  <Text
                    style={{
                      color: theme.colors.foregroundMuted,
                      fontSize: 11,
                      lineHeight: 14,
                      opacity: 0.5,
                    }}
                  >
                    ·
                  </Text>
                ) : null}
                {branch ? (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 3,
                      flexShrink: 1,
                    }}
                  >
                    <Icon
                      name="GitBranch"
                      size={11}
                      color={theme.colors.foregroundMuted}
                    />
                    <Text
                      numberOfLines={1}
                      style={{
                        color: theme.colors.foregroundMuted,
                        fontSize: 11,
                        lineHeight: 14,
                        opacity: 0.85,
                        flexShrink: 1,
                      }}
                    >
                      {branch}
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        </Pressable>
        {hovered || isPinned ? (
          <View
            style={{
              position: "absolute",
              right: 4,
              top: 0,
              bottom: 0,
              flexDirection: "row",
              alignItems: "center",
              gap: 2,
              paddingLeft: 8,
              backgroundColor: active
                ? theme.colors.surface2
                : hovered
                  ? theme.colors.surface1
                  : "transparent",
            }}
          >
            <IconButton
              accessibilityLabel={isPinned ? `Unpin ${label}` : `Pin ${label}`}
              onPress={() => {
                void paseo.workspaces.ref(reference).setPinned(!isPinned);
              }}
              iconName={isPinned && hovered ? "PinOff" : "Pin"}
              iconSize={12}
              color={isPinned ? theme.colors.accent : theme.colors.foregroundMuted}
              hoverColor={theme.colors.foreground}
              hoverBg={theme.colors.surface2}
            />
            {hovered ? (
              <IconButton
                accessibilityLabel={`Archive workspace ${label}`}
                onPress={() => {
                  void handleArchive(false);
                }}
                iconName="Archive"
                iconSize={12}
                color={theme.colors.foregroundMuted}
                hoverColor={theme.colors.statusDanger}
                hoverBg={theme.colors.surface2}
              />
            ) : null}
          </View>
        ) : null}
      </View>

      {archiveWarnings ? (
        <View
          style={{
            marginLeft: indent + 10,
            marginRight: 8,
            marginVertical: 4,
            padding: 8,
            borderRadius: 6,
            borderWidth: 1,
            borderColor: theme.colors.statusWarning,
            backgroundColor: theme.colors.surface1,
            gap: 6,
          }}
        >
          {archiveWarnings.map((message, idx) => (
            <Text
              key={`${idx}-${message}`}
              style={{
                color: theme.colors.foreground,
                fontSize: 11,
                lineHeight: 14,
              }}
            >
              {message}
            </Text>
          ))}
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Force archive ${label}`}
              disabled={archiving}
              onPress={() => {
                void handleArchive(true);
              }}
              style={{
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: 4,
                backgroundColor: theme.colors.statusDanger,
              }}
            >
              <Text style={{ color: "#fff", fontSize: 11, fontWeight: "500" }}>
                Archive anyway
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel archive"
              onPress={() => setArchiveWarnings(null)}
              style={{
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: 4,
                backgroundColor: theme.colors.surface2,
              }}
            >
              <Text style={{ color: theme.colors.foreground, fontSize: 11 }}>
                Cancel
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {archiveError ? (
        <View
          style={{
            marginLeft: indent + 10,
            marginRight: 8,
            marginVertical: 2,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 6,
          }}
        >
          <Text
            numberOfLines={2}
            style={{
              flex: 1,
              color: theme.colors.statusDanger,
              fontSize: 11,
            }}
          >
            {archiveError}
          </Text>
          <IconButton
            accessibilityLabel="Dismiss archive error"
            onPress={() => setArchiveError(null)}
            label="×"
            color={theme.colors.foregroundMuted}
            hoverColor={theme.colors.foreground}
            hoverBg={theme.colors.surface2}
            fontSize={12}
            lineHeight={14}
          />
        </View>
      ) : null}
    </View>
  );
}

function AssignChip({
  label,
  accessibilityLabel,
  selected,
  theme,
  onPress,
}: {
  label: string;
  accessibilityLabel: string;
  selected: boolean;
  theme: PluginSidebarViewProps["theme"];
  onPress: () => void;
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => ({
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: selected
          ? theme.colors.accent
          : hovered
            ? theme.colors.foregroundMuted
            : theme.colors.border,
        backgroundColor: selected
          ? theme.colors.surface2
          : hovered || pressed
            ? theme.colors.surface1
            : "transparent",
      })}
    >
      <Text
        numberOfLines={1}
        style={{
          fontSize: 12,
          color: selected
            ? theme.colors.foreground
            : theme.colors.foregroundMuted,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function GroupHeaderRow({
  group,
  count,
  isCollapsed,
  theme,
  onToggleCollapse,
  onDelete,
}: {
  group: ProjectGroup;
  count: number;
  isCollapsed: boolean;
  theme: PluginSidebarViewProps["theme"];
  onToggleCollapse: () => void;
  onDelete: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const accentColor = group.color || theme.colors.foregroundMuted;

  return (
    <View
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      style={{
        minHeight: 30,
        paddingLeft: 8,
        paddingRight: 4,
        marginHorizontal: 4,
        borderRadius: 6,
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        backgroundColor: hovered ? theme.colors.surface1 : "transparent",
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${isCollapsed ? "Expand" : "Collapse"} group ${group.name}`}
        onPress={onToggleCollapse}
        style={{
          flex: 1,
          minHeight: 30,
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
        }}
      >
        <Text
          style={{
            width: 12,
            textAlign: "center",
            color: theme.colors.foregroundMuted,
            fontSize: 11,
          }}
        >
          {isCollapsed ? "▸" : "▾"}
        </Text>
        {group.image ? (
          <Image
            source={{ uri: group.image }}
            style={{ width: 16, height: 16, borderRadius: 4 }}
            resizeMode="cover"
          />
        ) : group.icon ? (
          <Icon name={group.icon} size={14} color={accentColor} />
        ) : null}
        <Text
          numberOfLines={1}
          style={{
            flexShrink: 1,
            color: group.color || theme.colors.foregroundMuted,
            fontSize: 12,
            fontWeight: "600",
            letterSpacing: 0.3,
          }}
        >
          {group.name}
        </Text>
        <Text
          style={{
            color: theme.colors.foregroundMuted,
            fontSize: 12,
            opacity: 0.7,
          }}
        >
          {count}
        </Text>
      </Pressable>
      <IconButton
        accessibilityLabel={`Delete group ${group.name}`}
        onPress={onDelete}
        label="×"
        color={theme.colors.foregroundMuted}
        hoverColor={theme.colors.statusDanger}
        hoverBg={theme.colors.surface2}
        fontSize={13}
        lineHeight={15}
      />
    </View>
  );
}

function StatusSectionHeaderRow({
  label,
  color,
  count,
  isCollapsed,
  theme,
  onToggleCollapse,
}: {
  label: string;
  color: string;
  count: number;
  isCollapsed: boolean;
  theme: PluginSidebarViewProps["theme"];
  onToggleCollapse: () => void;
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${isCollapsed ? "Expand" : "Collapse"} ${label}`}
      onPress={onToggleCollapse}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={{
        minHeight: 28,
        paddingLeft: 8,
        paddingRight: 8,
        marginHorizontal: 4,
        borderRadius: 6,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        backgroundColor: hovered ? theme.colors.surface1 : "transparent",
      }}
    >
      <Text
        style={{
          width: 12,
          textAlign: "center",
          color: theme.colors.foregroundMuted,
          fontSize: 11,
        }}
      >
        {isCollapsed ? "▸" : "▾"}
      </Text>
      <Text
        numberOfLines={1}
        style={{
          flexShrink: 1,
          color,
          fontSize: 12,
          fontWeight: "600",
          letterSpacing: 0.3,
        }}
      >
        {label}
      </Text>
      <Text
        style={{
          color: theme.colors.foregroundMuted,
          fontSize: 12,
          opacity: 0.7,
        }}
      >
        {count}
      </Text>
    </Pressable>
  );
}

function ViewModeToggle({
  viewMode,
  theme,
  onChange,
}: {
  viewMode: SidebarViewMode;
  theme: PluginSidebarViewProps["theme"];
  onChange: (mode: SidebarViewMode) => void;
}) {
  const options: readonly { mode: SidebarViewMode; label: string }[] = [
    { mode: "projects", label: "Projects" },
    { mode: "status", label: "Status" },
  ];

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        padding: 2,
        borderRadius: 6,
        backgroundColor: theme.colors.surface1,
        gap: 2,
      }}
    >
      {options.map((opt) => {
        const selected = viewMode === opt.mode;
        return (
          <Pressable
            key={opt.mode}
            accessibilityRole="button"
            accessibilityLabel={`View by ${opt.label}`}
            accessibilityState={{ selected }}
            onPress={() => {
              if (!selected) {
                onChange(opt.mode);
              }
            }}
            style={({ pressed }) => ({
              paddingHorizontal: 8,
              paddingVertical: 3,
              borderRadius: 4,
              backgroundColor: selected
                ? theme.colors.surface2
                : pressed
                  ? theme.colors.surface2
                  : "transparent",
            })}
          >
            <Text
              style={{
                fontSize: 12,
                lineHeight: 15,
                fontWeight: selected ? "600" : "500",
                color: selected
                  ? theme.colors.foreground
                  : theme.colors.foregroundMuted,
              }}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function ProjectSection({
  projectRef,
  displayName,
  hostCount,
  hostLabels,
  hostStyles,
  showHost,
  activeWorkspaceKey,
  workspaces,
  groups,
  assignedGroupId,
  collapsed,
  assigning,
  canMoveUp,
  canMoveDown,
  indent,
  navigation,
  theme,
  onToggleCollapse,
  onToggleAssign,
  onAssign,
  onMoveUp,
  onMoveDown,
}: {
  projectRef: ProjectRef;
  displayName: string;
  hostCount: number;
  hostLabels: ReadonlyMap<string, string>;
  hostStyles: Readonly<Record<string, HostStyle>>;
  showHost: boolean;
  activeWorkspaceKey: string | null;
  workspaces: readonly WorkspaceRef[];
  groups: ProjectGroup[];
  assignedGroupId: string | undefined;
  collapsed: boolean;
  assigning: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  indent: number;
  navigation: PluginSidebarViewProps["navigation"];
  theme: PluginSidebarViewProps["theme"];
  onToggleCollapse: () => void;
  onToggleAssign: () => void;
  onAssign: (groupId: string | null) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const project = useProject(projectRef, (item) => ({
    displayName: item.displayName,
  }));

  const name = displayName || project?.displayName;
  if (!name) return null;

  const fontSize = theme.fontSize?.base ?? 13;

  return (
    <View>
      <View
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        style={{
          minHeight: 30,
          paddingLeft: Math.max(4, indent - 4),
          paddingRight: 4,
          marginHorizontal: 4,
          borderRadius: 6,
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
          backgroundColor: hovered ? theme.colors.surface1 : "transparent",
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${collapsed ? "Expand" : "Collapse"} project ${name}`}
          onPress={onToggleCollapse}
          style={{
            flex: 1,
            minHeight: 30,
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
          }}
        >
          <Text
            style={{
              width: 12,
              textAlign: "center",
              color: theme.colors.foregroundMuted,
              fontSize: 11,
            }}
          >
            {collapsed ? "▸" : "▾"}
          </Text>
          <ProjectIcon
            project={projectRef}
            size={16}
            displayName={name}
          />
          <Text
            numberOfLines={1}
            style={{
              flex: 1,
              color: theme.colors.foreground,
              fontSize,
              lineHeight: 18,
              fontWeight: "500",
            }}
          >
            {name}
          </Text>
          {hostCount > 1 ? (
            <Text
              style={{
                color: theme.colors.foregroundMuted,
                fontSize: 10,
                opacity: 0.7,
              }}
            >
              {hostCount}
            </Text>
          ) : null}
        </Pressable>

        {hovered ? (
          <View
            style={{
              position: "absolute",
              right: 4,
              top: 0,
              bottom: 0,
              flexDirection: "row",
              alignItems: "center",
              gap: 2,
              paddingLeft: 8,
              backgroundColor: theme.colors.surface1,
            }}
          >
            {canMoveUp ? (
              <IconButton
                accessibilityLabel={`Move ${name} up`}
                onPress={onMoveUp}
                iconName="ChevronUp"
                iconSize={12}
                color={theme.colors.foregroundMuted}
                hoverColor={theme.colors.foreground}
                hoverBg={theme.colors.surface2}
              />
            ) : null}

            {canMoveDown ? (
              <IconButton
                accessibilityLabel={`Move ${name} down`}
                onPress={onMoveDown}
                iconName="ChevronDown"
                iconSize={12}
                color={theme.colors.foregroundMuted}
                hoverColor={theme.colors.foreground}
                hoverBg={theme.colors.surface2}
              />
            ) : null}

            {groups.length > 0 ? (
              <IconButton
                accessibilityLabel={`Assign ${name} to group`}
                onPress={onToggleAssign}
                label="⋯"
                color={assigning ? theme.colors.accent : theme.colors.foregroundMuted}
                hoverColor={theme.colors.foreground}
                hoverBg={theme.colors.surface2}
                active={assigning}
                fontSize={11}
                lineHeight={14}
              />
            ) : null}

            <IconButton
              accessibilityLabel={`New workspace in ${name}`}
              onPress={() => navigation.openProject(projectRef)}
              label="+"
              color={theme.colors.foregroundMuted}
              hoverColor={theme.colors.foreground}
              hoverBg={theme.colors.surface2}
              fontSize={14}
              lineHeight={16}
            />
          </View>
        ) : null}
      </View>

      {assigning ? (
        <View
          style={{
            paddingLeft: indent + 18,
            paddingRight: 12,
            paddingVertical: 6,
            flexDirection: "row",
            flexWrap: "wrap",
            gap: 6,
          }}
        >
          <AssignChip
            label="None"
            accessibilityLabel={`Remove ${name} from group`}
            selected={!assignedGroupId}
            theme={theme}
            onPress={() => onAssign(null)}
          />
          {groups.map((group) => (
            <AssignChip
              key={group.id}
              label={group.name}
              accessibilityLabel={`Assign ${name} to ${group.name}`}
              selected={assignedGroupId === group.id}
              theme={theme}
              onPress={() => onAssign(group.id)}
            />
          ))}
        </View>
      ) : null}

      {!collapsed
        ? workspaces.map((wsRef) => (
            <WorkspaceRow
              key={wsRef.key}
              reference={wsRef}
              hostLabel={hostLabels.get(wsRef.hostId)}
              hostStyle={hostStyles[wsRef.hostId]}
              showHost={showHost}
              active={activeWorkspaceKey === wsRef.key}
              indent={indent + 18}
              navigation={navigation}
              theme={theme}
            />
          ))
        : null}
    </View>
  );
}

export function GroupedSidebarView({
  active,
  navigation,
  theme,
}: PluginSidebarViewProps) {
  const settings = useSettings(groupsSettings);
  const legacySettings = useSettings(legacyDeviceGroupsSettings);
  const autoMigratedRef = useRef(false);
  const hosts = useHosts();
  const hostLabels = useMemo(() => {
    const map = new Map<string, string>();
    for (const host of hosts) {
      map.set(host.serverId, host.label);
    }
    return map;
  }, [hosts]);
  const showHost = hosts.length > 1;
  const projectBuckets = useProjects({
    orderBy: "displayName",
    groupBy: (project) => ({
      key: project.displayName.trim().toLowerCase(),
      title: project.displayName,
    }),
  });
  const pinnedWorkspaces = useWorkspaces({
    where: (workspace) => workspace.pinnedAt !== null,
    orderBy: ["pinnedAt", "desc"],
  });
  const workspaceGroups = useWorkspaces({
    where: (workspace) => workspace.pinnedAt === null,
    orderBy: "name",
    groupBy: (workspace) =>
      workspace.projectDisplayName
        ? workspace.projectDisplayName.trim().toLowerCase()
        : "__none__",
  });
  const statusWorkspaceGroups = useWorkspaces({
    where: (workspace) => workspace.pinnedAt === null && !workspace.background,
    orderBy: (a, b) => {
      const aTime = a.lastPromptAt ?? a.statusEnteredAt ?? a.createdAt ?? "";
      const bTime = b.lastPromptAt ?? b.statusEnteredAt ?? b.createdAt ?? "";
      if (aTime !== bTime) {
        return bTime.localeCompare(aTime);
      }
      return a.name.localeCompare(b.name);
    },
    groupBy: (workspace) => workspace.indicator,
  });

  const [addingGroup, setAddingGroup] = useState(false);
  const [groupDraft, setGroupDraft] = useState("");
  const [assigningProjectKey, setAssigningProjectKey] = useState<string | null>(null);

  const workspacesByProject = useMemo(() => {
    const map = new Map<string, readonly WorkspaceRef[]>();
    for (const bucket of workspaceGroups) {
      map.set(bucket.key, bucket.items);
    }
    return map;
  }, [workspaceGroups]);

  const workspacesByStatus = useMemo(() => {
    const map = new Map<string, readonly WorkspaceRef[]>();
    for (const bucket of statusWorkspaceGroups) {
      map.set(bucket.key, bucket.items);
    }
    return map;
  }, [statusWorkspaceGroups]);

  const activeWorkspaceKey = active.workspace?.key ?? null;

  const readySettings = settings.status === "ready" ? settings : null;
  const readyLegacy = legacySettings.status === "ready" ? legacySettings : null;

  useEffect(() => {
    if (autoMigratedRef.current) return;
    if (!readySettings || !readyLegacy) return;
    if (hasGroupsData(readySettings.values) || !hasGroupsData(readyLegacy.values)) return;
    autoMigratedRef.current = true;
    void readySettings.save(readyLegacy.values, readySettings.revision);
  }, [readySettings, readyLegacy]);

  const groups = readySettings?.values.groups ?? [];
  const assignments = readySettings?.values.assignments ?? {};
  const collapsed = readySettings?.values.collapsed ?? {};
  const hostStyles = readySettings?.values.hosts ?? {};
  const projectOrder = readySettings?.values.projectOrder ?? [];
  const viewMode: SidebarViewMode = readySettings?.values.viewMode ?? "projects";

  const validGroupIds = useMemo(() => new Set(groups.map((g) => g.id)), [groups]);

  type MergedProject = {
    key: string;
    displayName: string;
    primaryRef: ProjectRef;
    hostCount: number;
    refs: readonly ProjectRef[];
  };

  const { projectsByGroup, ungroupedProjects } = useMemo(() => {
    const orderIndex = new Map<string, number>();
    projectOrder.forEach((key, idx) => {
      orderIndex.set(key, idx);
    });
    const sortProjects = (list: MergedProject[]) =>
      list.sort((a, b) => {
        const ai = orderIndex.get(a.key);
        const bi = orderIndex.get(b.key);
        if (ai !== undefined && bi !== undefined) return ai - bi;
        if (ai !== undefined) return -1;
        if (bi !== undefined) return 1;
        return a.displayName.localeCompare(b.displayName);
      });

    const byGroup = new Map<string, MergedProject[]>();
    for (const group of groups) {
      byGroup.set(group.id, []);
    }
    const ungrouped: MergedProject[] = [];

    for (const bucket of projectBuckets) {
      const primaryRef = bucket.items[0];
      if (!primaryRef) continue;
      const merged: MergedProject = {
        key: bucket.key,
        displayName: bucket.title ?? bucket.key,
        primaryRef,
        hostCount: bucket.items.length,
        refs: bucket.items,
      };
      const assigned =
        assignments[bucket.key] ??
        bucket.items.map((r) => assignments[r.key]).find(Boolean);
      if (assigned && validGroupIds.has(assigned)) {
        byGroup.get(assigned)?.push(merged);
      } else {
        ungrouped.push(merged);
      }
    }

    for (const list of byGroup.values()) {
      sortProjects(list);
    }
    sortProjects(ungrouped);

    return { projectsByGroup: byGroup, ungroupedProjects: ungrouped };
  }, [projectBuckets, groups, assignments, validGroupIds, projectOrder]);

  const handleMoveProject = useCallback(
    async (list: MergedProject[], index: number, delta: -1 | 1) => {
      if (!readySettings) return;
      const targetIndex = index + delta;
      if (targetIndex < 0 || targetIndex >= list.length) return;

      const currentKey = list[index]?.key;
      const targetKey = list[targetIndex]?.key;
      if (!currentKey || !targetKey) return;

      const allKeys: string[] = [];
      for (const group of groups) {
        for (const p of projectsByGroup.get(group.id) ?? []) {
          allKeys.push(p.key);
        }
      }
      for (const p of ungroupedProjects) {
        allKeys.push(p.key);
      }

      const fromIdx = allKeys.indexOf(currentKey);
      const toIdx = allKeys.indexOf(targetKey);
      if (fromIdx === -1 || toIdx === -1) return;

      const nextOrder = [...allKeys];
      nextOrder[fromIdx] = targetKey;
      nextOrder[toIdx] = currentKey;

      await readySettings.save(
        {
          ...readySettings.values,
          projectOrder: nextOrder,
        },
        readySettings.revision,
      );
    },
    [readySettings, groups, projectsByGroup, ungroupedProjects],
  );

  const handleCreateGroup = useCallback(async () => {
    if (!readySettings) return;
    const name = groupDraft.trim();
    if (!name) return;

    const next = {
      ...readySettings.values,
      groups: [...readySettings.values.groups, { id: makeGroupId(), name }],
    };
    const saved = await readySettings.save(next, readySettings.revision);
    if (saved) {
      setGroupDraft("");
      setAddingGroup(false);
    }
  }, [readySettings, groupDraft]);

  const handleDeleteGroup = useCallback(
    async (groupId: string) => {
      if (!readySettings) return;
      const nextAssignments: Record<string, string> = {};
      for (const [projKey, gId] of Object.entries(readySettings.values.assignments)) {
        if (gId !== groupId) {
          nextAssignments[projKey] = gId;
        }
      }
      const nextCollapsed = { ...readySettings.values.collapsed };
      delete nextCollapsed[groupId];

      await readySettings.save(
        {
          ...readySettings.values,
          groups: readySettings.values.groups.filter((g) => g.id !== groupId),
          assignments: nextAssignments,
          collapsed: nextCollapsed,
        },
        readySettings.revision,
      );
    },
    [readySettings],
  );

  const handleAssignProject = useCallback(
    async (projectKey: string, groupId: string | null) => {
      if (!readySettings) return;
      const nextAssignments = { ...readySettings.values.assignments };
      if (groupId === null) {
        delete nextAssignments[projectKey];
      } else {
        nextAssignments[projectKey] = groupId;
      }

      const saved = await readySettings.save(
        {
          ...readySettings.values,
          assignments: nextAssignments,
        },
        readySettings.revision,
      );
      if (saved) {
        setAssigningProjectKey(null);
      }
    },
    [readySettings],
  );

  const handleToggleCollapse = useCallback(
    async (key: string) => {
      if (!readySettings) return;
      const isCollapsed = Boolean(readySettings.values.collapsed[key]);
      await readySettings.save(
        {
          ...readySettings.values,
          collapsed: {
            ...readySettings.values.collapsed,
            [key]: !isCollapsed,
          },
        },
        readySettings.revision,
      );
    },
    [readySettings],
  );

  const handleSetViewMode = useCallback(
    async (nextMode: SidebarViewMode) => {
      if (!readySettings) return;
      if (nextMode === "status") {
        setAddingGroup(false);
        setGroupDraft("");
      }
      await readySettings.save(
        {
          ...readySettings.values,
          viewMode: nextMode,
        },
        readySettings.revision,
      );
    },
    [readySettings],
  );

  const orphanWorkspaces = workspacesByProject.get("__none__") ?? [];
  const nonEmptyStatusSections = useMemo(
    () =>
      STATUS_SECTIONS.map((section) => ({
        ...section,
        workspaces: workspacesByStatus.get(section.key) ?? [],
      })).filter((section) => section.workspaces.length > 0),
    [workspacesByStatus],
  );

  if (settings.status === "loading") {
    return (
      <View style={{ flex: 1, paddingHorizontal: 12, paddingVertical: 12 }}>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>
          Loading groups...
        </Text>
      </View>
    );
  }

  if (settings.status === "invalid" || settings.status === "error") {
    return (
      <View style={{ flex: 1, paddingHorizontal: 12, paddingVertical: 12, gap: 8 }}>
        <Text style={{ color: theme.colors.statusDanger, fontSize: 12 }}>
          Could not load sidebar groups.
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retry loading sidebar groups"
          onPress={() => {
            void settings.reload();
          }}
        >
          <Text style={{ color: theme.colors.accent, fontSize: 12 }}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingBottom: 16 }}
      keyboardShouldPersistTaps="handled"
    >
      {pinnedWorkspaces.length > 0 ? (
        <View style={{ marginBottom: 6 }}>
          <Text
            style={{
              paddingHorizontal: 12,
              paddingTop: 6,
              paddingBottom: 2,
              color: theme.colors.foregroundMuted,
              fontSize: 12,
              fontWeight: "600",
              letterSpacing: 0.4,
            }}
          >
            PINNED
          </Text>
          {pinnedWorkspaces.map((wsRef) => (
            <WorkspaceRow
              key={wsRef.key}
              reference={wsRef}
              hostLabel={hostLabels.get(wsRef.hostId)}
              hostStyle={hostStyles[wsRef.hostId]}
              showHost={showHost}
              active={activeWorkspaceKey === wsRef.key}
              indent={12}
              navigation={navigation}
              theme={theme}
            />
          ))}
        </View>
      ) : null}

      <View
        style={{
          paddingHorizontal: 12,
          paddingTop: 6,
          paddingBottom: 6,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <ViewModeToggle
          viewMode={viewMode}
          theme={theme}
          onChange={(mode) => {
            void handleSetViewMode(mode);
          }}
        />
        {viewMode === "projects" ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={addingGroup ? "Cancel new group" : "New group"}
            onPress={() => {
              setAddingGroup((open) => !open);
              setGroupDraft("");
            }}
            style={({ pressed }) => ({
              paddingHorizontal: 6,
              paddingVertical: 2,
              borderRadius: 4,
              backgroundColor: pressed ? theme.colors.surface2 : "transparent",
            })}
          >
            <Text
              style={{
                color: addingGroup ? theme.colors.foregroundMuted : theme.colors.accent,
                fontSize: 12,
                fontWeight: "500",
              }}
            >
              {addingGroup ? "Cancel" : "+ Group"}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {viewMode === "status" ? (
        <>
          {settings.saveError ? (
            <Text
              style={{
                paddingHorizontal: 12,
                paddingBottom: 6,
                color: theme.colors.statusDanger,
                fontSize: 11,
              }}
            >
              {settings.saveError}
            </Text>
          ) : null}

          {nonEmptyStatusSections.length > 0 ? (
            nonEmptyStatusSections.map((section) => {
              const collapseKey = `status:${section.key}`;
              const isSectionCollapsed = Boolean(collapsed[collapseKey]);
              return (
                <View key={section.key} style={{ marginTop: 4 }}>
                  <StatusSectionHeaderRow
                    label={section.label}
                    color={theme.colors[section.colorKey]}
                    count={section.workspaces.length}
                    isCollapsed={isSectionCollapsed}
                    theme={theme}
                    onToggleCollapse={() => {
                      void handleToggleCollapse(collapseKey);
                    }}
                  />
                  {!isSectionCollapsed
                    ? section.workspaces.map((wsRef) => (
                        <WorkspaceRow
                          key={wsRef.key}
                          reference={wsRef}
                          hostLabel={hostLabels.get(wsRef.hostId)}
                          hostStyle={hostStyles[wsRef.hostId]}
                          showHost={showHost}
                          showProject
                          active={activeWorkspaceKey === wsRef.key}
                          indent={12}
                          navigation={navigation}
                          theme={theme}
                        />
                      ))
                    : null}
                </View>
              );
            })
          ) : (
            <View style={{ paddingHorizontal: 12, paddingVertical: 16 }}>
              <Text
                style={{
                  color: theme.colors.foregroundMuted,
                  fontSize: 12,
                }}
              >
                No unpinned workspaces
              </Text>
            </View>
          )}
        </>
      ) : (
        <>
          {addingGroup ? (
            <View
              style={{
                paddingHorizontal: 12,
                paddingBottom: 8,
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
              }}
            >
              <TextInput
                value={groupDraft}
                onChangeText={setGroupDraft}
                onSubmitEditing={() => {
                  void handleCreateGroup();
                }}
                placeholder="Group name"
                placeholderTextColor={theme.colors.foregroundMuted}
                autoFocus
                returnKeyType="done"
                style={{
                  flex: 1,
                  minHeight: 28,
                  paddingHorizontal: 8,
                  paddingVertical: 4,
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
                accessibilityLabel="Create group"
                disabled={!groupDraft.trim() || settings.saving}
                onPress={() => {
                  void handleCreateGroup();
                }}
                style={({ pressed }) => ({
                  minHeight: 28,
                  paddingHorizontal: 10,
                  borderRadius: 6,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor:
                    !groupDraft.trim() || settings.saving
                      ? theme.colors.surface1
                      : theme.colors.surface2,
                  opacity: pressed ? 0.8 : 1,
                })}
              >
                <Text
                  style={{
                    color:
                      !groupDraft.trim() || settings.saving
                        ? theme.colors.foregroundMuted
                        : theme.colors.foreground,
                    fontSize: 12,
                    fontWeight: "500",
                  }}
                >
                  Add
                </Text>
              </Pressable>
            </View>
          ) : null}

          {settings.saveError ? (
            <Text
              style={{
                paddingHorizontal: 12,
                paddingBottom: 6,
                color: theme.colors.statusDanger,
                fontSize: 11,
              }}
            >
              {settings.saveError}
            </Text>
          ) : null}

          {groups.map((group) => {
            const groupProjects = projectsByGroup.get(group.id) ?? [];
            const isGroupCollapsed = Boolean(collapsed[group.id]);

            return (
              <View key={group.id} style={{ marginTop: 4 }}>
                <GroupHeaderRow
                  group={group}
                  count={groupProjects.length}
                  isCollapsed={isGroupCollapsed}
                  theme={theme}
                  onToggleCollapse={() => {
                    void handleToggleCollapse(group.id);
                  }}
                  onDelete={() => {
                    void handleDeleteGroup(group.id);
                  }}
                />

                {!isGroupCollapsed
                  ? groupProjects.length > 0
                    ? groupProjects.map((merged, idx) => (
                        <ProjectSection
                          key={merged.key}
                          projectRef={merged.primaryRef}
                          displayName={merged.displayName}
                          hostCount={merged.hostCount}
                          hostLabels={hostLabels}
                          hostStyles={hostStyles}
                          showHost={showHost}
                          activeWorkspaceKey={activeWorkspaceKey}
                          workspaces={workspacesByProject.get(merged.key) ?? []}
                          groups={groups}
                          assignedGroupId={group.id}
                          collapsed={Boolean(collapsed[merged.key])}
                          assigning={assigningProjectKey === merged.key}
                          canMoveUp={idx > 0}
                          canMoveDown={idx < groupProjects.length - 1}
                          indent={22}
                          navigation={navigation}
                          theme={theme}
                          onToggleCollapse={() => {
                            void handleToggleCollapse(merged.key);
                          }}
                          onToggleAssign={() =>
                            setAssigningProjectKey((prev) =>
                              prev === merged.key ? null : merged.key,
                            )
                          }
                          onAssign={(groupId) => {
                            void handleAssignProject(merged.key, groupId);
                          }}
                          onMoveUp={() => {
                            void handleMoveProject(groupProjects, idx, -1);
                          }}
                          onMoveDown={() => {
                            void handleMoveProject(groupProjects, idx, 1);
                          }}
                        />
                      ))
                    : (
                        <Text
                          style={{
                            paddingLeft: 36,
                            paddingVertical: 4,
                            color: theme.colors.foregroundMuted,
                            fontSize: 11,
                          }}
                        >
                          No projects assigned
                        </Text>
                      )
                  : null}
              </View>
            );
          })}

          {ungroupedProjects.length > 0 ? (
            <View style={{ marginTop: groups.length > 0 ? 10 : 0 }}>
              {groups.length > 0 ? (
                <View
                  style={{
                    paddingHorizontal: 12,
                    paddingBottom: 2,
                    borderTopWidth: 1,
                    borderTopColor: theme.colors.border,
                    paddingTop: 8,
                  }}
                >
                  <Text
                    style={{
                      color: theme.colors.foregroundMuted,
                      fontSize: 12,
                      fontWeight: "600",
                      letterSpacing: 0.3,
                    }}
                  >
                    UNGROUPED
                  </Text>
                </View>
              ) : null}

              {ungroupedProjects.map((merged, idx) => (
                <ProjectSection
                  key={merged.key}
                  projectRef={merged.primaryRef}
                  displayName={merged.displayName}
                  hostCount={merged.hostCount}
                  hostLabels={hostLabels}
                  hostStyles={hostStyles}
                  showHost={showHost}
                  activeWorkspaceKey={activeWorkspaceKey}
                  workspaces={workspacesByProject.get(merged.key) ?? []}
                  groups={groups}
                  assignedGroupId={undefined}
                  collapsed={Boolean(collapsed[merged.key])}
                  assigning={assigningProjectKey === merged.key}
                  canMoveUp={idx > 0}
                  canMoveDown={idx < ungroupedProjects.length - 1}
                  indent={12}
                  navigation={navigation}
                  theme={theme}
                  onToggleCollapse={() => {
                    void handleToggleCollapse(merged.key);
                  }}
                  onToggleAssign={() =>
                    setAssigningProjectKey((prev) =>
                      prev === merged.key ? null : merged.key,
                    )
                  }
                  onAssign={(groupId) => {
                    void handleAssignProject(merged.key, groupId);
                  }}
                  onMoveUp={() => {
                    void handleMoveProject(ungroupedProjects, idx, -1);
                  }}
                  onMoveDown={() => {
                    void handleMoveProject(ungroupedProjects, idx, 1);
                  }}
                />
              ))}
            </View>
          ) : null}

          {orphanWorkspaces.length > 0 ? (
            <View style={{ marginTop: 10 }}>
              <Text
                style={{
                  paddingHorizontal: 12,
                  paddingBottom: 2,
                  color: theme.colors.foregroundMuted,
                  fontSize: 12,
                  fontWeight: "600",
                  letterSpacing: 0.3,
                }}
              >
                OTHER
              </Text>
              {orphanWorkspaces.map((wsRef) => (
                <WorkspaceRow
                  key={wsRef.key}
                  reference={wsRef}
                  hostLabel={hostLabels.get(wsRef.hostId)}
                  hostStyle={hostStyles[wsRef.hostId]}
                  showHost={showHost}
                  active={activeWorkspaceKey === wsRef.key}
                  indent={12}
                  navigation={navigation}
                  theme={theme}
                />
              ))}
            </View>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}
