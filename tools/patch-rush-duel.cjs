// rush-duel-v1 (14 Dec 2026, user: "make them as deadly as original but moving like humans"). The Aim Rush Bot styles
// (app/aim-rush-room.js) give their new Hunters replay.duelHold 1. Such a Hunter still peeks like a person (wide swing,
// jiggle, delay, crouch / jump peek, re-peek, push), but once it is fighting it shoots like the Original card's bot:
//  - while it can see you it stays and shoots; its fight time (0.8-2.2 s) only sends it back to re-peek / out to push
//    once you have broken line of sight (a shot at it still can, after it has traded: rush-trade-v1);
//  - a jump peek lands and then shoots from its feet (a bot in the air can't fire).
// Without duelHold (Gauntlet, your own Creator drills) nothing changes. Needs rush-trade-v1 (tools/patch-rush-trade.cjs)
// applied first.
//   node tools/patch-rush-duel.cjs        patches both copies of BiMsX6Xn.js (safe to run twice)
const fs = require('fs'), path = require('path');
const HELPER = `/* rush-duel-v1: a duelHold Hunter keeps fighting while it sees you (tools/patch-rush-duel.cjs) */
function aimH2Stay(n,s){return n.duelHold>0&&s.see===1}
`;
const EDITS = {
  'BiMsX6Xn.js': [
    ['const AIM_H2_MEM=new Map();', HELPER + 'const AIM_H2_MEM=new Map();'],
    ['if(h.af==="push"&&h.seen>h.fdur){h.ph="push";}', 'if(h.af==="push"&&h.seen>h.fdur&&!aimH2Stay(n,s)){h.ph="push";}'],
    ['else if(h.af==="repeek"&&(h.seen>h.fdur||shotAt&&rng.next()<.5+.5*chaos&&aimH2Traded(n,e,tick,i)))goBack();',
      'else if(h.af==="repeek"&&(h.seen>h.fdur&&!aimH2Stay(n,s)||shotAt&&rng.next()<.5+.5*chaos&&aimH2Traded(n,e,tick,i)))goBack();'],
    ['h.fs=h.mv==="crouch"?"crouch":h.mv==="jump"?"jump":fs[', 'h.fs=h.mv==="crouch"?"crouch":h.mv==="jump"&&!(n.duelHold>0)?"jump":fs['],
  ],
};
function transform(name, s) {
  if (s.includes('rush-duel-v1')) return s;
  for (const [a, b] of EDITS[name]) { const n = s.split(a).length - 1; if (n !== 1) throw new Error(`${name}: expected 1 match, got ${n}: ${a.slice(0, 70)}`); s = s.replace(a, () => b); }
  return s;
}
module.exports = { transform, EDITS, HELPER };
if (require.main === module) for (const dir of ['app/site/next/js', 'app/site/_assets/r20261021-1/next/js']) for (const name of Object.keys(EDITS)) {
  const p = path.join(__dirname, '..', dir, name), s = fs.readFileSync(p, 'utf8'), out = transform(name, s);
  if (out === s) { console.log('already patched', p); continue; }
  fs.writeFileSync(p, out); console.log('patched', p);
}
