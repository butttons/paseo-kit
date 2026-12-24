import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const groupSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  icon: z.string().optional(),
  color: z.string().optional(),
  image: z.string().optional(),
});

export type ProjectGroup = z.infer<typeof groupSchema>;

export const hostStyleSchema = z.object({
  icon: z.string().optional(),
  color: z.string().optional(),
});

export type HostStyle = z.infer<typeof hostStyleSchema>;

export const sidebarViewModeSchema = z.enum(["projects", "status"]);

export type SidebarViewMode = z.infer<typeof sidebarViewModeSchema>;

export const groupsSettingsSchema = z.object({
  groups: z.array(groupSchema).default([]),
  assignments: z.record(z.string(), z.string()).default({}),
  collapsed: z.record(z.string(), z.boolean()).default({}),
  hosts: z.record(z.string(), hostStyleSchema).default({}),
  projectOrder: z.array(z.string()).default([]),
  viewMode: sidebarViewModeSchema.default("projects"),
});

export type GroupsSettings = z.infer<typeof groupsSettingsSchema>;

export const groupsSettings = defineSettings({
  id: "groups",
  scope: "host",
  version: 1,
  schema: groupsSettingsSchema,
});

export const legacyDeviceGroupsSettings = defineSettings({
  id: "groups",
  scope: "device",
  version: 1,
  schema: groupsSettingsSchema,
});

export function hasGroupsData(values: GroupsSettings): boolean {
  return (
    values.groups.length > 0 ||
    Object.keys(values.assignments).length > 0 ||
    Object.keys(values.hosts).length > 0 ||
    values.projectOrder.length > 0
  );
}
