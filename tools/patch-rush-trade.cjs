// rush-trade-v1 (14 Dec 2026, user: "radiant rank seems not shooting properly" on the Aim Rush Bot styles).
// The new Hunter (hunter-v2 in BiMsX6Xn.js) with "Falls back, re-peeks" runs back into cover as soon as you shoot at
// it (chance .5 + .5 x chaos: 80% on Human, 100% on Aggressive), even when you miss. That is quicker than its
// reaction (Radiant 0.17-0.23 s), so it left most fights without a single shot.
// With replay.tradeFirst (seconds; set only by the Aim Rush Bot styles, app/aim-rush-room.js) a shot sends it back
// only once it has traded: its shooter has reacted (shooter readyTick) and has had tradeFirst seconds to fire.
// Without tradeFirst (Gauntlet, your own Creator drills) or with no shooter (rank Off) nothing changes. The fight's
// own time limit (seen > fdur) still ends the peek as before.
//   node tools/patch-rush-trade.cjs        patches both copies of BiMsX6Xn.js (safe to run twice)
const fs = require('fs'), path = require('path');
const HELPER = `/* rush-trade-v1: may a shot send this re-peek Hunter back yet? (tools/patch-rush-trade.cjs) */
function aimH2Traded(n,e,tick,i){const f=n.tradeFirst;if(!(f>0))return true;const st=e.behavior&&e.behavior.shooter;if(!st)return true;if(!(st.readyTick>=0))return false;return tick>=st.readyTick+Math.round(f/i)}
`;
const EDITS = {
  'BiMsX6Xn.js': [
    ['const AIM_H2_MEM=new Map();', HELPER + 'const AIM_H2_MEM=new Map();'],
    ['else if(h.af==="repeek"&&(h.seen>h.fdur||shotAt&&rng.next()<.5+.5*chaos))goBack();',
      'else if(h.af==="repeek"&&(h.seen>h.fdur||shotAt&&rng.next()<.5+.5*chaos&&aimH2Traded(n,e,tick,i)))goBack();'],
  ],
};
function transform(name, s) {
  if (s.includes('rush-trade-v1')) return s;
  for (const [a, b] of EDITS[name]) { const n = s.split(a).length - 1; if (n !== 1) throw new Error(`${name}: expected 1 match, got ${n}: ${a.slice(0, 70)}`); s = s.replace(a, () => b); }
  return s;
}
module.exports = { transform, EDITS, HELPER };
if (require.main === module) for (const dir of ['app/site/next/js', 'app/site/_assets/r20261021-1/next/js']) for (const name of Object.keys(EDITS)) {
  const p = path.join(__dirname, '..', dir, name), s = fs.readFileSync(p, 'utf8'), out = transform(name, s);
  if (out === s) { console.log('already patched', p); continue; }
  fs.writeFileSync(p, out); console.log('patched', p);
}
