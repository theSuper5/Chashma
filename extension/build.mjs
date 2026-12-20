// Builds the extension into dist/, which is the folder you load in Chrome.
// Usage: npm run build   (once)   |   npm run watch   (rebuild on every save)
import * as esbuild from "esbuild";
import { cpSync, mkdirSync, rmSync } from "node:fs";

const watch = process.argv.includes("--watch");

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });

// Files that are copied as they are (no compiling needed)
cpSync("manifest.json", "dist/manifest.json");
cpSync("src/popup/popup.html", "dist/popup.html");
cpSync("src/popup/popup.css", "dist/popup.css");
cpSync("src/welcome/welcome.html", "dist/welcome.html");
cpSync("src/welcome/welcome.css", "dist/welcome.css");
cpSync("icons", "dist/icons", { recursive: true });

const options = {
  entryPoints: {
    content: "src/content/content.ts",
    background: "src/background/background.ts",
    popup: "src/popup/popup.ts",
    welcome: "src/welcome/welcome.ts",
  },
  bundle: true, // pulls axe-core into content.js so the page needs nothing extra
  outdir: "dist",
  format: "iife",
  target: "chrome120",
  sourcemap: true,
  minify: true,
  logLevel: "info",
};

if (watch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  console.log("Watching for changes... (Ctrl+C to stop)");
} else {
  await esbuild.build(options);
}
