#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const Packager = require("@turbowarp/packager");

const CLOUD_PROVIDER_ANCHOR = 'scaffolding.addCloudProvider(new Scaffolding.Cloud.WebSocketProvider(["wss://clouddata.turbowarp.org","wss://clouddata.turbowarp.xyz"], ""));';

const PERSISTENT_CLOUD_PROVIDER = `
      // The original Scratch game stores level progress in its cloud variable
      // "☁ نام". Its packaged WebSocket cloud connection is unavailable offline,
      // so mirror that same variable into Android's private SharedPreferences.
      if (window.AndroidProgressStore) {
        class ChessformerLocalCloudProvider {
          constructor() {
            this.variables = Object.create(null);
          }

          enable() {
            try {
              const saved = window.AndroidProgressStore.loadCloudVariables();
              if (!saved) return;
              const parsed = JSON.parse(saved);
              if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;
              this.variables = parsed;
              for (const [name, value] of Object.entries(parsed)) {
                if (typeof name === "string") {
                  this.manager.setVariable(this, name, value);
                }
              }
              console.log("[Chessformer] Local progress restored.");
            } catch (error) {
              console.error("[Chessformer] Could not restore local progress:", error);
            }
          }

          handleUpdateVariable(name, value) {
            this.variables[name] = value;
            try {
              const saved = window.AndroidProgressStore.saveCloudVariables(JSON.stringify(this.variables));
              if (saved !== true) {
                console.error("[Chessformer] Local progress write failed.");
              }
            } catch (error) {
              console.error("[Chessformer] Could not save local progress:", error);
            }
          }
        }

        scaffolding.addCloudProvider(new ChessformerLocalCloudProvider());
      } else {
        // Keep browser/desktop exports persistent when the Android bridge is absent.
        scaffolding.addCloudProvider(
          new Scaffolding.Cloud.LocalStorageProvider("chessformer:cloudvariables:v1")
        );
      }
`;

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
  // Do not change project stage dimensions, graphics, scripts, or level data.
  const result = await packager.package();

  if (!result || result.type !== "text/html" || !result.data) {
    throw new Error(`Expected a standalone HTML export; received: ${result?.type ?? "no result"}`);
  }

  let html = Buffer.from(result.data).toString("utf8");
  if (!html.includes(CLOUD_PROVIDER_ANCHOR)) {
    throw new Error("Could not locate TurboWarp cloud provider setup; refusing to build without persistent progress storage.");
  }
  if (html.includes("ChessformerLocalCloudProvider")) {
    throw new Error("Persistent progress provider appears to be injected already; refusing a duplicate injection.");
  }
  html = html.replace(CLOUD_PROVIDER_ANCHOR, `${CLOUD_PROVIDER_ANCHOR}\n${PERSISTENT_CLOUD_PROVIDER}`);

  fs.mkdirSync(assetsDir, { recursive: true });
  const htmlBytes = Buffer.from(html, "utf8");
  if (htmlBytes.length < 10000) {
    throw new Error("Generated player HTML is unexpectedly small; refusing to create an APK.");
  }
  if (!html.includes("AndroidProgressStore") || !html.includes("Local progress restored")) {
    throw new Error("Progress persistence provider verification failed.");
  }

  fs.writeFileSync(outputPath, htmlBytes);

  const sourceShaAfter = crypto.createHash("sha256").update(fs.readFileSync(sourcePath)).digest("hex");
  if (sourceShaAfter !== sourceSha256) {
    throw new Error("The original SB3 file changed during packaging.");
  }

  console.log(`Standalone player created: ${outputPath}`);
  console.log(`HTML bytes: ${htmlBytes.length}`);
  console.log(`Suggested output name: ${result.filename}`);
  console.log("Native SharedPreferences cloud-variable persistence injected and verified.");
  console.log("Original SB3 source remained byte-for-byte unchanged.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
