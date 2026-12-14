// rush-style-v1: Bot style on the Aim Rush cards (Boxyard, Layout 1, Layout 2), app/aim-rush-room.js.
// Run: node --test scripts/test-aim-rush-style.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const room = require("../app/aim-rush-room.js");

const root = path.join(__dirname, "..");
const scene = (file) => JSON.parse(fs.readFileSync(path.join(root, "scenarios", file), "utf8")).scene;
const docOf = (s) => (typeof s.doc === "string" ? JSON.parse(s.doc) : s.doc);
const hunters = (doc) => doc.actors.map((a) => a.behaviors.find((b) => b.kind === "replay" && b.live === 2)).filter(Boolean);
const CARDS = [["a17a008000000120", "aim-rush-boxyard.json"], ["a17a005000000110", "aim-rush-layout-1.json"], ["a17a005000000120", "aim-rush-layout-2.json"]];

test("style is Human unless Aggressive or Original is picked; junk falls back to Human", () => {
  assert.equal(room.clean(undefined).style, "human");
  assert.equal(room.clean({ bots: 3 }).style, "human");
  assert.equal(room.clean({ style: "aggressive" }).style, "aggressive");
  assert.equal(room.clean({ style: "made" }).style, "made");
  assert.equal(room.clean({ style: "<script>" }).style, "human");
});

test("Boxyard is one of the cards now (it already was for bots), Aim Reflex is not", () => {
  for (const [code] of CARDS) assert.ok(room.isCard(code), code);
  assert.ok(!room.isCard("fa57a1ef00000002"));
});

for (const [code, file] of CARDS) {
  test(`${file}: Human turns every Hunter into the new Hunter, each bot a different player`, () => {
    const out = docOf(room.apply(scene(file), {}));
    const hs = hunters(out);
    assert.equal(hs.length, 5);
    for (const h of hs) {
      assert.equal(h.hv, 2);
      assert.ok(h.hid, "hid set");
      for (const k of ["fight", "jiggle", "peekFrom", "peekDir", "peekDist"]) assert.ok(!(k in h), `old key ${k} removed`);
      assert.ok(h.moves.length && h.after.length && h.fights.length);
      assert.ok(!h.moves.includes("hold"), "never just holds");
      assert.ok(h.chaos > 0 && h.chaos <= 1);
      assert.ok(h.gridKey && h.bounds, "keeps its map grid and bounds");
    }
    assert.equal(new Set(hs.map((h) => h.hid)).size, 5);
    assert.equal(new Set(hs.map((h) => JSON.stringify([h.moves, h.after, h.fights]))).size, 5, "5 different players");
  });
}

test("Aggressive: jump peeks and pushes in the mix, chaos at max", () => {
  const hs = hunters(docOf(room.apply(scene("aim-rush-layout-1.json"), { style: "aggressive" })));
  assert.ok(hs.every((h) => h.chaos === 1));
  assert.ok(hs.some((h) => h.moves.includes("jump")));
  assert.ok(hs.filter((h) => h.after.includes("push")).length >= 3);
});

test("Original leaves the drill exactly as made; Mirror wins over the style", () => {
  const s = scene("aim-rush-layout-1.json");
  assert.equal(room.apply(s, { style: "made" }), s);
  const m = docOf(room.apply(s, { mirror: true }));
  for (const a of m.actors) for (const b of a.behaviors.filter((x) => x.kind === "replay")) { assert.equal(b.live, 1); assert.ok(!("hv" in b)); }
});

test("more bots: the copies get their own hid and a player style", () => {
  const hs = hunters(docOf(room.apply(scene("aim-rush-layout-2.json"), { bots: 5, style: "human" })));
  assert.equal(new Set(hs.map((h) => h.hid)).size, hs.length);
});

test("the scene hash changes with the style, so the game never reuses the old run-in bots", () => {
  const s = scene("aim-rush-layout-1.json");
  const h = (p) => room.apply(s, p).sceneHash;
  assert.notEqual(h({}), s.sceneHash);
  assert.notEqual(h({ style: "aggressive" }), h({}));
});

// rush-mixed-v1: Mixed = half Human, half Aggressive; with an odd count a coin flip says which side gets the extra bot.
const styleOf = (h) => (h.chaos === 1 ? "aggressive" : "human");
const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };

test("Mixed is a style (after Aggressive)", () => {
  assert.equal(room.clean({ style: "mixed" }).style, "mixed");
  const ids = room.STYLES.map((s) => s[0]);
  assert.ok(ids.indexOf("made") < ids.indexOf("human") && ids.indexOf("human") < ids.indexOf("aggressive") && ids.indexOf("aggressive") < ids.indexOf("mixed"));
});

test("Mixed, even counts: exactly half Human, half Aggressive", () => {
  for (const bots of [2, 4]) for (let r = 0; r < 20; r++) {
    const hs = hunters(docOf(room.apply(scene("aim-rush-layout-1.json"), { bots, style: "mixed" })));
    assert.equal(hs.length, bots);
    assert.equal(hs.filter((h) => styleOf(h) === "human").length, bots / 2, `${bots} bots`);
  }
});

test("Mixed, odd counts: the extra bot goes to either side, picked at random", () => {
  for (const bots of [1, 3, 5]) {
    const humans = new Set();
    for (const r of [0.1, 0.9]) {
      const hs = hunters(docOf(room.apply(scene("aim-rush-layout-2.json"), { bots, style: "mixed" }, seq(r, 0.5, 0.3, 0.7, 0.2, 0.8))));
      const n = hs.filter((h) => styleOf(h) === "human").length;
      assert.ok(n === Math.floor(bots / 2) || n === Math.ceil(bots / 2), `${bots} bots: ${n} human`);
      humans.add(n);
    }
    assert.equal(humans.size, 2, `${bots} bots: both splits happen`);
  }
});

test("Mixed: which bots are Human is shuffled, and each still plays its own player", () => {
  const seen = new Set();
  for (let r = 0; r < 40; r++) {
    const hs = hunters(docOf(room.apply(scene("aim-rush-layout-2.json"), { bots: 4, style: "mixed" })));
    seen.add(hs.map(styleOf).join(","));
    assert.equal(new Set(hs.map((h) => JSON.stringify([h.moves, h.after, h.fights]))).size, 4);
  }
  assert.ok(seen.size > 1, "not always the same bots");
});

test("Mixed: the scene hash names the split, so each round's mix is loaded fresh", () => {
  const s = scene("aim-rush-layout-1.json");
  const a = room.apply(s, { bots: 2, style: "mixed" }, seq(0.1)).sceneHash, b = room.apply(s, { bots: 2, style: "mixed" }, seq(0.9)).sceneHash;
  assert.match(a, /-smixed-[ha]{2}$/);
  assert.notEqual(a, b);
});

// rush-trade-v1 / rush-duel-v1 (game: tools/patch-rush-trade.cjs, tools/patch-rush-duel.cjs): styled bots peek like
// people but fight like the Original bot: they stay and shoot while they see you (duelHold), trade before a shot can
// send them back, and fight standing or crouched only (a bot moving or in the air can't fire).
test("every styled bot holds its duels and trades first; Original and Mirror bots don't get either", () => {
  for (const style of ["human", "aggressive", "mixed"]) {
    const hs = hunters(docOf(room.apply(scene("aim-rush-layout-1.json"), { style })));
    assert.ok(hs.every((h) => h.tradeFirst === room.TRADE_FIRST && h.duelHold === 1), style);
  }
  assert.ok(room.TRADE_FIRST >= 0.5 && room.TRADE_FIRST <= 0.8, "about 5-7 bullets before it may duck out");
  const m = docOf(room.apply(scene("aim-rush-layout-1.json"), { mirror: true }));
  assert.ok(m.actors.every((a) => a.behaviors.every((b) => !("tradeFirst" in b) && !("duelHold" in b))));
});

test("every styled bot fights standing or crouched only (no A-D or jump fights), and still peeks with movement", () => {
  for (const style of ["human", "aggressive"]) {
    const hs = hunters(docOf(room.apply(scene("aim-rush-layout-1.json"), { style })));
    for (const h of hs) assert.ok(h.fights.length && h.fights.every((f) => f === "stand" || f === "crouch"), `${style}: ${h.fights}`);
    assert.ok(new Set(hs.flatMap((h) => h.fights)).size === 2, `${style}: both stand and crouch fights`);
    assert.ok(hs.some((h) => h.moves.includes("wide")) && hs.some((h) => h.moves.includes("jiggle")), `${style}: human peeks kept`);
  }
});

// rush-strafe-v1: Peeker = hunts you like the new Hunter, then fights like the Creator's Unpredictable Strafer
// (user's settings: 2.6 m wide, Run 1.00x, standing, occasional 0.3 s crouches every 2-4 s only when stopped, Radiant).
test("Peeker is a style", () => {
  assert.equal(room.clean({ style: "peeker" }).style, "peeker");
  assert.ok(room.STYLES.some((s) => s[0] === "peeker"));
});

test("Peeker: every bot hunts, then fights with the Strafer's settings", () => {
  const D = { speed: [6.75, 6.75], dwell: [0.03, 0.25], travel: [1.17, 2.6], tap: [0.35, 0.5, 1.2] };
  for (const file of ["aim-rush-boxyard.json", "aim-rush-layout-1.json", "aim-rush-layout-2.json"]) {
    const hs = hunters(docOf(room.apply(scene(file), { style: "peeker" })));
    assert.equal(hs.length, 5, file);
    for (const h of hs) {
      assert.equal(h.hv, 2);
      assert.deepEqual(h.fights, ["strafe"]);
      assert.deepEqual(h.strafe, D);
      assert.deepEqual(h.strafeCrouch, { duration: [0.3, 0.3], interval: [2, 4] });
      assert.ok(h.duelHold === 1 && h.tradeFirst === room.TRADE_FIRST);
      assert.ok(!h.after.includes("push") && !h.moves.includes("hold"));
    }
    assert.equal(new Set(hs.map((h) => JSON.stringify([h.moves, h.after]))).size, 5, "5 different hunters");
  }
});

test("Peeker with Mirror on: Mirror wins", () => {
  const m = docOf(room.apply(scene("aim-rush-layout-1.json"), { style: "peeker", mirror: true }));
  assert.ok(m.actors.every((a) => a.behaviors.every((b) => b.kind !== "replay" || (b.live === 1 && !("strafe" in b)))));
});

// rush-adapt-v1: Adaptive = every peek, after and fight in the pool, and the game picks by what works against you.
test("Adaptive is a style (last)", () => {
  assert.equal(room.clean({ style: "adaptive" }).style, "adaptive");
  assert.equal(room.STYLES[room.STYLES.length - 1][0], "adaptive");
});

test("Adaptive: every bot learns, with the full choice of peeks, afters and fights (incl. the Strafer fight)", () => {
  const hs = hunters(docOf(room.apply(scene("aim-rush-layout-2.json"), { style: "adaptive" })));
  assert.equal(hs.length, 5);
  for (const h of hs) {
    assert.equal(h.adapt, 1);
    assert.deepEqual([...h.moves].sort(), ["crouch", "delay", "jiggle", "jump", "wide"]);
    assert.deepEqual([...h.after].sort(), ["hold", "push", "repeek"]);
    assert.deepEqual([...h.fights].sort(), ["crouch", "stand", "strafe"]);
    assert.ok(h.strafe && h.strafeCrouch, "Strafer settings for the strafe fight");
    assert.ok(h.duelHold === 1 && h.tradeFirst === room.TRADE_FIRST);
  }
  const other = hunters(docOf(room.apply(scene("aim-rush-layout-2.json"), { style: "peeker" })));
  assert.ok(other.every((h) => !("adapt" in h)), "only Adaptive learns");
});

// rush-dip-v1: "Original bot with crouch" = the card as made, its Hunters only get pose "dip" (half / full crouches
// while they fight; game: tools/patch-rush-dip.cjs).
test("Original bot with crouch: right after Original in the list", () => {
  const ids = room.STYLES.map((s) => s[0]);
  assert.equal(ids[ids.indexOf("made") + 1], "madecrouch");
  assert.equal(room.STYLES.find((s) => s[0] === "madecrouch")[1], "Original bot with crouch");
  assert.equal(room.clean({ style: "madecrouch" }).style, "madecrouch");
});

for (const file of ["aim-rush-boxyard.json", "aim-rush-layout-1.json", "aim-rush-layout-2.json"]) test(`${file}: Original bot with crouch = Original + pose dip, nothing else`, () => {
  const made = docOf(scene(file)), out = docOf(room.apply(scene(file), { style: "madecrouch" }));
  const strip = (d) => JSON.stringify(d.actors.map((a) => ({ ...a, behaviors: a.behaviors.map(({ pose, ...b }) => b) })));
  assert.equal(strip(out), strip(made), "same bots, same moves as Original");
  const hs = hunters(out);
  assert.equal(hs.length, 5);
  for (const h of hs) { assert.equal(h.pose, "dip"); assert.ok(!("hv" in h), "still the Original bot, not the new Hunter"); }
});

test("Original bot with crouch: own scene hash; Mirror wins over it", () => {
  const s = scene("aim-rush-layout-1.json");
  assert.match(room.apply(s, { style: "madecrouch" }).sceneHash, /-smadecrouch$/);
  const m = docOf(room.apply(s, { style: "madecrouch", mirror: true }));
  assert.ok(m.actors.every((a) => a.behaviors.every((b) => b.kind !== "replay" || (b.live === 1 && !("pose" in b)))));
});
