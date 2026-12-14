// rush-dip-v1: the Original Aim Rush bot (old Hunter, aimRushUpdate) with pose "dip" (Bot style "Original bot with
// crouch"): while it fights standing still it sometimes half-crouches for 0.4 s and sometimes fully crouches for 1 s.
// Run: node --test scripts/test-rush-dip.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { transform, EDITS, HELPER, DIP } = require("../tools/patch-rush-dip.cjs");

const root = path.join(__dirname, "..");
const COPIES = ["app/site/next/js/BiMsX6Xn.js", "app/site/_assets/r20261021-1/next/js/BiMsX6Xn.js"];
const read = (p) => fs.readFileSync(path.join(root, p), "utf8").replace(/\r\n/g, "\n");

test("both copies carry the patch, the same way, and patching again changes nothing", () => {
  const [a, b] = COPIES.map(read);
  assert.equal(a, b);
  for (const [, to0] of EDITS["BiMsX6Xn.js"]) { const to = to0.replace("function aimRushUpdate(", ""); assert.equal(a.split(to).length - 1, 1, to.slice(0, 70)); }
  assert.equal(transform("BiMsX6Xn.js", a), a);
});

test("the bundle still parses", () => {
  const tmp = path.join(require("node:os").tmpdir(), `rush-dip-check-${process.pid}.mjs`);
  fs.copyFileSync(path.join(root, COPIES[0]), tmp);
  try { execFileSync(process.execPath, ["--check", tmp]); } finally { fs.rmSync(tmp, { force: true }); }
});

const dip = new Function(HELPER + "\nreturn aimRushDip;")();
const DT = 1 / 128;
let seed = 5; const rng = { next: () => ((seed = (seed * 16807) % 2147483647) / 2147483647) };

// 60 s of fighting standing still; returns each crouch as { depth, secs } and the standing gaps between them.
function fight(secs, active = () => true) {
  const s = {}, dips = [], gaps = [];
  let cur = null, lastEnd = null;
  for (let tick = 0; tick < secs / DT; tick++) {
    const want = dip(s, tick, DT, rng, active(tick));
    if (want > 0 && !cur) { cur = { depth: want, from: tick }; if (lastEnd !== null) gaps.push((tick - lastEnd) * DT); }
    if (want === 0 && cur) { dips.push({ depth: cur.depth, secs: (tick - cur.from) * DT }); cur = null; lastEnd = tick; }
  }
  return { dips, gaps };
}

test("half crouches last 0.4 s, full crouches 1 s, and it does both", () => {
  const { dips } = fight(60);
  const half = dips.filter((d) => d.depth === DIP.half.depth), full = dips.filter((d) => d.depth === 1);
  assert.ok(half.length >= 5 && full.length >= 5, `half ${half.length}, full ${full.length}`);
  assert.equal(half.length + full.length, dips.length, "only those two");
  for (const d of half) assert.ok(Math.abs(d.secs - 0.4) < 0.02, `half ${d.secs}`);
  for (const d of full) assert.ok(Math.abs(d.secs - 1) < 0.02, `full ${d.secs}`);
  assert.ok(DIP.half.depth > 0.3 && DIP.half.depth < 0.7, "half is about half way down");
});

test("sometimes: it stands 0.8-2 s between crouches", () => {
  const { gaps } = fight(60);
  assert.ok(gaps.length > 10);
  for (const g of gaps) assert.ok(g >= 0.79 && g <= 2.01, `gap ${g}`);
});

test("never while moving or not fighting; moving mid-crouch stands it up", () => {
  assert.equal(fight(10, () => false).dips.length, 0);
  const s = {};
  let tick = 0, was = 0;
  for (; tick < 5 / DT; tick++) { was = dip(s, tick, DT, rng, true); if (was > 0) break; }
  assert.ok(was > 0, "started a crouch");
  assert.equal(dip(s, tick + 1, DT, rng, false), 0, "starts moving: stands up");
});

test("the Original bot's pose code uses it for pose dip (crouch and jump poses unchanged)", () => {
  const s = read(COPIES[0]);
  assert.ok(s.includes('want=s.pf&&fighting&&s.pp==="crouch"&&still?1:s.pp==="dip"?aimRushDip(s,tick,i,e.rng,!!(s.pf&&fighting&&still)):0,'));
});
