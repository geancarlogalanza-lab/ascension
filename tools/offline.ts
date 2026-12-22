import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { Plugin } from "vite";

/** Writes a service worker that knows every file of the build it belongs to. */
export function offline(): Plugin {
  let out = "";
  return {
    name: "ascension-offline",
    apply: "build",
    configResolved(config) {
      out = resolve(config.root, config.build.outDir);
    },
    async closeBundle() {
      const found = await readdir(out, { recursive: true, withFileTypes: true });
      const files = found
        .filter((entry) => entry.isFile() && entry.name !== "sw.js" && !entry.name.endsWith(".map"))
        .map((entry) => join(entry.parentPath, entry.name).slice(out.length + 1).replaceAll("\\", "/"))
        .sort();
      const hash = createHash("sha256");
      for (const file of files) hash.update(file).update(await readFile(join(out, file)));
      // The page itself is stored under the address people open.
      const list = files.map((file) => (file === "index.html" ? "./" : file));
      const worker = await readFile(new URL("./service-worker.js", import.meta.url), "utf8");
      await writeFile(join(out, "sw.js"), worker.replace("__FILES__", JSON.stringify(list)).replace("__VERSION__", hash.digest("hex").slice(0, 12)));
    },
  };
}
