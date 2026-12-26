import { statSync } from "node:fs";
import { buildPwa } from "./scripts/pwa-build.ts";
import { defineConfig } from "vite";
export default defineConfig({
  base: "./",
  optimizeDeps: { include: ["onnxruntime-web/webgpu"] },
  define: {
    __ENGINE_BYTES__: JSON.stringify({
      loader: statSync("node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.mjs").size,
      runtime: statSync("node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm").size,
      b20: statSync("public/ai/g170-b20-v2.onnx").size,
      b6: statSync("public/ai/g170-b6-v2.onnx").size,
      b10: statSync("public/ai/g170-b10-v2.onnx").size,
      b15: statSync("public/ai/g170-b15-v2.onnx").size,
    }),
    "import.meta.env.VITE_APP_BUILD": JSON.stringify(new Date().toISOString()),
  },
  plugins:[{name:"yiyigo-pwa",apply:"build",closeBundle:buildPwa}],
  server: { host: "127.0.0.1", port: 4173, strictPort: true },
  build: { target: "es2022" },
});
