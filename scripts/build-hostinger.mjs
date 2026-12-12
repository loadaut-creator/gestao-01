import { spawnSync } from "node:child_process";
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

// Bundle the API for Pages advanced mode with Vite. Wrangler's esbuild resolver
// cannot traverse this Windows checkout path, while Vite handles it correctly.
const apiBuild = spawnSync(process.execPath, [
  fileURLToPath(new URL("./build-pages-worker.mjs", import.meta.url)),
], {
  cwd: fileURLToPath(new URL("../", import.meta.url)),
  stdio: "inherit",
  env: process.env,
});
if (apiBuild.error) throw apiBuild.error;
process.exit(apiBuild.status ?? 1);
