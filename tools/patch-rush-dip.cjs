// rush-dip-v1 (14 Dec 2026, user: a Bot style like Original, "but add a half crouch when they're fighting: sometimes
// a half crouch that lasts 0.4 seconds and sometimes a full crouch that lasts 1 second", named "Original bot with
// crouch"). Adds pose "dip" to the old Hunter's pose code (rush-pose-v1 in aimRushUpdate, BiMsX6Xn.js): while it
// fights standing still it stands 0.8-2 s, then crouches half way (0.4 s) or all the way (1 s, 45% of the time),
// then stands again. Moving (or no longer fighting) stands it up at once. The crouch goes down and up at the game's
// usual 0.15 s; half way lowers its head and eyes half as much (studioCrouch amount 0.5). Used only when the scene
// sets replay.pose "dip" (app/aim-rush-room.js, Bot style "Original bot with crouch"); poses crouch / jump / random
// are unchanged.
//   node tools/patch-rush-dip.cjs        patches both copies of BiMsX6Xn.js (safe to run twice)
const fs = require('fs'), path = require('path');
const DIP = { half: { depth: 0.5, secs: 0.4 }, full: { depth: 1, secs: 1 }, fullChance: 0.45, gap: [0.8, 2], first: [0.3, 1] };
const HELPER = `/* rush-dip-v1: the Original bot's half / full crouches while it fights (tools/patch-rush-dip.cjs) */
function aimRushDip(s,tick,i,rng,active){
 const R=(a,b)=>a+rng.next()*(b-a);
 if(s.dpU>tick&&active)return s.dpA;
 if(s.dpU>=0&&s.dpU<=tick){s.dpU=-1;s.dpN=tick+Math.round(R(${DIP.gap[0]},${DIP.gap[1]})/i);}
 if(!active){s.dpU=-1;if(!(s.dpN>tick))s.dpN=tick+Math.round(R(${DIP.first[0]},${DIP.first[1]})/i);return 0;}
 if(s.dpN===void 0)s.dpN=tick+Math.round(R(${DIP.first[0]},${DIP.first[1]})/i);
 if(tick>=s.dpN){const full=rng.next()<${DIP.fullChance};s.dpA=full?${DIP.full.depth}:${DIP.half.depth};s.dpU=tick+Math.round((full?${DIP.full.secs}:${DIP.half.secs})/i);return s.dpA;}
 return 0;
}
`;
const EDITS = {
  'BiMsX6Xn.js': [
    ['function aimRushUpdate(', HELPER + 'function aimRushUpdate('],
    ['want=s.pf&&fighting&&s.pp==="crouch"&&still?1:0,',
      'want=s.pf&&fighting&&s.pp==="crouch"&&still?1:s.pp==="dip"?aimRushDip(s,tick,i,e.rng,!!(s.pf&&fighting&&still)):0,'],
  ],
};
function transform(name, s) {
  if (s.includes('rush-dip-v1')) return s;
  for (const [a, b] of EDITS[name]) { const n = s.split(a).length - 1; if (n !== 1) throw new Error(`${name}: expected 1 match, got ${n}: ${a.slice(0, 70)}`); s = s.replace(a, () => b); }
  return s;
}
module.exports = { transform, EDITS, HELPER, DIP };
if (require.main === module) for (const dir of ['app/site/next/js', 'app/site/_assets/r20261021-1/next/js']) for (const name of Object.keys(EDITS)) {
  const p = path.join(__dirname, '..', dir, name), s = fs.readFileSync(p, 'utf8'), out = transform(name, s);
  if (out === s) { console.log('already patched', p); continue; }
  fs.writeFileSync(p, out); console.log('patched', p);
}
