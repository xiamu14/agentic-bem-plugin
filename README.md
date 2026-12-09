# agentic-bem

An `agy` (Antigravity CLI) plugin that dynamically injects **BEM-Flat Unique Semantic Class** rules into the agent context only when working on `*.{jsx,tsx,html}` files.

- **KV-Cache friendly**: Never mutates the system prompt; injects rules append-only per session.
- **Zero extra turn on edits**: Uses `PostToolUse(read_file)` + `PreInvocation` to inject rules before the first edit (`0` denies, `0` retries).
- **Build-strip ready**: Supports per-project `prefix_name` (via [Knap](https://knap.md/) templates) so production builds can strip all semantic classes cleanly.
- **Fail-fast config validation**: Strictly validated with `arktype`; invalid project configs surface immediately in `agy` before calling the model.

## Install & Build

```bash
bun install

# Build standalone dist/ plugin bundle (bundles knap & arktype into dist/inject-rule.mjs)
bun run build

# Validate strict agy plugin manifest
agy plugin validate ./dist --strict

# Build and install into agy
bun run install:agy
```

## Project Configuration

Create `.agents/agentic-bem.config.json` in any target project root (falls back to the plugin's bundled `config.json` if omitted):

```json
{
  "prefix_name": "demo-bem",
  "debug": false
}
```

| Field | Type | Description |
| :--- | :--- | :--- |
| `prefix_name` | `""` \| `/^[a-z0-9]+(?:-[a-z0-9]+)*$/` | Optional lowercase kebab-case prefix prepended as `<prefix_name>__<block>` and `<prefix_name>__<block>__<element>`. Disallows `__` to preserve the build-strip boundary. |
| `debug` | `boolean` | When `true`, appends JSONL hook traces (`promptBefore` / `promptAfter` and `writeSnapshot`) to `<workspaceRoot>/runtime.log`. |

Unknown keys are rejected (`"+" : "reject"`). Any config error terminates the turn immediately via `PreInvocation` `errorMessage`.

## How It Works

1. **Editing an existing `*.{jsx,tsx,html}` file**
   - `PostToolUse(read_file)` marks the session as pending.
   - `PreInvocation` renders `prompt.template.md` with Knap and injects it via `injectSteps` before the model generates edits.
   - `PreToolUse(edit_file)` sees the session is already injected and returns `allow` immediately.
2. **Creating a new `*.{jsx,tsx,html}` file directly**
   - `PreToolUse(write_file)` intercepts once (`deny` with the rendered rule), then allows the retry.
3. **Session deduplication**
   - State is stored per `conversationId` under `<artifactDirectoryPath>/scratch/.agentic-bem.state`; rules are injected at most once per session.

## Stripping Semantic Classes in Production Builds

With `prefix_name` configured (e.g. `"demo-bem"`), strip all injected semantic classes during deploy builds without touching style classes:

```ts
export function stripSemanticClasses(html: string, prefixName: string): string {
  const re = new RegExp(`\\b${prefixName}__[a-z0-9-]+(?:__[a-z0-9-]+)?\\s*`, "g");
  return html.replace(re, "");
}
```

## Project Structure

```text
agentic-bem-plugin/
├── scripts/
│   └── build.ts              # Bun.build -> standalone dist/ plugin bundle
├── src/
│   ├── plugin.json           # agy plugin manifest
│   ├── hooks.json            # PostToolUse / PreInvocation / PreToolUse bindings
│   ├── config.json           # Default plugin config
│   ├── prompt.template.md    # Knap BEM-Flat rule template
│   └── inject-rule.ts        # Hook entrypoint (Knap + arktype + session dedupe)
└── dist/                     # Built, zero-dependency agy plugin directory
```
