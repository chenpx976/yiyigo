import { buildPwa } from "./scripts/pwa-build.ts";
import { defineConfig } from "vite";
export default defineConfig({
  base: "./",
  optimizeDeps: { include: ["onnxruntime-web/wasm"] },
  define: {
    "import.meta.env.VITE_APP_BUILD": JSON.stringify(new Date().toISOString()),
  },
  plugins:[{name:"yiyigo-pwa",apply:"build",closeBundle:buildPwa}],
  server: { host: "127.0.0.1", port: 4173, strictPort: true },
  build: { target: "es2022" },
});
