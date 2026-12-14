// rush-strafe-v1 (14 Dec 2026, user: a "Peeker" Bot style for Aim Rush that hunts you, and once it sees you fights like
// the Creator's Strafer with Unpredictable movement, 2.6 m wide, Run, occasional crouching only when fully stopped).
// Adds a "strafe" fight to the new Hunter (hunter-v2 in BiMsX6Xn.js), used only when replay.fights has "strafe" and
// replay.strafe is set (app/aim-rush-room.js, Bot style Peeker):
//  - aimH2Strafe: the Strafer's pattern (cb() in this file, aim-strafe-taps): with chance tap[0] a short tap of
//    tap[1]-tap[2] m on in the same direction (turning at the ends), otherwise a strafe across to the other side,
//    travel/2 from its spot; dwell s stopped at the end of each leg. Along one line across your view (fixed when the
//    fight starts) through the spot where it started fighting; a wall shortens the leg. Only while it sees you, and
//    not while crouched (a Strafer waits until it stands up).
//  - aimH2StrafeCrouch: replay.strafeCrouch { duration, interval } crouches only when fully stopped (studioCrouch
//    "still"). The new Hunter sets its own crouch every tick, so the Creator's actor crouch can't be used here.
// The Hunter's own steering brakes to a stop at the end of each leg (counter-strafe), and the shooter only fires when
// stopped, as for the Strafer. Other fights, Hunters without these settings and every other bot are unchanged.
//   node tools/patch-rush-strafe.cjs        patches both copies of BiMsX6Xn.js (safe to run twice)
const fs = require('fs'), path = require('path');
const HELPER = `/* rush-strafe-v1: the Hunter's "strafe" fight (tools/patch-rush-strafe.cjs) */
function aimH2Strafe(n,h,g,p,ux,uz,tick,i,rng,see,crouched){
 const c=n.strafe;if(!c||!c.travel||!c.speed||!c.dwell)return null;
 const R=(a,b)=>a+rng.next()*(b-a),half=c.travel[1]/2;
 if(h.sft!==h.ft){h.sft=h.ft;h.scx=p.x;h.scz=p.z;h.sax=-uz;h.saz=ux;h.sd=rng.next()<.5?-1:1;h.stg=null;h.su=tick;}
 if(h.stg!==null){const tx=h.scx+h.sax*h.stg,tz=h.scz+h.saz*h.stg;
  if(Math.hypot(tx-p.x,tz-p.z)<.12||tick>=h.sdl){h.stg=null;h.su=tick+Math.round(R(c.dwell[0],c.dwell[1])/i);return null;}
  return [tx,tz,h.scap];}
 if(tick<h.su||!see||crouched)return null;
 const cur=(p.x-h.scx)*h.sax+(p.z-h.scz)*h.saz;let to;
 if(c.tap&&rng.next()<c.tap[0]){let q=cur+h.sd*R(c.tap[1],c.tap[2]);if(Math.abs(q)>half){h.sd=-h.sd;q=cur+h.sd*R(c.tap[1],c.tap[2]);}to=Math.max(-half,Math.min(half,q));}
 else{if(Math.abs(cur)>.05)h.sd=-Math.sign(cur);to=h.sd*R(c.travel[0],c.travel[1])/2;}
 let tx=h.scx+h.sax*to,tz=h.scz+h.saz*to;
 for(let k=0;k<6&&!aimRushClear(g,p.x,p.z,tx,tz);k++){to=cur+(to-cur)*.6;tx=h.scx+h.sax*to;tz=h.scz+h.saz*to;}
 if(Math.abs(to-cur)<.25){h.sd=-h.sd;h.su=tick+Math.round(.15/i);return null;}
 h.stg=to;h.scap=R(c.speed[0],c.speed[1]);h.sdl=tick+Math.round(1.5/i);return [tx,tz,h.scap];
}
function aimH2StrafeCrouch(n,h,tick,i,still,rng){
 const c=n.strafeCrouch;if(!c||!c.duration||!c.interval)return false;
 const R=(a,b)=>a+rng.next()*(b-a);
 if(h.scft!==h.ft){h.scft=h.ft;h.scn=tick+Math.round(R(c.interval[0],c.interval[1])/i);h.scu=-1;}
 if(h.scu>=0){if(tick<h.scu)return true;h.scu=-1;h.scn=tick+Math.round(R(c.interval[0],c.interval[1])/i);return false;}
 if(tick>=h.scn&&still&&(h.stg===null||h.stg===void 0)){h.scu=tick+Math.round(R(c.duration[0],c.duration[1])/i);return true;}
 return false;
}
`;
const EDITS = {
  'BiMsX6Xn.js': [
    ['const AIM_H2_MEM=new Map();', HELPER + 'const AIM_H2_MEM=new Map();'],
    ['const shotAt=(shot||hit)&&s.see===1;',
      'if(h.fs==="strafe"){const q=aimH2Strafe(n,h,g,p,ux,uz,tick,i,rng,s.see===1,h.cr>.05);if(q){gx=q[0];gz=q[1];v=q[2];}}/* rush-strafe-v1 */const shotAt=(shot||hit)&&s.see===1;'],
    ['cw=fight&&h.fs==="crouch"&&still?1:0;',
      'cw=fight&&(h.fs==="crouch"||h.fs==="strafe"&&aimH2StrafeCrouch(n,h,tick,i,still,rng))&&still?1:0;'],
  ],
};
function transform(name, s) {
  if (s.includes('rush-strafe-v1')) return s;
  for (const [a, b] of EDITS[name]) { const n = s.split(a).length - 1; if (n !== 1) throw new Error(`${name}: expected 1 match, got ${n}: ${a.slice(0, 70)}`); s = s.replace(a, () => b); }
  return s;
}
module.exports = { transform, EDITS, HELPER };
if (require.main === module) for (const dir of ['app/site/next/js', 'app/site/_assets/r20261021-1/next/js']) for (const name of Object.keys(EDITS)) {
  const p = path.join(__dirname, '..', dir, name), s = fs.readFileSync(p, 'utf8'), out = transform(name, s);
  if (out === s) { console.log('already patched', p); continue; }
  fs.writeFileSync(p, out); console.log('patched', p);
}
