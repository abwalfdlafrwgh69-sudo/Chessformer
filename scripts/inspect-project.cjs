#!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const JSZip = require("jszip");

(async () => {
  const zip = await JSZip.loadAsync(fs.readFileSync("Chessformer.sb3"));
  const project = JSON.parse(await zip.file("project.json").async("string"));
  const result = project.targets.map((t) => ({
    name: t.name,
    isStage: !!t.isStage,
    variables: Object.entries(t.variables || {}).map(([id, v]) => ({id, name:v[0], value:v[1]})),
    lists: Object.entries(t.lists || {}).map(([id, v]) => ({id, name:v[0], length:Array.isArray(v[1])?v[1].length:null, sample:Array.isArray(v[1])?v[1].slice(0,8):[]})),
    costumes: (t.costumes || []).map((c) => c.name),
    blocks: Object.values(t.blocks || {}).filter((b) => b.topLevel).map((b) => ({
      id: Object.entries(t.blocks || {}).find(([,x]) => x === b)?.[0],
      opcode:b.opcode, x:b.x, y:b.y
    }))
  }));
  console.log("CHESSFORMER_PROJECT_OVERVIEW_BEGIN");
  console.log(JSON.stringify({targets:result}, null, 2));
  console.log("CHESSFORMER_PROJECT_OVERVIEW_END");
})().catch((e) => { console.error(e); process.exitCode = 1; });
