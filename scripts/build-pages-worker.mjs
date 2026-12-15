import { build } from "vite";
import { resolve } from "node:path";
import { readdirSync, renameSync, rmSync } from "node:fs";

const root = resolve(import.meta.dirname, "..");
const work = resolve(root, "out/_worker-build");
await build({
  configFile: false,
  root,
  publicDir: false,
  build: {
    outDir: work,
    emptyOutDir: true,
    target: "es2022",
    minify: true,
    lib: { entry: resolve(root, "scheduler/pages-worker.ts"), formats: ["es"], fileName: "index" },
    rollupOptions: { output: { codeSplitting: false } },
  },
});
const files = readdirSync(work);
if (files.length !== 1 || files[0] !== "index.js") throw new Error(`Worker não é um arquivo único: ${files.join(", ")}`);
renameSync(resolve(work, "index.js"), resolve(root, "out/_worker.js"));
rmSync(work, { recursive: true, force: true });
