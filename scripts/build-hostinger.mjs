import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Every implemented screen reads its data in the browser, so it can be hosted
// as static HTML without a Node.js process or Cloudflare services.
const result = spawnSync(process.execPath, [
  fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url)),
  "build", "--webpack",
], {
  cwd: fileURLToPath(new URL("../", import.meta.url)),
  stdio: "inherit",
  env: { ...process.env, HOSTINGER_STATIC_EXPORT: "1", NEXT_TELEMETRY_DISABLED: "1" },
});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);
// Cloudflare Pages advanced mode requires a single _worker.js file in out.
rmSync(fileURLToPath(new URL("../out/_worker.js", import.meta.url)), { recursive: true, force: true });
rmSync(fileURLToPath(new URL("../out/_routes.json", import.meta.url)), { force: true });
const worker = spawnSync(process.execPath, [fileURLToPath(new URL("./build-pages-worker.mjs", import.meta.url))], {
  cwd: fileURLToPath(new URL("../", import.meta.url)),
  stdio: "inherit",
});
if (worker.error) throw worker.error;
if (worker.status !== 0) process.exit(worker.status ?? 1);
