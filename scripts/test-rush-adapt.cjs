// rush-adapt-v1: Adaptive Hunters (Aim Rush Bot style Adaptive). The bots of a map share what worked against you
// this session: each peek is scored (hurt you / died / both) and the peek type, what it does after and how it fights
// are picked by how well they did (with some randomness). Its way in bends away from your crosshair.
// Run: node --test scripts/test-rush-adapt.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { transform, EDITS, HELPER } = require("../tools/patch-rush-adapt.cjs");

const root = path.join(__dirname, "..");
const COPIES = ["app/site/next/js/BiMsX6Xn.js", "app/site/_assets/r20261021-1/next/js/BiMsX6Xn.js"];
const read = (p) => fs.readFileSync(path.join(root, p), "utf8").replace(/\r\n/g, "\n");

test("both copies carry the patch, the same way, and patching again changes nothing", () => {
  const [a, b] = COPIES.map(read);
  assert.equal(a, b);
  for (const [, to0] of EDITS["BiMsX6Xn.js"]) { const to = to0.replace("const AIM_H2_MEM=new Map();", ""); assert.equal(a.split(to).length - 1, 1, to.slice(0, 70)); }
  assert.equal(transform("BiMsX6Xn.js", a), a);
});

test("the bundle still parses", () => {
  const tmp = path.join(require("node:os").tmpdir(), `rush-adapt-check-${process.pid}.mjs`);
  fs.copyFileSync(path.join(root, COPIES[0]), tmp);
  try { execFileSync(process.execPath, ["--check", tmp]); } finally { fs.rmSync(tmp, { force: true }); }
});

const fresh = () => new Function(HELPER + "\nreturn { AIM_H2_LEARN, aimH2Learner, aimH2Pick, aimH2LearnOpen, aimH2LearnTick, aimH2LearnClose, aimH2Side };")();
let seed = 11; const rng = { next: () => ((seed = (seed * 16807) % 2147483647) / 2147483647) };
const N = (hid = "a1") => ({ adapt: 1, gridKey: "aimrush1:x", hid });

// One peek: open (plan), fight ticks where you may lose HP, then it falls back alive or dies.
function episode(L, n, mv, af, fs, { dealt, died, tick = 100 }) {
  const me = { health: 100 }, h = { mv, af, fs: null };
  L.aimH2LearnOpen(n, {}, h, me, tick);
  h.fs = fs;
  L.aimH2LearnTick(n, {}, me, true);
  if (dealt) { me.health = 70; L.aimH2LearnTick(n, {}, me, true); }
  L.aimH2LearnClose(n, {}, died, tick + 50);
}

test("a peek that hurt you and survived scores high; one that died without hurting you scores low", () => {
  const L = fresh(), n = N();
  episode(L, n, "delay", "hold", "stand", { dealt: true, died: false });
  episode(L, n, "wide", "hold", "stand", { dealt: false, died: true });
  const S = L.aimH2Learner(n).stats;
  assert.ok(S.mv.delay.s > 0 && S.mv.wide.s < 0, JSON.stringify(S.mv));
  assert.ok(S.af.hold && S.fs.stand, "after and fight scored too");
});

test("damage only counts while it sees you, and an HP refill is not damage", () => {
  const L = fresh(), n = N(), me = { health: 100 }, h = { mv: "wide", af: "hold", fs: "stand" };
  L.aimH2LearnOpen(n, {}, h, me, 10);
  me.health = 60; L.aimH2LearnTick(n, {}, me, false); // another bot hit you while this one couldn't see you
  me.health = 100; L.aimH2LearnTick(n, {}, me, true); // refill on a kill
  assert.equal(L.aimH2Learner(n).open.get("a1").dealt, 0);
});

test("learns your habit: if you beat wide swings but lose to delayed ones, it mostly delays", () => {
  const L = fresh(), n = N(), moves = ["wide", "jiggle", "delay"];
  for (let k = 0; k < 60; k++) {
    const mv = L.aimH2Pick(n, "mv", moves, rng, null);
    episode(L, n, mv, "hold", "stand", mv === "delay" ? { dealt: true, died: false } : { dealt: false, died: true });
  }
  const picks = Array.from({ length: 200 }, () => L.aimH2Pick(n, "mv", moves, rng, null));
  const delay = picks.filter((m) => m === "delay").length / picks.length;
  assert.ok(delay > 0.75, `delay picked ${(delay * 100).toFixed(0)}%`);
  assert.ok(delay < 1, "still mixes in other peeks sometimes");
});

test("adapts when you change: old results fade", () => {
  const L = fresh(), n = N(), moves = ["wide", "delay"];
  for (let k = 0; k < 30; k++) episode(L, n, "delay", "hold", "stand", { dealt: true, died: false });
  for (let k = 0; k < 40; k++) { // you've learned to beat delays; wide now works
    const mv = L.aimH2Pick(n, "mv", moves, rng, null);
    episode(L, n, mv, "hold", "stand", mv === "wide" ? { dealt: true, died: false } : { dealt: false, died: true });
  }
  const picks = Array.from({ length: 200 }, () => L.aimH2Pick(n, "mv", moves, rng, null));
  assert.ok(picks.filter((m) => m === "wide").length > 120, "switched to wide");
});

test("all bots of a map share one memory; another map has its own", () => {
  const L = fresh();
  episode(L, N("a1"), "jiggle", "hold", "stand", { dealt: true, died: false });
  assert.ok(L.aimH2Learner(N("a2")).stats.mv.jiggle);
  assert.equal(L.aimH2Learner({ adapt: 1, gridKey: "aimrush2:y", hid: "a1" }).stats.mv.jiggle, undefined);
});

test("a peek still open when the round restarts is not counted as a death", () => {
  const L = fresh(), n = N(), me = { health: 100 }, h = { mv: "wide", af: "hold", fs: "stand" };
  L.aimH2LearnOpen(n, {}, h, me, 5000);
  me.health = 50; L.aimH2LearnTick(n, {}, me, true);
  L.aimH2LearnClose(n, {}, true, 3); // tick went back: new round (you died), not the bot
  assert.ok(L.aimH2Learner(n).stats.mv.wide.s > 0.5);
});

test("its way in bends away from your crosshair (most of the time), never for non-adaptive bots", () => {
  const L = fresh();
  // bot at (0, 20) running to you at (0, 0); you look toward +x (yaw -90 deg: game yaw 0 looks down -z)
  const me = { position: { x: 0, z: 0 }, yaw: -Math.PI / 2 }, p = { x: 0, z: 20 };
  let away = 0;
  for (let k = 0; k < 200; k++) {
    const o = L.aimH2Side({ adapt: 1 }, me, p, 0, 0, 20, rng.next() < 0.5 ? 2 : -2, rng); // the game's own bend is random
    const qx = (0 - p.z) / 20; // lateral x of +o
    if (qx * o < 0) away++; // ends on -x: the side you are not looking at
  }
  assert.ok(away > 130 && away < 200, `${away}/200 away from your aim`);
  assert.equal(L.aimH2Side({}, me, p, 0, 0, 20, 2, rng), 2);
});

test("picking never repeats the last peek when there's a choice", () => {
  const L = fresh(), n = N();
  for (let k = 0; k < 50; k++) assert.notEqual(L.aimH2Pick(n, "mv", ["wide", "delay"], rng, "wide"), "wide");
});
