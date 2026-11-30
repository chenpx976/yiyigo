import { buildPwa } from "./scripts/pwa-build";
import { defineConfig } from "vite";
export default defineConfig({
  base: "./",
  plugins:[{name:"yiyigo-pwa",apply:"build",closeBundle:buildPwa}],
  server: { host: "127.0.0.1", port: 4173, strictPort: true },
  build: { target: "es2022" },
});
