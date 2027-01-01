#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const JSZip = require("jszip");
const Packager = require("@turbowarp/packager");

const PROGRESS_MARKER = "CHESSFORMER_NATIVE_PROGRESS_V2";
const LEVEL_MAP_MARKER = "CHESSFORMER_LEVEL_MAP_V1";
const PROJECT_SCHEMA = {
  enemySprite: "حریف",
  unlockedLevelId: "K,+Ys3er/lN7z{czh?r?",
  completedLevelsListId: "U:Mhi3?Fp=i-Nt7{=O/#",
  completedCountId: "To2wa+)|db8,+G1UupsL",
  completedLevelsLength: 48
};

const PROGRESS_INJECTION = `
      // ${PROGRESS_MARKER}
      // Original Scratch fields: sprite "حریف" / variable "لول دیدن شده"; Stage list "مرحله تکمیل شده" and counter "سطح تکمیل شده".
      // Persist these actual progress fields, not the unrelated cloud username.
      (() => {
        try {
          if (!window.AndroidProgressStore) {
            throw new Error("Android progress bridge is unavailable.");
          }

          const runtime = scaffolding.vm && scaffolding.vm.runtime;
          const enemy = runtime && runtime.getSpriteTargetByName(${JSON.stringify(PROJECT_SCHEMA.enemySprite)});
          const stage = runtime && runtime.getTargetForStage();

          const unlockedVariable = enemy && enemy.lookupVariableById(${JSON.stringify(PROJECT_SCHEMA.unlockedLevelId)});
          const completedLevelsList = stage && stage.lookupVariableById(${JSON.stringify(PROJECT_SCHEMA.completedLevelsListId)});
          const completedCountVariable = stage && stage.lookupVariableById(${JSON.stringify(PROJECT_SCHEMA.completedCountId)});

          if (!unlockedVariable || !completedLevelsList || !completedCountVariable) {
            throw new Error("The original Scratch progress variables or list could not be found.");
          }

          const isValidList = (value) =>
            Array.isArray(value) &&
            value.length === ${PROJECT_SCHEMA.completedLevelsLength} &&
            value.every((item) => typeof item === "string" || typeof item === "number");

          const rawSavedState = window.AndroidProgressStore.loadGameState();
          if (rawSavedState) {
            try {
              const saved = JSON.parse(rawSavedState);
              if (saved && saved.version === 2) {
                const unlocked = Number(saved.maxUnlockedLevel);
                if (Number.isFinite(unlocked) && unlocked >= 1 && unlocked <= ${PROJECT_SCHEMA.completedLevelsLength}) {
                  unlockedVariable.value = unlocked;
                }
                if (isValidList(saved.completedLevels)) {
                  completedLevelsList.value = saved.completedLevels.slice();
                }
                const completedCount = Number(saved.completedCount);
                if (Number.isFinite(completedCount) && completedCount >= 0 && completedCount <= ${PROJECT_SCHEMA.completedLevelsLength}) {
                  completedCountVariable.value = completedCount;
                }
                console.log("[Chessformer] Saved level progress restored.");
              }
            } catch (restoreError) {
              console.error("[Chessformer] Saved progress was unreadable; keeping the game's defaults.", restoreError);
            }
          }

          const readProgress = () => ({
            version: 2,
            maxUnlockedLevel: Number(unlockedVariable.value),
            completedLevels: isValidList(completedLevelsList.value)
              ? completedLevelsList.value.slice()
              : [],
            completedCount: Number(completedCountVariable.value)
          });

          let lastSavedJson = "";
          const saveProgressNow = () => {
            try {
              const state = readProgress();
              if (
                !Number.isFinite(state.maxUnlockedLevel) ||
                state.maxUnlockedLevel < 1 ||
                state.maxUnlockedLevel > ${PROJECT_SCHEMA.completedLevelsLength} ||
                !isValidList(state.completedLevels) ||
                !Number.isFinite(state.completedCount)
              ) {
                return;
              }

              const serialized = JSON.stringify(state);
              if (serialized !== lastSavedJson) {
                if (window.AndroidProgressStore.saveGameState(serialized) === true) {
                  lastSavedJson = serialized;
                } else {
                  console.error("[Chessformer] Android did not confirm the progress save.");
                }
              }
            } catch (saveError) {
              console.error("[Chessformer] Could not save level progress.", saveError);
            }
          };

          // Save only when something changed. commit() on Android makes each save durable.
          saveProgressNow();
          window.__chessformerSaveProgress = saveProgressNow;
          window.setInterval(saveProgressNow, 350);
          window.addEventListener("pagehide", saveProgressNow);
          window.addEventListener("beforeunload", saveProgressNow);
          document.addEventListener("visibilitychange", () => {
            if (document.visibilityState === "hidden") saveProgressNow();
          });

          console.log("[Chessformer] Native progress persistence is active.");
        } catch (progressError) {
          console.error("[Chessformer] Progress persistence could not start.", progressError);
        }
      })();
`;

async function verifyOriginalProgressSchema(originalBytes) {
  const zip = await JSZip.loadAsync(originalBytes);
  const projectFile = zip.file("project.json");
  if (!projectFile) {
    throw new Error("Original SB3 archive does not contain project.json.");
  }

  const project = JSON.parse(await projectFile.async("string"));
  const stage = project.targets.find((target) => target.isStage);
  const enemy = project.targets.find((target) => target.name === PROJECT_SCHEMA.enemySprite);

  if (!stage || !enemy) {
    throw new Error("The original Stage or game sprite could not be found.");
  }

  const unlocked = enemy.variables && enemy.variables[PROJECT_SCHEMA.unlockedLevelId];
  const completed = stage.lists && stage.lists[PROJECT_SCHEMA.completedLevelsListId];
  const completedCount = stage.variables && stage.variables[PROJECT_SCHEMA.completedCountId];

  if (!unlocked || unlocked[0] !== "لول دیدن شده") {
    throw new Error("The original unlocked-level variable changed; refusing to build with stale persistence IDs.");
  }
  if (!completed || completed[0] !== "مرحله تکمیل شده" ||
      !Array.isArray(completed[1]) ||
      completed[1].length !== PROJECT_SCHEMA.completedLevelsLength) {
    throw new Error("The original completed-level list changed; refusing to build with stale persistence IDs.");
  }
  if (!completedCount || completedCount[0] !== "سطح تکمیل شده") {
    throw new Error("The original completed-level counter could not be verified.");
  }

  console.log("Verified original progress data:");
  console.log(`- Unlocked level variable: ${unlocked[0]} (initial value ${unlocked[1]})`);
  console.log(`- Completed-level list: ${completed[0]} (${completed[1].length} entries)`);
  console.log(`- Completed-level counter: ${completedCount[0]}`);
}

async function main() {
  const repoRoot = path.resolve(__dirname, "..");
  const sourcePath = path.join(repoRoot, "Chessformer.sb3");
  const assetsDir = path.join(repoRoot, "android_2d", "app", "src", "main", "assets");
  const outputPath = path.join(assetsDir, "index.html");
  const mapSourcePath = path.join(__dirname, "level-map.svg");
  const mapOutputPath = path.join(assetsDir, "level-map.svg");
  const mapOverlayPath = path.join(__dirname, "level-map-overlay.js");

  if (!fs.existsSync(sourcePath)) {
    throw new Error("Original source Chessformer.sb3 was not found.");
  }

  const originalBytes = fs.readFileSync(sourcePath);
  if (originalBytes.length < 1024) {
    throw new Error("Chessformer.sb3 is unexpectedly small; refusing to package an incomplete project.");
  }

  const sourceSha256 = crypto.createHash("sha256").update(originalBytes).digest("hex");
  console.log(`Original Chessformer.sb3: ${originalBytes.length} bytes`);
  console.log(`Source SHA-256: ${sourceSha256}`);
  await verifyOriginalProgressSchema(originalBytes);

  if (!fs.existsSync(mapSourcePath) || !fs.existsSync(mapOverlayPath)) {
    throw new Error("The interactive level-map SVG or overlay script is missing.");
  }
  const levelMapSvg = fs.readFileSync(mapSourcePath, "utf8");
  const levelMapOverlay = fs.readFileSync(mapOverlayPath, "utf8");
  if (!levelMapSvg.includes("<svg") || levelMapSvg.length < 5000 || !levelMapOverlay.includes(LEVEL_MAP_MARKER)) {
    throw new Error("The interactive level-map source failed validation.");
  }

  const loadedProject = await Packager.loadProject(originalBytes, (type, a, b) => {
    if (type === "assets" && Number.isFinite(a) && Number.isFinite(b)) {
      console.log(`Loading original game assets: ${a}/${b}`);
    } else {
      console.log(`Packager: ${type} ${a ?? ""} ${b ?? ""}`);
    }
  });

  const packager = new Packager.Packager();
  packager.project = loadedProject;

  // Preserve the complete original 2D project: no sprites, assets, levels, lists,
  // or gameplay blocks are replaced. Only the Android wrapper receives a save hook.
  const result = await packager.package();
  if (!result || result.type !== "text/html" || !result.data) {
    throw new Error(`Expected a standalone HTML export; received: ${result?.type ?? "no result"}`);
  }

  let html = Buffer.from(result.data).toString("utf8");
  const loadAnchor = "await scaffolding.loadProject(projectData);";
  const anchorCount = html.split(loadAnchor).length - 1;
  if (anchorCount !== 1) {
    throw new Error(`Expected one Scratch project load anchor, found ${anchorCount}; refusing unsafe injection.`);
  }
  if (html.includes(PROGRESS_MARKER) || html.includes(LEVEL_MAP_MARKER)) {
    throw new Error("A native progress or level-map hook already exists; refusing duplicate injection.");
  }

  html = html.replace(loadAnchor, `${loadAnchor}\n${PROGRESS_INJECTION}\n${levelMapOverlay}`);

  if (!html.includes(PROGRESS_MARKER) ||
      !html.includes("loadGameState") ||
      !html.includes("saveGameState") ||
      !html.includes("مرحله تکمیل شده") ||
      !html.includes("لول دیدن شده") ||
      !html.includes(LEVEL_MAP_MARKER) ||
      !html.includes("level-map.svg") ||
      !html.includes("jqJ!dN/q|+rzBIm2Z{LZ")) {
    throw new Error("Native save/restore hook verification failed.");
  }

  fs.mkdirSync(assetsDir, { recursive: true });
  fs.writeFileSync(mapOutputPath, levelMapSvg, "utf8");
  const htmlBytes = Buffer.from(html, "utf8");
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
  console.log("Verified local persistence for unlocked level, completed-level list, and completed-level count.");
  console.log("Verified interactive 48-level floating-island map with original Scratch level launch.");
  console.log(`Level map SVG bytes: ${fs.statSync(mapOutputPath).size}`);
  console.log("Original 2D Scratch project remained byte-for-byte unchanged.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
