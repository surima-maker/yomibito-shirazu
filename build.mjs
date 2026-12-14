import { build } from "esbuild";
import { copyFile, mkdir } from "node:fs/promises";
await mkdir("dist", { recursive: true });
await build({
  entryPoints: ["app/main.jsx"],
  bundle: true,
  minify: true,
  jsx: "automatic",
  outfile: "dist/game.js",
});
await copyFile("app/index.html", "dist/index.html");
await copyFile("app/_headers", "dist/_headers");
