#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const Packager = require("@turbowarp/packager");

async function main() {
  const repoRoot = path.resolve(__dirname, "..");
  const sourcePath = path.join(repoRoot, "Chessformer.sb3");
  const assetsDir = path.join(repoRoot, "android_2d", "app", "src", "main", "assets");
  const outputPath = path.join(assetsDir, "index.html");

  if (!fs.existsSync(sourcePath)) {
    throw new Error("Original source Chessformer.sb3 was not found. The build must use the original SB3 file.");
  }

  const originalBytes = fs.readFileSync(sourcePath);
  if (originalBytes.length < 1024) {
    throw new Error("Chessformer.sb3 is unexpectedly small; refusing to package an incomplete project.");
  }

  const sourceSha256 = crypto.createHash("sha256").update(originalBytes).digest("hex");
  console.log(`Original Chessformer.sb3: ${originalBytes.length} bytes`);
  console.log(`Source SHA-256: ${sourceSha256}`);
  console.log("Loading original Scratch project; no stage, sprite, costume, script, or level data is rewritten...");

  const loadedProject = await Packager.loadProject(originalBytes, (type, a, b) => {
    if (type === "assets" && Number.isFinite(a) && Number.isFinite(b)) {
      console.log(`Loading project assets: ${a}/${b}`);
    } else {
      console.log(`Packager: ${type} ${a ?? ""} ${b ?? ""}`);
    }
  });

  const packager = new Packager.Packager();
  packager.project = loadedProject;

  // Keep the packager's standard Scratch-compatible player defaults.
  // Do not change project stage dimensions, graphics, scripts, or game behavior.
  const result = await packager.package();

  if (!result || result.type !== "text/html" || !result.data) {
    throw new Error(`Expected a standalone HTML export; received: ${result?.type ?? "no result"}`);
  }

  fs.mkdirSync(assetsDir, { recursive: true });
  const htmlBytes = Buffer.from(result.data);
  if (htmlBytes.length < 10000) {
    throw new Error("Generated player HTML is unexpectedly small; refusing to create an APK.");
  }

  fs.writeFileSync(outputPath, htmlBytes);

  const sourceShaAfter = crypto.createHash("sha256").update(fs.readFileSync(sourcePath)).digest("hex");
  if (sourceShaAfter !== sourceSha256) {
    throw new Error("The original SB3 file changed during packaging.");
  }

  console.log(`Standalone player created: ${outputPath}`);
  console.log(`HTML bytes: ${htmlBytes.length}`);
  console.log(`Suggested output name: ${result.filename}`);
  console.log("Original SB3 source remained byte-for-byte unchanged.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
