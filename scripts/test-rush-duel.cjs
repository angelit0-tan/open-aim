// rush-duel-v1: Aim Rush Bot-style Hunters (replay.duelHold 1) keep shooting while they see you, like the Original bot.
// Run: node --test scripts/test-rush-duel.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { transform, EDITS, HELPER } = require("../tools/patch-rush-duel.cjs");

const root = path.join(__dirname, "..");
const COPIES = ["app/site/next/js/BiMsX6Xn.js", "app/site/_assets/r20261021-1/next/js/BiMsX6Xn.js"];
const read = (p) => fs.readFileSync(path.join(root, p), "utf8").replace(/\r\n/g, "\n"); // git may check out CRLF

test("both copies carry the patch, the same way, and patching again changes nothing", () => {
  const [a, b] = COPIES.map(read);
  assert.equal(a, b);
  // a later patch may put its own helper in front of the same line, so look for the helper text alone; and
  // rush-adapt-v1 wraps the fight pick right after ?"jump": (the duel part, before it, stays the same)
  for (const [, to0] of EDITS["BiMsX6Xn.js"]) { const to = to0.replace("const AIM_H2_MEM=new Map();", "").replace(/:fs\[$/, ":"); assert.equal(a.split(to).length - 1, 1, to.slice(0, 70)); }
  assert.equal(transform("BiMsX6Xn.js", a), a);
});

test("the bundle still parses", () => {
  const tmp = path.join(require("node:os").tmpdir(), `rush-duel-check-${process.pid}.mjs`);
  fs.copyFileSync(path.join(root, COPIES[0]), tmp);
  try { execFileSync(process.execPath, ["--check", tmp]); } finally { fs.rmSync(tmp, { force: true }); }
});

const stay = new Function(HELPER + "\nreturn aimH2Stay;")();

test("duelHold: stays while it sees you, may leave once it doesn't", () => {
  assert.equal(stay({ duelHold: 1 }, { see: 1 }), true);
  assert.equal(stay({ duelHold: 1 }, { see: 0 }), false);
});

test("no duelHold (Gauntlet, Creator drills): leaves on its fight timer exactly as before", () => {
  assert.equal(stay({}, { see: 1 }), false);
});

// The fight-end rules, run as the game runs them, with the patched condition text from the bundle.
const s = read(COPIES[0]);
const pushRule = new Function("h", "n", "s", "aimH2Stay", `${EDITS["BiMsX6Xn.js"][1][1]} return h.ph;`);
test("a push bot that still sees you keeps shooting; once you hide it pushes", () => {
  assert.equal(pushRule({ af: "push", seen: 3, fdur: 1, ph: "fight" }, { duelHold: 1 }, { see: 1 }, stay), "fight");
  assert.equal(pushRule({ af: "push", seen: 3, fdur: 1, ph: "fight" }, { duelHold: 1 }, { see: 0 }, stay), "push");
  assert.equal(pushRule({ af: "push", seen: 3, fdur: 1, ph: "fight" }, {}, { see: 1 }, stay), "push", "unchanged without duelHold");
  assert.ok(s.includes(EDITS["BiMsX6Xn.js"][1][1]));
});

test("a jump peek with duelHold lands and fights from the ground (stand / crouch from its list)", () => {
  const pick = new Function("h", "n", "fs", "rng", `${EDITS["BiMsX6Xn.js"][3][1]}Math.min(fs.length-1,Math.floor(rng.next()*fs.length))]; return h.fs;`);
  const rng = { next: () => 0.1 };
  assert.equal(pick({ mv: "jump" }, { duelHold: 1 }, ["stand", "crouch"], rng), "stand");
  assert.equal(pick({ mv: "jump" }, {}, ["stand"], rng), "jump", "unchanged without duelHold");
  assert.equal(pick({ mv: "crouch" }, { duelHold: 1 }, ["stand"], rng), "crouch");
});
