import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import preact from "@preact/preset-vite";
import { defineConfig, type Plugin } from "vite";
import { compileData } from "./src/data/compile";

function datasetPlugin(): Plugin {
  const dataDir = join(dirname(fileURLToPath(import.meta.url)), "data");
  return {
    name: "virtual-dataset",
    resolveId(id) {
      if (id === "virtual:dataset") return id;
    },
    load(id) {
      if (id !== "virtual:dataset") return;
      return `export default ${JSON.stringify(compileData(dataDir))}`;
    },
  };
}

export default defineConfig({
  plugins: [preact(), datasetPlugin()],
  build: { outDir: "dist", emptyOutDir: true },
});
