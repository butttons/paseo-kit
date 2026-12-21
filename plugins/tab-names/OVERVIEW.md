# Tab Names

Automatically gives each new agent tab in a workspace a sequential name (`V1`, `V2`, `V3`, and so on) instead of using the first message as the tab title.

## How it works

The plugin registers two daemon lifecycle hooks:

- `workspace.create.before` sets the initial agent's title to `V1` when a new workspace is created with an untitled, non-background agent.
- `agent.create.before` counts the open top-level tabs in the target workspace (excluding archived, internal, background, and subagent entries), checks existing `V<n>` titles to avoid duplicates, and assigns the next title to the new agent before it starts.

Concurrent agent creations in the same workspace are serialized in memory with a short reservation window so two tabs started at the same time do not receive the same number.

Explicit titles passed on creation are left unchanged. Workspace names in the sidebar are not modified.

## Setup

Requires Paseo `>=0.21.6`. No settings, external tools, accounts, or tokens are needed. The plugin is daemon-only, so it works on desktop, web, iOS, and Android clients automatically.

## Capabilities and limits

- Reads the list of active top-level agents (`title`, `archivedAt`, `internal`) in the target workspace from the local Paseo daemon.
- Writes only `config.title` on newly created untitled agents.
- Does not send any data off the daemon host, store files on disk, or run shell commands.
- Does not rename existing tabs that were created before the plugin was installed.
- If querying the workspace's agent list fails, the error is logged and agent creation proceeds without a generated title.
