// Builds the extension for release and zips it as ../release/chashma-extension.zip.
// The files sit at the top of the zip (manifest.json first level), so Windows'
// "Extract All" gives ONE folder, chashma-extension, ready for "Load unpacked".
//
// Usage:  npm run package
// The live addresses come from release.config.json. Source maps are left out.
import { execSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { zipSync } from "fflate";

const config = JSON.parse(readFileSync("release.config.json", "utf8"));
if (!config.libraryUrl || !config.libraryUrl.startsWith("https://")) {
  console.error("release.config.json: set libraryUrl to the live https:// address of the fix library first.");
  process.exit(1);
}

execSync("node build.mjs", {
  stdio: "inherit",
  env: { ...process.env, CHASHMA_LIBRARY_URL: config.libraryUrl, CHASHMA_SITE_URL: config.siteUrl || "" },
});

const files = {};
function add(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) add(path);
    else if (!name.endsWith(".map")) files[`${relative("dist", path).split("\\").join("/")}`] = readFileSync(path);
  }
}
add("dist");

const manifest = JSON.parse(readFileSync("dist/manifest.json", "utf8"));
mkdirSync("../release", { recursive: true });
writeFileSync("../release/chashma-extension.zip", zipSync(files, { level: 9 }));
console.log(`Packed Chashma ${manifest.version} (${Object.keys(files).length} files) -> release/chashma-extension.zip`);
console.log(`Fix library in this build: ${config.libraryUrl.replace(/\/+$/, "")}`);
