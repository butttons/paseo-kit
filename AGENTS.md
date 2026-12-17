# AGENTS.md

Monorepo of custom [Paseo](https://paseo.sh) plugins under `plugins/`.

Read `README.md` before making changes and follow the conventions in existing plugins.

## Repo Layout

```text
plugins/
  <plugin-id>/
    paseo-plugin.json   # Manifest (id, name, requirements.paseo)
    package.json        # Dependencies and scripts (typecheck)
    tsconfig.json
    index.client.tsx    # Client UI entry (React Native + @getpaseo/plugin/client)
    index.server.ts     # Daemon entry (Node + @getpaseo/plugin/server)
    client/             # Client-only modules (no node: imports, no DOM globals)
    server/             # Server-only modules (no React/RN imports)
    shared/             # Zod contracts & plain types shared across both runtimes
```

## Conventions

- **No PII or secrets**: This repo is intended to be public. Never commit personal usernames, local home paths, emails, API keys, tokens, or private internal URLs.
- **Runtime boundaries**: Keep `client/`, `server/`, and `shared/` strictly separated. RPC/subscription names must be lowercase (e.g. `watch.list`, `bg.subscribe`).
- **Cross-platform UI**: Client UI runs on desktop, web, iOS, and Android. Use React Native primitives (`View`, `Text`, `Pressable`) and `@getpaseo/plugin/client/ui` components. Use `theme.colors` and `theme.fontSize` with numeric fallbacks. Never use HTML tags, `className`, `onClick`, or DOM globals outside `client/web.ts` gated on `Platform.OS === "web"`.
- **Keep `README.md` updated**: When adding or removing a plugin, update the table in `README.md`.

## Developing & Testing Locally

Scaffold a new plugin:

```bash
paseo plugin init "$(pwd)/plugins/<plugin-id>"
cd plugins/<plugin-id> && npm install
```

Typecheck a plugin before reloading or committing:

```bash
cd plugins/<plugin-id> && npm run typecheck
```

Install a local plugin folder into your Paseo daemon and verify it is running:

```bash
paseo plugin add "$(pwd)/plugins/<plugin-id>"
paseo plugin ls <plugin-id>
```

After making edits, reload the plugin:

```bash
paseo plugin reload <plugin-id>
```
