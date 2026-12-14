// rush-trade-v1: a new-Hunter bot with replay.tradeFirst (set by the Aim Rush Bot styles, app/aim-rush-room.js) that
// you shoot at keeps fighting until it has reacted and fired for tradeFirst seconds, then may fall back to re-peek.
// Run: node --test scripts/test-rush-trade.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { transform, HELPER } = require("../tools/patch-rush-trade.cjs");

const root = path.join(__dirname, "..");
const COPIES = ["app/site/next/js/BiMsX6Xn.js", "app/site/_assets/r20261021-1/next/js/BiMsX6Xn.js"];

test("both copies carry the patch, the same way, and patching again changes nothing", () => {
  const [a, b] = COPIES.map((p) => fs.readFileSync(path.join(root, p), "utf8"));
  assert.equal(a, b);
  assert.ok(a.includes("rush-trade-v1"));
  assert.equal(transform("BiMsX6Xn.js", a), a);
});

test("the bundle still parses", () => {
  const tmp = path.join(require("node:os").tmpdir(), `rush-trade-check-${process.pid}.mjs`);
  fs.copyFileSync(path.join(root, COPIES[0]), tmp);
  try { execFileSync(process.execPath, ["--check", tmp]); } finally { fs.rmSync(tmp, { force: true }); }
});

test("a shot only sends a re-peek bot back once it has traded (the old max-time exit is kept)", () => {
  const s = fs.readFileSync(path.join(root, COPIES[0]), "utf8");
  // rush-duel-v1 (tools/patch-rush-duel.cjs) later adds &&!aimH2Stay(n,s) to the time exit; the trade part is the same.
  assert.match(s, /else if\(h\.af==="repeek"&&\(h\.seen>h\.fdur(&&!aimH2Stay\(n,s\))?\|\|shotAt&&rng\.next\(\)<\.5\+\.5\*chaos&&aimH2Traded\(n,e,tick,i\)\)\)goBack\(\);/);
});

const traded = new Function(HELPER + "\nreturn aimH2Traded;")();
const dt = 1 / 128;
const bot = (shooter) => ({ behavior: { replay: {}, ...(shooter ? { shooter } : {}) } });

test("no tradeFirst (Gauntlet, your Creator drills): falls back on your shot exactly as before", () => {
  assert.equal(traded({}, bot({ readyTick: -1 }), 100, dt), true);
  assert.equal(traded({ tradeFirst: 0 }, bot({ readyTick: -1 }), 100, dt), true);
});

test("tradeFirst: stays while it is still reacting, and for tradeFirst seconds after it can fire", () => {
  const n = { tradeFirst: 0.3 }, ready = 1000, burst = Math.round(0.3 / dt);
  assert.equal(traded(n, bot({ readyTick: -1 }), 990, dt), false, "hasn't reacted yet");
  assert.equal(traded(n, bot({ readyTick: ready }), ready - 5, dt), false, "reacting");
  assert.equal(traded(n, bot({ readyTick: ready }), ready + burst - 1, dt), false, "firing its burst");
  assert.equal(traded(n, bot({ readyTick: ready }), ready + burst, dt), true, "traded: may fall back now");
});

test("bots that don't shoot (rank Off) fall back as before", () => {
  assert.equal(traded({ tradeFirst: 0.3 }, bot(null), 100, dt), true);
});
