/// <reference types="vite/client" />

declare module "virtual:dataset" {
  import type { CompiledDataset } from "./data/compile";
  const compiled: CompiledDataset;
  export default compiled;
}
