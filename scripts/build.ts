import { copyFile, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";

const ROOT = process.cwd();
const SRC_DIR = join(ROOT, "src");
const DIST_DIR = join(ROOT, "dist");
const STATIC_FILES = ["plugin.json", "hooks.json", "config.json", "prompt.template.md"];

await rm(DIST_DIR, { recursive: true, force: true });
await mkdir(DIST_DIR, { recursive: true });

const result = await Bun.build({
  entrypoints: [join(SRC_DIR, "inject-rule.ts")],
  outdir: DIST_DIR,
  naming: "inject-rule.mjs",
  target: "node",
  format: "esm",
  minify: false,
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}

await Promise.all(
  STATIC_FILES.map((file) => copyFile(join(SRC_DIR, file), join(DIST_DIR, file))),
);

console.log(`Built plugin into ${DIST_DIR}`);
