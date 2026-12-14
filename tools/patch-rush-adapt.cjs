// rush-adapt-v1 (14 Dec 2026, user: "build the adaptive bot ... as another bot style"). Adaptive new Hunters
// (replay.adapt 1, set by the Aim Rush Bot style Adaptive in app/aim-rush-room.js) learn what works against you:
//  - All the Hunters of a map (n.gridKey) share one memory for the app session (AIM_H2_LEARN, also on
//    globalThis.__aimH2Learn to look at in DevTools).
//  - Each peek is an episode: opened when it plans (aimH2Plan), scored when it falls back alive (goBack) or when it
//    shows up again after dying (a new plan state on respawn). Reward: hurt you and lived +1, traded +0.3, died
//    without hurting you -1, peeked for nothing -0.2. "Hurt you" = your HP dropped while this bot was fighting and
//    could see you (an HP refill on a kill doesn't count). A peek still open when the round restarts (the tick went
//    back: you died) is scored as lived.
//  - The peek type (moves), what it does after (after) and how it fights (fights) are picked by score: mostly the
//    best so far (with a random nudge that shrinks as it gets sure), 15% fully random, never the same peek twice
//    in a row; every new result makes older ones count 3% less, so it follows you when you change.
//  - Its own way in (no "ways in" set) bends toward the side you are not aiming at, 3 times out of 4.
// Hunters without replay.adapt are unchanged.
//   node tools/patch-rush-adapt.cjs        patches both copies of BiMsX6Xn.js (safe to run twice)
const fs = require('fs'), path = require('path');
const HELPER = `/* rush-adapt-v1: Adaptive Hunters learn what works against you (tools/patch-rush-adapt.cjs) */
const AIM_H2_LEARN=new Map();globalThis.__aimH2Learn=AIM_H2_LEARN;
function aimH2Learner(n){const k=String(n.gridKey||"_");let L=AIM_H2_LEARN.get(k);if(!L){L={stats:{mv:{},af:{},fs:{}},open:new Map(),eps:0};AIM_H2_LEARN.set(k,L);}return L}
function aimH2Pick(n,cat,opts,rng,avoid){
 const S=aimH2Learner(n).stats[cat];let c=opts;
 if(avoid!=null&&c.length>1){const f=c.filter((o)=>o!==avoid);if(f.length)c=f;}
 if(rng.next()<.15)return c[Math.min(c.length-1,Math.floor(rng.next()*c.length))];
 let best=c[0],bv=-1e9;
 for(const o of c){const st=S[o],nn=st?st.n:0,v=(st?st.s/(st.n+2):0)+(rng.next()-.5)*1.2/Math.sqrt(nn+1);if(v>bv){bv=v;best=o;}}
 return best;
}
function aimH2LearnOpen(n,e,h,me,tick){const L=aimH2Learner(n),id=String(n.hid);if(L.open.has(id))aimH2LearnClose(n,e,false,tick);L.open.set(id,{h,mv:h.mv,af:h.af,hp:me.health??1e9,dealt:0,tk:tick});}
function aimH2LearnTick(n,e,me,see){const ep=aimH2Learner(n).open.get(String(n.hid));if(!ep)return;const hp=me.health??1e9;if(see&&hp<ep.hp)ep.dealt=1;ep.hp=hp;}
function aimH2LearnClose(n,e,died,tick){
 const L=aimH2Learner(n),id=String(n.hid),ep=L.open.get(id);if(!ep)return;L.open.delete(id);
 if(tick<ep.tk)died=false;
 const r=ep.dealt?(died?.3:1):(died?-1:-.2);L.eps++;
 for(const [cat,o] of [["mv",ep.mv],["af",ep.af],["fs",ep.h&&ep.h.fs]]){
  if(!o)continue;const S=L.stats[cat];for(const k in S){S[k].n*=.97;S[k].s*=.97;}
  const st=S[o]||(S[o]={n:0,s:0});st.n+=1;st.s+=r;
 }
}
function aimH2Side(n,me,p,tx,tz,L,o,rng){
 if(!n.adapt||!me||!me.position||rng.next()>=.75)return o;
 const P=me.position,qx=(tz-p.z)/L,qz=-(tx-p.x)/L,mx=(p.x+tx)/2,mz=(p.z+tz)/2,fx=-Math.sin(me.yaw||0),fz=-Math.cos(me.yaw||0),a=Math.abs(o)||1;
 const cosTo=(x,z)=>{const dx=x-P.x,dz=z-P.z,d=Math.hypot(dx,dz)||1;return (fx*dx+fz*dz)/d};
 return cosTo(mx+qx*a,mz+qz*a)<=cosTo(mx-qx*a,mz-qz*a)?a:-a;
}
`;
const EDITS = {
  'BiMsX6Xn.js': [
    ['const AIM_H2_MEM=new Map();', HELPER + 'const AIM_H2_MEM=new Map();'],
    ['const af=pick(after),combo=di+"|"+vi+"|"+mv+"|"+af;',
      'let af=pick(after);if(n.adapt){mv=aimH2Pick(n,"mv",moves,rng,h.lastMove);af=aimH2Pick(n,"af",after,rng,null);}/* rush-adapt-v1 */const combo=di+"|"+vi+"|"+mv+"|"+af;'],
    ['h.di=best.di;h.mv=best.mv;h.af=best.af;h.lastDot=best.di;h.lastMove=best.mv;',
      'h.di=best.di;h.mv=best.mv;h.af=best.af;h.lastDot=best.di;h.lastMove=best.mv;if(n.adapt)aimH2LearnOpen(n,e,h,me,t.tick);/* rush-adapt-v1 */'],
    ['o=(rng.next()*2-1)*(1+3*chaos)', 'o=aimH2Side(n,me,p,tx,tz,L,(rng.next()*2-1)*(1+3*chaos),rng)'],
    ['fs[Math.min(fs.length-1,Math.floor(rng.next()*fs.length))];h.ad=0;',
      '(n.adapt?aimH2Pick(n,"fs",fs,rng,null):fs[Math.min(fs.length-1,Math.floor(rng.next()*fs.length))]);h.ad=0;'],
    ['if(s.see===1){h.seen+=i;h.blind=0;}else h.blind+=i;',
      'if(s.see===1){h.seen+=i;h.blind=0;}else h.blind+=i;if(n.adapt)aimH2LearnTick(n,e,me,s.see===1);/* rush-adapt-v1 */'],
    ['const goBack=()=>{', 'const goBack=()=>{if(n.adapt)aimH2LearnClose(n,e,false,tick);/* rush-adapt-v1 */'],
    ['if(!h){h=s.h={hp:e.health,', 'if(!h&&n.adapt)aimH2LearnClose(n,e,true,tick);/* rush-adapt-v1: shows up again = the last peek died */if(!h){h=s.h={hp:e.health,'],
  ],
};
function transform(name, s) {
  if (s.includes('rush-adapt-v1')) return s;
  for (const [a, b] of EDITS[name]) { const n = s.split(a).length - 1; if (n !== 1) throw new Error(`${name}: expected 1 match, got ${n}: ${a.slice(0, 70)}`); s = s.replace(a, () => b); }
  return s;
}
module.exports = { transform, EDITS, HELPER };
if (require.main === module) for (const dir of ['app/site/next/js', 'app/site/_assets/r20261021-1/next/js']) for (const name of Object.keys(EDITS)) {
  const p = path.join(__dirname, '..', dir, name), s = fs.readFileSync(p, 'utf8'), out = transform(name, s);
  if (out === s) { console.log('already patched', p); continue; }
  fs.writeFileSync(p, out); console.log('patched', p);
}
