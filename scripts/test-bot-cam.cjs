const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { transform, EDITS, HELPER } = require('../tools/patch-bot-cam.cjs');
const DIRS = ['app/site/next/js', 'app/site/_assets/r20261021-1/next/js'];
// git (core.autocrlf true) checks the bundles out with CRLF line ends; compare with LF like the patch writes them.
const read = (dir, name) => fs.readFileSync(path.join(__dirname, '..', dir, name), 'utf8').replace(/\r\n/g, '\n');
// The bundle before bot-cam-v1, rebuilt by undoing each edit (each must be there exactly once).
function unpatched(name, s) {
  for (const [a, b] of EDITS[name]) { assert.equal(s.split(b).length - 1, 1, `${name}: patched text missing: ${b.slice(0, 60)}`); s = s.replace(b, () => a); }
  return s;
}
for (const name of Object.keys(EDITS)) {
  test(`${name}: both copies carry the patch, and re-running it changes nothing`, () => {
    const s = read(DIRS[0], name);
    assert.equal(read(DIRS[1], name), s);
    assert.equal(transform(name, s), s);
    assert.equal(transform(name, unpatched(name, s)), s);
  });
  test(`${name}: the patched bundle still parses as a module`, t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aim-bot-cam-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const file = path.join(dir, name.replace(/\.js$/, '.mjs')); fs.writeFileSync(file, read(DIRS[0], name));
    const run = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
  });
}
test('the camera is drawn after the scene and before present(), from the snapshot taken in the same frame', () => {
  const s = read(DIRS[0], 'OkAdunfX.js');
  const snap = s.indexOf('r.__aimBotCamSnap={snap:ce,scn:Ds,'), draw = s.indexOf('__aimBotCamFrame(r);__aimRenderProbe.mark();r.present();');
  assert.ok(snap > 0 && draw > snap && s.lastIndexOf('function Ku(', draw) < snap, 'snapshot then draw, both inside the frame function');
  assert.ok(s.indexOf('r.render();', snap) < draw, 'after the main scene render');
});
test('the camera gets the scene on every drill, not only on VALORANT maps (ut is null on the blank arena)', () => {
  const s = read(DIRS[0], 'OkAdunfX.js');
  // Both are set together when a scenario loads; only Ds keeps the scene when the drill has no map.
  assert.ok(s.includes(',ut=F.environment.map?F:null,') && s.includes(',Ds=F,'), 'scene assignments as expected');
  assert.ok(!s.includes('scn:ut,'), 'must not read the map-only ut');
});

// The helper's pure parts, with stand-ins for the three.js classes it would use.
function helper() {
  const make = new Function('r0', 'fl', 'pl', 'td', 'localStorage', HELPER + '\nreturn { cfg: __aimBotCamCfg, lag: __aimBotCamLag, aim: __aimBotCamAim, pick: __aimBotCamPick, rank: __aimBotCamRank, on: __aimBotCamOn };');
  const store = new Map();
  const ls = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };
  return { ...make(null, null, null, null, ls), store };
}
// Player positions sampled at 128 Hz: x(t) for a run along x, standing at z = 0.
const history = (xAt, from, to) => { const h = []; for (let t = from; t <= to + 1e-9; t += 1 / 128) h.push({ t, x: xAt(t), y: 0, z: 0 }); return h; };

test('lag follows the rank like the game: Radiant 0.10 s, Diamond 0.143 s, Gold 0.185 s, Iron capped at 0.35 s', () => {
  const { lag } = helper();
  assert.equal(lag(1.1), 0.1);
  assert.ok(Math.abs(lag(2.8) - 0.1425) < 1e-9);
  assert.ok(Math.abs(lag(4.5) - 0.185) < 1e-9);
  assert.equal(lag(30), 0.35);
});
test('standing still: it aims right at you (head height for headshot ranks)', () => {
  const { aim, cfg } = helper();
  const a = aim(history(() => 2, 0, 1), 1, 1.1, cfg.head);
  assert.ok(Math.abs(a.x - 2) < 1e-9 && Math.abs(a.y - cfg.head) < 1e-9 && a.z === 0);
});
test('steady strafe: the lead keeps it close to you; a quick reversal puts its aim beside you', () => {
  const { aim, cfg } = helper();
  const v = 5.4, t = 1;
  const steady = aim(history((s) => v * s, 0, t), t, 1.1, cfg.body);
  assert.ok(Math.abs(steady.x - v * t) < cfg.half, `steady strafe aim ${steady.x.toFixed(3)} vs you ${v * t}`);
  // You strafed right until 0.95 s, then left: Radiant still aims where you were heading.
  const turn = 0.95, xAt = (s) => (s <= turn ? v * s : v * turn - v * (s - turn));
  const rev = aim(history(xAt, 0, t), t, 1.1, cfg.body);
  assert.ok(rev.x - xAt(t) > cfg.half, `after reversing, aim is ${(rev.x - xAt(t)).toFixed(3)} m to the side (body half-width ${cfg.half})`);
});
test('it watches the nearest live bot that shoots, and names its rank', () => {
  const { pick, rank } = helper();
  const scn = { actors: [{ id: 'a1', name: 'Holder 1', behaviors: [{ kind: 'shooter', aimErrorDeg: 1.1, difficulty: 'hard' }] }, { id: 'a2', name: 'Dot', behaviors: [] }] };
  const actor = (id, templateId, x, alive = true) => ({ id, templateId, alive, visible: true, position: { x, y: 0, z: -10 }, offset: { x: 0, y: 0, z: 0 } });
  const snap = { actors: [actor(1, 'a1', 8), actor(2, 'a1', 2, false), actor(3, 'a2', 0), actor(4, 'a1', 4)] };
  const b = pick(snap, scn, { x: 0, y: 0, z: 0 });
  assert.equal(b.id, 4);
  assert.deepEqual([b.name, b.err, b.head], ['Holder 1', 1.1, true]);
  assert.equal(rank(1.1), 'Radiant');
  assert.equal(rank(4.5), 'Gold');
  assert.equal(pick({ actors: [] }, scn, { x: 0, y: 0, z: 0 }), null);
});
test('on by default only in Radiant Ladder drills; F8 choice (stored) wins everywhere', () => {
  const h = helper();
  assert.equal(h.on({ meta: { name: 'RL 1.4 Holders - Radiant' } }), true);
  assert.equal(h.on({ meta: { name: 'SUNSET B RETAKE' } }), false);
  h.store.set('aim-bot-cam', '1');
  assert.equal(h.on({ meta: { name: 'SUNSET B RETAKE' } }), true);
  h.store.set('aim-bot-cam', '0');
  assert.equal(h.on({ meta: { name: 'RL 1.4 Holders - Radiant' } }), false);
});

test('outline strips fit the game\'s line geometry, which takes 6 numbers per segment (pairs), not 3 per point', () => {
  // Stand-in for the bundle's r0: like three.js LineSegmentsGeometry, setPositions(a) stores a as-is,
  // one segment per 6 numbers. The game's own guide line calls it with [0,0,0,0,0,-1] (one segment).
  class SegGeom { setPositions(a) { this.attributes = { instanceStart: { data: { array: Float32Array.from(a) } } }; } }
  class Mat { constructor(o) { Object.assign(this, o); } }
  class Line { constructor(g, m) { this.geometry = g; this.material = m; this.layers = { set() {} }; } }
  const make = new Function('r0', 'fl', 'pl', 'td', 'localStorage', HELPER + '\nreturn { strip: __aimBotCamStrip, set: __aimBotCamSetStrip };');
  const { strip, set } = make(SegGeom, Mat, Line, null, null);
  for (const n of [5, 17]) {
    const s = strip(n, 0xffffff, 1);
    const pts = Array.from({ length: n }, (_, i) => [i, i + 0.5, -i]);
    assert.doesNotThrow(() => set(s, pts), `strip of ${n} points`);
    const a = s.buf.array;
    assert.equal(a.length, (n - 1) * 6);
    assert.deepEqual(Array.from(a.slice(-6)), [n - 2, n - 1.5, -(n - 2), n - 1, n - 0.5, -(n - 1)]);
  }
});
