// Aim Rush bot count (aim-rush-bots-v1, 27 Nov 2026). The Aim Rush Layout 1 / 2 cards get a BOTS < n > row under the
// enemy rank badge (aim-rush-bots-ui.js), 1-10 bots. main.js keeps the pick in <userData>/aim-rush-room.json and
// applies it here when the game asks for the card's scene (SCENE_PREFIX). The cards are made with 5 bots (one
// dispatcher + one template each); more bots are copies of those (own ids, so each keeps its own model).
// aim-rush-mirror-v1: "Mirror" on the card makes the bots copy your movement like CS2's bot_mimic 1 (default
// bot_mimic_yaw_offset 180): each bot does your moves turned around, so it goes the opposite way to you (you step left,
// it steps to your right; you walk forward, it walks toward you), jumps and crouches with you. Uses the game's Mirror
// bot (replay live:1: side -1, depth -1 = your movement x -1) from where the bot spawned (tools/patch-mirror-spawn.cjs).
// rush-mimic-v1 (tools/patch-rush-mimic.cjs): copies your step each tick (a box blocks it, no catch-up / zoom) and
// its shooter may only fire while you fire (within 0.2 s of your last shot); aim and reaction come from the card rank.
"use strict";

const CODES = { a17a005000000110: 1, a17a005000000120: 2, a17a008000000120: 4 };
const MADE = 5, MAX = 5;
const isCard = (code) => Object.prototype.hasOwnProperty.call(CODES, code);

// rush-style-v1 (14 Dec 2026, user: "the bot is just running in a straight line ... I want it to look like I'm fighting a
// real human"): Bot style on these cards. The cards are made with the old Hunter (run in, one wide swing). "human" (the
// default) and "aggressive" turn each one into the Studio's new Hunter (replay hv 2, game hunter-v2 in BiMsX6Xn.js), which
// builds a new run every time it shows up from the parts it is given; each of the 5 bots gets its own set of parts, so
// they play like 5 different people. "made": the card as made. Mirror wins over the style (Mirror bots copy you).
// rush-mixed-v1 (14 Dec 2026, user): "mixed" = half the bots Human, half Aggressive; with an odd count a coin flip
// (each round) says which side gets the extra bot, and which bots are which is shuffled too.
// rush-dip-v1 (user): "madecrouch" = the card as made (Original), its Hunters with pose "dip": while they fight
// standing still they sometimes half-crouch 0.4 s, sometimes fully crouch 1 s (tools/patch-rush-dip.cjs).
const STYLES = [["made", "Original"], ["madecrouch", "Original bot with crouch"], ["human", "Human"], ["aggressive", "Aggressive"], ["mixed", "Mixed"], ["peeker", "Peeker"], ["adaptive", "Adaptive"]];
const STYLE_IDS = new Set(STYLES.map((s) => s[0]));
// rush-strafe-v1: the Strafer fight with the user's Strafer settings. Creator strafeSettings() for Unpredictable,
// How wide 2.6 m, Run, multiplier 1.00 (6.75 m/s); occasional crouching only when fully stopped, 0.3 s, 2-4 s apart.
const STRAFE = { speed: [6.75, 6.75], dwell: [0.03, 0.25], travel: [1.17, 2.6], tap: [0.35, 0.5, 1.2] };
const STRAFE_CROUCH = { duration: [0.3, 0.3], interval: [2, 4] };
// [moves, after, fights] per bot (Creator H2_MOVES / H2_AFTER / H2_FIGHTS); never "hold" (just holds the angle).
// rush-duel-v1 (user: "as deadly as original but moving like humans"): the peeks and what it does after stay human;
// the fight itself is standing or crouched only, like the Original bot (a bot moving or in the air can't fire).
const PLAYERS = {
  human: { chaos: 0.6, list: [
    [["wide", "jiggle"], ["hold", "push"], ["stand"]],                      // entry: swings out, takes the fight
    [["delay", "wide"], ["repeek", "hold"], ["stand", "crouch"]],           // patient: waits you out, re-peeks
    [["jiggle", "delay"], ["repeek"], ["stand"]],                           // baiter: shoulder peeks for your shot
    [["crouch", "wide"], ["hold", "repeek"], ["crouch"]],                   // crouch peeker
    [["wide", "delay", "jiggle"], ["repeek", "hold"], ["crouch", "stand"]], // mixes it up
  ] },
  aggressive: { chaos: 1, list: [
    [["wide", "jiggle", "jump"], ["push", "repeek"], ["stand"]],
    [["delay", "wide", "crouch"], ["repeek", "push"], ["crouch"]],
    [["jiggle", "delay", "jump"], ["push"], ["stand", "crouch"]],
    [["crouch", "jump", "wide"], ["repeek"], ["crouch", "stand"]],
    [["wide", "jiggle", "delay", "crouch", "jump"], ["repeek", "push"], ["stand", "crouch"]],
  ] },
  // rush-strafe-v1 (user): "peeker" hunts you (always swings out, a bit aggressive), then fights like the Creator's
  // Strafer with the user's settings (game: "strafe" fight, tools/patch-rush-strafe.cjs). Never "push" (that hands
  // the fight to another bot type) and no crouch / jump peeks (those pick their own fight).
  peeker: { chaos: 0.7, list: [
    [["wide"], ["repeek"], ["strafe"]],                             // swings straight out
    [["wide", "jiggle"], ["repeek"], ["strafe"]],                   // jiggles first
    [["delay", "wide"], ["repeek"], ["strafe"]],                    // waits, then swings
    [["wide"], ["hold", "repeek"], ["strafe"]],                     // swings and stays
    [["wide", "jiggle", "delay"], ["hold", "repeek"], ["strafe"]],  // mixes it up
  ], extra: { strafe: STRAFE, strafeCrouch: STRAFE_CROUCH } },
  // rush-adapt-v1 (user: "build the adaptive bot ... as another bot style"): every peek, after and fight is on the
  // table, and the game picks by what has worked against you this session (all bots of the map share what they
  // learn) and bends the way in away from your crosshair (tools/patch-rush-adapt.cjs, replay.adapt).
  adaptive: { chaos: 0.7, list: [
    [["wide", "jiggle", "delay", "crouch", "jump"], ["repeek", "hold", "push"], ["stand", "crouch", "strafe"]],
  ], extra: { strafe: STRAFE, strafeCrouch: STRAFE_CROUCH, adapt: 1 } },
};
const JUMP_HEIGHT = 1.15; // Creator DEFAULT_JUMP_HEIGHT
// rush-trade-v1: shot at while it peeks, a bot falls back only after it has reacted and fired this long (s).
// rush-duel-v1: 0.6 s, about 6 Vandal / Phantom bullets, enough to win the duel like the Original bot.
// Game side: tools/patch-rush-trade.cjs (replay.tradeFirst), tools/patch-rush-duel.cjs (replay.duelHold).
const TRADE_FIRST = 0.6;

function clean(p) {
  const o = p && typeof p === "object" ? p : {};
  const n = Number(p && typeof p === "object" ? p.bots : p);
  return { bots: Number.isInteger(n) && n >= 1 && n <= MAX ? n : MADE, mirror: o.mirror === true, style: STYLE_IDS.has(o.style) ? o.style : "human" };
}

// The style of each of n bots: all the same, or for "mixed" a shuffled even split (odd n: coin flip for the extra one).
function stylesFor(n, style, rnd) {
  if (style !== "mixed") return Array(n).fill(style);
  const humans = n % 2 ? (rnd() < 0.5 ? Math.ceil(n / 2) : Math.floor(n / 2)) : n / 2;
  const list = Array.from({ length: n }, (_, i) => (i < humans ? "human" : "aggressive"));
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}

// Old Hunter (replay live 2 with a fight mode) -> new Hunter with player k's parts, keeping its spot, boxes and bounds.
function styleBot(a, k, style) {
  const set = PLAYERS[style], [moves, after, fights] = set.list[k % set.list.length];
  for (const b of a.behaviors || []) {
    if (!b || b.kind !== "replay" || b.live !== 2 || b.hv === 2) continue;
    for (const key of ["fight", "jiggle", "peekFrom", "peekDir", "peekDist", "jigglePeek", "leakRange", "leakBox"]) delete b[key];
    Object.assign(b, { hv: 2, hid: String(a.id), fireWhen: "sees", hold: "stop", holdRange: 40, closeRange: 2.5, dots: [], vias: [],
      moves: [...moves], after: [...after], fights: [...fights], chaos: set.chaos, jumpHeight: JUMP_HEIGHT, tradeFirst: TRADE_FIRST, duelHold: 1, ...JSON.parse(JSON.stringify(set.extra || {})) });
  }
}

// Hunter replay (live 2) -> Mirror (live 1), keeping its spot, boxes and bounds.
function mirrorBot(a) {
  for (const b of a.behaviors || []) {
    if (!b || b.kind !== "replay" || b.live !== 2) continue;
    for (const k of ["hold", "runSpeed", "holdRange", "jiggle", "closeRange", "fight", "peekFrom", "peekDir", "peekDist", "gridKey", "leakRange", "leakBox"]) delete b[k];
    Object.assign(b, { live: 1, mimic: 1, fireWhen: "sees", hold: "move", tx: 0, tz: 1, side: -1, depth: -1, lag: 0, reach: 1, maxSpeed: 14 }); // rush-mimic-v1 (tools/patch-rush-mimic.cjs)
  }
}

function apply(scene, picks, rnd = Math.random) {
  if (!scene) return scene;
  const { bots: n, mirror, style } = clean(picks);
  const dip = !mirror && style === "madecrouch"; // rush-dip-v1
  const styled = !mirror && style !== "made" && !dip;
  if (n === MADE && !mirror && !styled && !dip) return scene;
  let doc;
  try { doc = typeof scene.doc === "string" ? JSON.parse(scene.doc) : JSON.parse(JSON.stringify(scene.doc)); } catch { return scene; }
  if (!doc || !Array.isArray(doc.dispatchers) || !doc.dispatchers.length || !doc.waves || !Array.isArray(doc.waves.plans)) return scene;
  const base = doc.dispatchers.slice(), actors = new Map((doc.actors || []).map((a) => [a.id, a]));
  const list = [];
  for (let k = 0; k < n; k++) {
    const src = base[k % base.length];
    if (k < base.length) { list.push(src); continue; }
    const d = JSON.parse(JSON.stringify(src));
    d.id = `dispatcher-${k + 1}`;
    for (const r of d.routes || []) {
      const t = actors.get(r.templateId);
      if (!t) continue;
      const copy = JSON.parse(JSON.stringify(t));
      copy.id = `actor-${k + 1}`;
      if (copy.body) { copy.body.look = k % 2 ? "jett" : "sova"; copy.body.weapon = k % 2 ? "vandal" : "phantom"; } // keep the Sova / Jett mix
      actors.set(copy.id, copy);
      r.templateId = copy.id;
    }
    list.push(d);
  }
  doc.dispatchers = list;
  const ids = list.map((d) => d.id);
  for (const plan of doc.waves.plans) if (Array.isArray(plan.bots)) {
    const at = plan.bots[0] ? plan.bots[0].at : 0;
    plan.bots = ids.map((d) => ({ d, at }));
  }
  const used = new Set(list.flatMap((d) => (d.routes || []).map((r) => r.templateId)));
  doc.actors = [...actors.values()].filter((a) => used.has(a.id));
  if (mirror) doc.actors.forEach(mirrorBot);
  const each = styled ? stylesFor(doc.actors.length, style, rnd) : null; // rush-mixed-v1
  if (!mirror && styled) doc.actors.forEach((a, k) => styleBot(a, k, each[k])); // rush-style-v1
  if (dip) for (const a of doc.actors) for (const b of a.behaviors || []) if (b && b.kind === "replay" && b.live === 2 && b.hv !== 2) b.pose = "dip"; // rush-dip-v1
  const text = JSON.stringify(doc);
  return {
    ...scene,
    doc: typeof scene.doc === "string" ? text : doc,
    docBytes: Buffer.byteLength(text),
    sceneHash: `${scene.sceneHash || "scene"}${n === MADE ? "" : `-b${n}`}${mirror ? "-m" : ""}${styled || dip ? `-s${style}` : ""}${style === "mixed" && styled ? `-${each.map((s) => s[0]).join("")}` : ""}`,
  };
}

module.exports = { CODES, MADE, MAX, STYLES, TRADE_FIRST, isCard, clean, apply };
