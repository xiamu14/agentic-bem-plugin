import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { json } from "node:stream/consumers";
import { fileURLToPath } from "node:url";
import { createEngine, standardFilters } from "knap";
import { type } from "arktype";

const PLUGIN_NAME = "agentic-bem";
const TARGET_EXT = /\.(jsx|tsx|html)$/i;
const PLUGIN_DIR = dirname(fileURLToPath(import.meta.url));
const CONFIG_REL_PATH = join(".agents", `${PLUGIN_NAME}.config.json`);
const DEFAULT_CONFIG_PATH = join(PLUGIN_DIR, "config.json");

const PrefixName = type("''").or(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const PluginConfigSchema = type({
  "+": "reject",
  "prefix_name?": PrefixName,
  "debug?": "boolean",
});
type PluginConfig = typeof PluginConfigSchema.infer;

interface SessionState {
  injected?: boolean;
  pendingPath?: string;
}

type StateMap = Record<string, SessionState>;

function emit(result: unknown) {
  process.stdout.write(JSON.stringify(result));
}

function emitError(event: string, message: string) {
  if (event === "PreInvocation") {
    emit({
      injectSteps: [{ errorMessage: { userMessage: message } }],
      terminationBehavior: "terminate",
    });
    return;
  }
  if (event === "PreToolUse") {
    emit({ decision: "deny", reason: message });
    return;
  }
  emit({});
}

async function loadConfig(workspaceRoot: string): Promise<{ configFile: string; config: PluginConfig }> {
  let configFile = join(workspaceRoot, CONFIG_REL_PATH);
  if (!existsSync(configFile)) {
    configFile = DEFAULT_CONFIG_PATH;
  }
  const raw: unknown = JSON.parse(await readFile(configFile, "utf8"));
  const parsed = PluginConfigSchema(raw);
  if (parsed instanceof type.errors) {
    throw new Error(`Invalid config at "${configFile}": ${parsed.summary}`);
  }
  return { configFile, config: parsed };
}

async function readState(stateFile: string): Promise<StateMap> {
  return readFile(stateFile, "utf8")
    .then((s) => JSON.parse(s) as StateMap)
    .catch(() => ({}));
}

async function saveState(stateFile: string, state: StateMap): Promise<void> {
  await mkdir(dirname(stateFile), { recursive: true });
  await writeFile(stateFile, JSON.stringify(state));
}

async function renderPrompt(prefixName: string): Promise<{ promptBefore: string; promptAfter: string }> {
  const promptBefore = await readFile(join(PLUGIN_DIR, "prompt.template.md"), "utf8");
  const knap = createEngine({ filters: standardFilters });
  const rendered = await knap.render(promptBefore, {
    variables: { prefix_name: prefixName },
  });
  if (rendered.errors.length > 0) {
    throw new Error(`Knap render failed: ${rendered.errors[0]?.message}`);
  }
  return { promptBefore: promptBefore.trim(), promptAfter: rendered.output.trim() };
}

async function logRuntime(
  workspaceRoot: string,
  enabled: boolean | undefined,
  entry: Record<string, unknown>,
): Promise<void> {
  if (!enabled) return;
  const line = JSON.stringify({ ts: new Date().toISOString(), ...entry }) + "\n";
  await appendFile(join(workspaceRoot, "runtime.log"), line, "utf8");
}

function extractWriteSnapshot(args: Record<string, unknown> | undefined) {
  if (!args) return undefined;
  return {
    content: args.Content,
    target: args.Target,
    replacement: args.Replacement,
    edits: args.Edits,
  };
}

async function main() {
  const payload = (await json(process.stdin)) as any;
  const event: string = payload.hookEventName ?? "";
  const conversationId: string = payload.conversationId;
  const workspaceRoot: string = payload.workspacePaths[0];
  const stateFile = join(payload.artifactDirectoryPath, "scratch", `.${PLUGIN_NAME}.state`);

  let configFile: string;
  let config: PluginConfig;
  try {
    ({ configFile, config } = await loadConfig(workspaceRoot));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    emitError(event, `[${PLUGIN_NAME}] ${msg}`);
    return;
  }

  const prefixName = config.prefix_name ?? "";
  const state = await readState(stateFile);
  const session: SessionState = state[conversationId] ?? {};

  // 1. PostToolUse(read_file): 读取匹配文件后标记待注入（不覆写结果，零额外请求）
  if (event === "PostToolUse") {
    const targetPath: string = payload.toolCall?.args?.Path ?? "";
    if (TARGET_EXT.test(targetPath) && !session.injected && !session.pendingPath) {
      state[conversationId] = { ...session, pendingPath: targetPath };
      await saveState(stateFile, state);
      await logRuntime(workspaceRoot, config.debug, {
        hook: event,
        action: "mark_pending",
        conversationId,
        tool: payload.toolCall?.name,
        targetPath,
        prefix_name: prefixName,
      });
    }
    emit({});
    return;
  }

  // 2. PreInvocation: 在模型准备编辑前通过 injectSteps 注入规则（0 次 deny，0 额外请求）
  if (event === "PreInvocation") {
    if (!session.pendingPath || session.injected) {
      emit({});
      return;
    }

    const matchedPath = session.pendingPath;
    const { promptBefore, promptAfter } = await renderPrompt(prefixName);
    state[conversationId] = { injected: true };
    await saveState(stateFile, state);

    await logRuntime(workspaceRoot, config.debug, {
      hook: event,
      action: "inject_before_edit",
      conversationId,
      invocationNum: payload.invocationNum,
      matchedPath,
      prefix_name: prefixName,
      configFile,
      promptBefore,
      promptAfter,
    });

    emit({
      injectSteps: [
        {
          systemMessage: {
            systemMessage: `Apply this rule when modifying "${matchedPath}" or any other *.{jsx,tsx,html} file:\n\n${promptAfter}`,
          },
        },
      ],
    });
    return;
  }

  // 3. PreToolUse(edit_file|write_file): 已注入则直接放行；未先读直接新建则拦截一次注入
  const toolName: string = payload.toolCall?.name ?? "";
  const targetPath: string = payload.toolCall?.args?.Path ?? "";
  const writeSnapshot = extractWriteSnapshot(payload.toolCall?.args);

  if (!TARGET_EXT.test(targetPath)) {
    await logRuntime(workspaceRoot, config.debug, {
      hook: event,
      decision: "allow",
      reason: "non-target",
      conversationId,
      tool: toolName,
      targetPath,
    });
    emit({ decision: "allow" });
    return;
  }

  if (session.injected) {
    await logRuntime(workspaceRoot, config.debug, {
      hook: event,
      decision: "allow",
      reason: "already_injected",
      conversationId,
      tool: toolName,
      targetPath,
      prefix_name: prefixName,
      writeSnapshot,
    });
    emit({ decision: "allow" });
    return;
  }

  const { promptBefore, promptAfter } = await renderPrompt(prefixName);
  state[conversationId] = { injected: true };
  await saveState(stateFile, state);

  await logRuntime(workspaceRoot, config.debug, {
    hook: event,
    decision: "deny",
    reason: "injected_on_direct_write",
    conversationId,
    tool: toolName,
    targetPath,
    prefix_name: prefixName,
    configFile,
    promptBefore,
    promptAfter,
    writeSnapshotBeforeRule: writeSnapshot,
  });

  emit({
    decision: "deny",
    reason: `Apply this rule for "${targetPath}" and retry the edit:\n\n${promptAfter}`,
  });
}

main().catch((err) => {
  process.stderr.write(`${err.stack ?? err}\n`);
  process.exitCode = 1;
});
