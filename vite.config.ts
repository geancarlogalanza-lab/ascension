import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { offline } from "./tools/offline.ts";

export default defineConfig({
  // Relative addresses, so the finished app works from any folder of any host.
  base: "./",
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  oxc: { jsx: { runtime: "automatic", importSource: "preact" } },
  plugins: [offline()],
  // Records belong to the address they were made at. A port that changed by itself would open an empty app.
  server: { port: 5220, strictPort: true },
  preview: { port: 5221, strictPort: true },
});
