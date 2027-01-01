#!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const JSZip = require("jszip");

function readScripts(target) {
  const blocks = target.blocks || {};
  function node(id, depth=0, seen=new Set()) {
    if (!id || !blocks[id] || depth > 12 || seen.has(id)) return null;
    seen.add(id);
    const b = blocks[id];
    const fields = Object.fromEntries(Object.entries(b.fields || {}).map(([k,v])=>[k,Array.isArray(v)?v[0]:v]));
    const inputs = {};
    for (const [k,v] of Object.entries(b.inputs || {})) {
      if (!Array.isArray(v)) { inputs[k]=v; continue; }
      const possible = [v[1],v[2]].filter(x=>typeof x==="string" && blocks[x]);
      if (possible.length) inputs[k] = possible.map(x=>node(x,depth+1,seen));
      else inputs[k] = v.slice(1).map(x=>Array.isArray(x)?x[1]??x[0]:x);
    }
    const result = {id,op:b.opcode,fields,inputs};
    if (b.mutation) result.mutation = b.mutation;
    if (b.next) result.next = node(b.next,depth,seen);
    return result;
  }
  return Object.entries(blocks).filter(([,b])=>b.topLevel).map(([id,b])=>node(id));
}
(async () => {
  const zip = await JSZip.loadAsync(fs.readFileSync("Chessformer.sb3"));
  const project = JSON.parse(await zip.file("project.json").async("string"));
  const names = project.targets.map(t=>t.name);
  const targetNames = names.filter(n=>/منو|لول|مرحله|دکمه/i.test(n));
  const targets = project.targets.filter(t=>t.isStage || targetNames.includes(t.name)).map(t=>({
    name:t.name,isStage:!!t.isStage,
    vars:Object.entries(t.variables||{}).map(([id,v])=>({id,name:v[0],value:v[1]})),
    lists:Object.entries(t.lists||{}).map(([id,v])=>({id,name:v[0],length:Array.isArray(v[1])?v[1].length:0})),
    costumes:(t.costumes||[]).map(c=>c.name),
    scripts:readScripts(t)
  }));
  console.log("CHESSFORMER_SCRIPT_AUDIT_BEGIN");
  console.log(JSON.stringify({names,targets},null,2));
  console.log("CHESSFORMER_SCRIPT_AUDIT_END");
})().catch(e=>{console.error(e);process.exitCode=1;});
