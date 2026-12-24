# Sidebar Groups

Adds one level of project grouping to the Paseo sidebar.

## How it works

Registers a sidebar view named **Grouped** that displays your projects and workspaces organized under user-created groups. Any project not assigned to a group remains visible below the groups.

Select **Grouped** under Settings -> Sidebar -> Sidebar view, or run **Toggle grouped sidebar** from the Command Center.

## Setup

Requires Paseo 0.22.4 or newer. Runs entirely in the client with no daemon subprocess or external tools.

## Capabilities and data

- Create and remove flat groups.
- Assign or unassign projects to a group inline.
- Collapse or expand groups and projects.
- Groups, project assignments, and collapse state are stored locally on the device using Paseo device settings. No data leaves the device.
