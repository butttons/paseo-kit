# paseo-kit

Custom [Paseo](https://paseo.sh) plugins.

## Install

Clone the repo and add any plugin you want to your local Paseo daemon:

```bash
git clone <repo-url>
cd paseo-kit
cd plugins/<plugin> && npm install
paseo plugin add "$(pwd)"
```

Or install directly from Git using Paseo's subpath syntax:

```bash
paseo plugin add git:<repo-url>:plugins/<plugin>
```

After editing a local plugin, reload it in Paseo:

```bash
paseo plugin reload <plugin-id>
```

## Plugins

### Async & Watching

| Plugin       | Path                | Description                                                                                                                                      |
| ------------ | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| **gh-watch** | `plugins/gh-watch`  | Watch GitHub PR checks via `gh event listen` (with polling fallback) or Actions workflow runs. Shows a live composer pill and wakes the agent on completion. |
| **bg-watch** | `plugins/bg-watch`  | Run long-running shell commands (builds, deploys, test suites) in the background via `bg_run`. Shows live elapsed time + log tail in a composer pill and wakes the agent on exit. |

### Workspace & UI

| Plugin              | Path                      | Description                                               |
| ------------------- | ------------------------- | --------------------------------------------------------- |
| **usage**           | `plugins/usage`           | Usage tracking and reporting plugin.                      |
| **devservers**      | `plugins/devservers`      | Manage and monitor workspace dev servers.                 |
| **agenttree**       | `plugins/agenttree`       | Visualize agent and subagent trees.                       |
| **quota-guard**     | `plugins/quota-guard`     | Guardrails and alerts for model/provider quota usage.     |
| **paseo-agy-steps** | `plugins/paseo-agy-steps` | Display structured step progress for Antigravity agents.                                                |
| **tab-names**       | `plugins/tab-names`       | Automatically name new agent tabs sequentially (`V1`, `V2`, `V3`, ...) per workspace.                   |
| **sidebar-groups**  | `plugins/sidebar-groups`  | Sidebar view with one level of grouping: create groups and assign projects to them.                     |
