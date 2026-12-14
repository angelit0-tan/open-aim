// rush-strafe-v1: the Hunter's "strafe" fight (Aim Rush Bot style Peeker): once it sees you it fights like the Creator's
// Unpredictable Strafer (short taps and longer strafes along one line across your view, short stops, occasional
// 0.3 s crouches only when fully stopped). Run: node --test scripts/test-rush-strafe.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { transform, EDITS, HELPER } = require("../tools/patch-rush-strafe.cjs");

const root = path.join(__dirname, "..");
const COPIES = ["app/site/next/js/BiMsX6Xn.js", "app/site/_assets/r20261021-1/next/js/BiMsX6Xn.js"];
const read = (p) => fs.readFileSync(path.join(root, p), "utf8").replace(/\r\n/g, "\n");

test("both copies carry the patch, the same way, and patching again changes nothing", () => {
  const [a, b] = COPIES.map(read);
  assert.equal(a, b);
  // a later patch may put its own helper in front of the same line, so look for the helper text alone
  for (const [, to0] of EDITS["BiMsX6Xn.js"]) { const to = to0.replace("const AIM_H2_MEM=new Map();", ""); assert.equal(a.split(to).length - 1, 1, to.slice(0, 70)); }
  assert.equal(transform("BiMsX6Xn.js", a), a);
});

test("the bundle still parses", () => {
  const tmp = path.join(require("node:os").tmpdir(), `rush-strafe-check-${process.pid}.mjs`);
  fs.copyFileSync(path.join(root, COPIES[0]), tmp);
  try { execFileSync(process.execPath, ["--check", tmp]); } finally { fs.rmSync(tmp, { force: true }); }
});

// The helpers as the game runs them; aimRushClear (walls) stubbed.
const make = (clear = () => true) => new Function("aimRushClear", HELPER + "\nreturn { strafe: aimH2Strafe, crouch: aimH2StrafeCrouch };")(clear);
const DT = 1 / 128;
const CFG = { strafe: { speed: [6.75, 6.75], dwell: [0.03, 0.25], travel: [1.17, 2.6], tap: [0.35, 0.5, 1.2] }, strafeCrouch: { duration: [0.3, 0.3], interval: [2, 4] } };
let seed = 7; const rng = { next: () => ((seed = (seed * 16807) % 2147483647) / 2147483647) };

// Runs the strafe fight for `secs`: the bot at (0, 0) facing you at (0, -10) (so its strafe line is along x).
function run(secs, { see = () => true, crouched = () => false, clear } = {}) {
  const { strafe } = make(clear), h = { ft: 1 }, p = { x: 0, z: 0 }, xs = [], legs = [];
  let moving = false;
  for (let tick = 0; tick < secs / DT; tick++) {
    const q = strafe(CFG, h, {}, p, 0, -1, tick, DT, rng, see(tick), crouched(tick));
    if (q) { // move toward the target at its speed (no braking needed for the shape test)
      const dx = q[0] - p.x, dz = q[1] - p.z, d = Math.hypot(dx, dz), stepLen = Math.min(d, q[2] * DT);
      if (d > 0) { p.x += dx / d * stepLen; p.z += dz / d * stepLen; }
      if (!moving) legs.push(q[0]);
      moving = true;
    } else moving = false;
    xs.push(p.x);
  }
  return { xs, legs, p };
}

test("strafes along one line across your view, inside the 2.6 m width, both ways", () => {
  const { xs, legs, p } = run(20);
  assert.ok(Math.abs(p.z) < 1e-9, "never toward or away from you");
  assert.ok(Math.max(...xs) <= 1.3 + 1e-9 && Math.min(...xs) >= -1.3 - 1e-9, "inside half of 2.6 m from its spot");
  assert.ok(Math.max(...xs) > 0.5 && Math.min(...xs) < -0.5, "goes both ways");
  assert.ok(legs.length > 15, `keeps moving: ${legs.length} legs in 20 s`);
});

test("stops between legs (that's when it can fire) and its stops stay short", () => {
  const { xs } = run(20);
  let stops = 0, longest = 0, cur = 0;
  for (let k = 1; k < xs.length; k++) { if (xs[k] === xs[k - 1]) cur++; else { if (cur) { stops++; longest = Math.max(longest, cur * DT); } cur = 0; } }
  assert.ok(stops > 15, `${stops} stops`);
  assert.ok(longest <= 0.26, `longest stop ${longest.toFixed(2)} s (dwell up to 0.25 s)`);
});

test("doesn't start a leg while it can't see you, or while crouched", () => {
  assert.equal(run(3, { see: () => false }).legs.length, 0);
  assert.equal(run(3, { crouched: () => true }).legs.length, 0);
});

test("a wall on one side shortens the leg instead of walking into it", () => {
  const { xs } = run(10, { clear: (g, ax, az, bx) => bx < 0.4 }); // wall from x = 0.4
  assert.ok(Math.max(...xs) < 0.4, `max x ${Math.max(...xs).toFixed(2)}`);
});

test("no strafe settings: not a strafe fight (stands, like before)", () => {
  const { strafe } = make();
  assert.equal(strafe({}, { ft: 1 }, {}, { x: 0, z: 0 }, 0, -1, 0, DT, rng, true, false), null);
});

test("occasional crouch: only when fully stopped, 0.3 s, every 2-4 s", () => {
  const { crouch } = make(), h = { ft: 1, stg: null };
  const starts = [], held = [];
  let was = false, since = 0;
  for (let tick = 0; tick < 30 / DT; tick++) {
    const c = crouch(CFG, h, tick, DT, true, rng);
    if (c && !was) { starts.push(tick * DT); since = tick; }
    if (!c && was) held.push((tick - since) * DT);
    was = c;
  }
  assert.ok(starts.length >= 6 && starts.length <= 15, `${starts.length} crouches in 30 s`);
  for (let k = 1; k < starts.length; k++) { const gap = starts[k] - starts[k - 1]; assert.ok(gap >= 2 && gap <= 4.4, `gap ${gap}`); }
  for (const d of held) assert.ok(Math.abs(d - 0.3) < 0.02, `held ${d}`);
  const moving = { ft: 1, stg: null };
  for (let tick = 0; tick < 10 / DT; tick++) assert.equal(crouch(CFG, moving, tick, DT, false, rng), false, "never while moving");
});

test("the game uses it: the strafe fight moves the bot, and crouches feed its crouch", () => {
  const s = read(COPIES[0]);
  assert.ok(s.includes(EDITS["BiMsX6Xn.js"][1][1]));
  assert.ok(s.includes(EDITS["BiMsX6Xn.js"][2][1]));
});
