// bot-cam-v1 (13 Dec 2026): a small camera in the top-right corner of a round that shows what the nearest live bot
// sees and where it is aiming, so you can watch why a high-rank bot hits you and when your movement makes it miss.
// - The camera sits at the bot's eyes and looks at its AIM POINT, worked out the way the game decides a bot's hit
//   (move-dodge-v1 / aim-lag-v1 / bot-lead-v1 in CnrSARj_.js __aimMoveDodge): where you were `lag` seconds ago, plus
//   lead (0.85) x your velocity then x lag, with lag from the bot's rank (aimErrorDeg: Radiant 0.10 s ... Iron 0.35 s).
//   The red cross in the middle of the camera is therefore where the bot is aiming; the green outline is you right
//   now, drawn with the hit sizes the game uses (body half-width 0.28 m, head 0.12 m). Cross inside the outline = it
//   hits; cross beside it (after a quick A-D reversal) = it misses.
// - Only that camera draws the outline (layer 7); your own view never shows it. Walls hide the outline like they hide
//   you, so the camera also shows when the bot can't see you.
// - Drawn into the game's offscreen frame before present() (the game redirects the default framebuffer there), as a
//   second render of the scene in a scissored viewport; a page element adds the frame, label and cross.
// - The frame loop hands over the scene as Ds, which is set for every drill. (Its neighbour ut is null on drills with
//   no VALORANT map, such as the blank arena, which is why the first version never showed there.)
// - F8 turns it on or off in any drill (remembered). Untouched, it is on only in the Radiant Ladder drills ("RL x.y").
//   It only shows how the bot aims and never helps your own shots, so runs stay ranked.
//   node tools/patch-bot-cam.cjs        patches both copies of OkAdunfX.js (safe to run twice)
const fs = require('fs'), path = require('path');
const HELPER = String.raw`/* bot-cam-v1 */const __aimBotCamCfg={lagBase:.1,lagPerDeg:.025,lagMin:.05,lagMax:.35,lead:.85,vWin:4/128,keep:1.5,head:1.6,body:1.2,eye:1.6,fov:24,near:.3,ahead:.25,width:.26,margin:16,layer:7,half:.28,headR:.12,ranks:[[9,"Iron"],[7,"Bronze"],[5.5,"Silver"],[4.5,"Gold"],[3.5,"Platinum"],[2.8,"Diamond"],[2.2,"Ascendant"],[1.6,"Immortal"],[1.1,"Radiant"]]};
function __aimBotCamLag(err){const c=__aimBotCamCfg,e=typeof err=="number"?err:2.8;return Math.min(c.lagMax,Math.max(c.lagMin,c.lagBase+(e-1.1)*c.lagPerDeg))}
function __aimBotCamAt(h,t){if(!h.length)return null;if(t<=h[0].t)return h[0];const z=h[h.length-1];if(t>=z.t)return z;for(let i=h.length-1;i>0;i--){const a=h[i-1],b=h[i];if(a.t<=t&&t<=b.t){const f=b.t>a.t?(t-a.t)/(b.t-a.t):0;return{t,x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,z:a.z+(b.z-a.z)*f}}}return z}
function __aimBotCamAim(h,t,err,zoneY){const c=__aimBotCamCfg,lag=__aimBotCamLag(err),p=__aimBotCamAt(h,t-lag),q=__aimBotCamAt(h,t-lag-c.vWin);if(!p)return null;const k=c.lead*lag/c.vWin;return{x:p.x+(p.x-q.x)*k,y:p.y+zoneY+(p.y-q.y)*k,z:p.z+(p.z-q.z)*k,lag}}
function __aimBotCamRank(err){let best=null;for(const r of __aimBotCamCfg.ranks)if(!best||Math.abs(r[0]-err)<Math.abs(best[0]-err))best=r;return best?best[1]:""}
function __aimBotCamPick(snap,scn,P){let best=null,bd=1/0;for(const a of snap&&snap.actors||[]){if(!a.alive||a.visible===!1)continue;const tpl=(scn&&scn.actors||[]).find(x=>x.id===a.templateId),sh=tpl&&tpl.behaviors.find(b=>b&&b.kind==="shooter");if(!sh)continue;const x=a.position.x+(a.offset?a.offset.x:0),y=a.position.y+(a.offset?a.offset.y:0),z=a.position.z+(a.offset?a.offset.z:0),d=Math.hypot(x-P.x,z-P.z);if(d<bd)bd=d,best={id:a.id,name:tpl.name||"Bot",err:sh.aimErrorDeg,head:sh.difficulty==="hard",x,y,z}}return best}
function __aimBotCamOn(scn){let v=null;try{v=localStorage.getItem("aim-bot-cam")}catch{}return v===null?/^RL \d+\.\d+ /.test(scn&&scn.meta&&scn.meta.name||""):v==="1"}
function __aimBotCamKey(){if(globalThis.__aimBotCamKeyOn)return;globalThis.__aimBotCamKeyOn=!0;window.addEventListener("keydown",e=>{if(e.code!=="F8"||e.repeat)return;e.preventDefault();const on=!__aimBotCamOn(globalThis.__aimBotCamScn);try{localStorage.setItem("aim-bot-cam",on?"1":"0")}catch{}},!0)}
function __aimBotCamStrip(n,color,opacity){const g=new r0;g.setPositions(new Array((n-1)*6).fill(0));const m=new fl({color,linewidth:2,worldUnits:!1,transparent:!0,opacity,toneMapped:!1}),l=new pl(g,m);l.layers.set(__aimBotCamCfg.layer),l.frustumCulled=!1,l.renderOrder=999;return{line:l,mat:m,buf:g.attributes.instanceStart.data,n}}
function __aimBotCamSetStrip(s,pts){const a=s.buf.array;for(let i=0;i<s.n-1;i++){const p=pts[i],q=pts[i+1];a.set([p[0],p[1],p[2],q[0],q[1],q[2]],i*6)}s.buf.needsUpdate=!0}
function __aimBotCamInit(r){const cam=r.camera.clone(!1);cam.layers.enable(__aimBotCamCfg.layer);const group=new td;group.name="aim-bot-cam-you";const body=__aimBotCamStrip(5,4521864,.95),head=__aimBotCamStrip(17,16766720,.95);group.add(body.line,head.line);r.scene.add(group);const el=document.createElement("div");el.className="aim-bot-cam";el.style.cssText="position:fixed;display:none;pointer-events:none;z-index:2147483000;box-sizing:border-box;border:2px solid #ff4655;border-radius:4px;font:600 11px/16px system-ui,sans-serif;color:#fff;text-shadow:0 1px 2px #000";el.innerHTML='<div data-l style="position:absolute;left:0;top:0;padding:1px 6px;background:#ff4655cc;border-bottom-right-radius:4px"></div><div style="position:absolute;left:50%;top:50%;width:14px;height:2px;margin:-1px 0 0 -7px;background:#ff2a3a"></div><div style="position:absolute;left:50%;top:50%;width:2px;height:14px;margin:-7px 0 0 -1px;background:#ff2a3a"></div><div data-f style="position:absolute;left:6px;bottom:3px;opacity:.85"></div>';document.body.appendChild(el);__aimBotCamKey();return{cam,group,body,head,el,label:el.querySelector("[data-l]"),foot:el.querySelector("[data-f]"),hist:[],size:{x:0,y:0,set(x,y){this.x=x;this.y=y;return this}},vp:{copy(v){this.x=v.x;this.y=v.y;this.z=v.z;this.w=v.w;return this}},sc:{copy(v){this.x=v.x;this.y=v.y;this.z=v.z;this.w=v.w;return this}}}}
function __aimBotCamFrame(r){try{const st=r.__aimBotCamSnap;r.__aimBotCamSnap=null;if(!st)return;const S=r.__aimBotCam??=__aimBotCamInit(r),P=st.snap&&st.snap.player&&st.snap.player.position;globalThis.__aimBotCamScn=st.scn;S.group.visible=!1;if(P){const h=S.hist;h.length&&st.t<h[h.length-1].t&&(h.length=0);h.push({t:st.t,x:P.x,y:P.y,z:P.z});while(h.length>2&&h[1].t<st.t-__aimBotCamCfg.keep)h.shift()}
const bot=st.running&&P&&__aimBotCamOn(st.scn)?__aimBotCamPick(st.snap,st.scn,P):null,c=__aimBotCamCfg,aim=bot&&__aimBotCamAim(S.hist,st.t,bot.err,bot.head?c.head:c.body);if(!bot||!aim){S.el.style.display="none";return}
const R=r.renderer;R.getSize(S.size);const W=S.size.x,H=S.size.y;if(!(W>0&&H>0))return;const w=Math.round(W*c.width),hh=Math.round(w*9/16),x=W-w-c.margin,y=H-hh-c.margin;
const ex=bot.x,ey=bot.y+c.eye,ez=bot.z,dx=aim.x-ex,dy=aim.y-ey,dz=aim.z-ez,dl=Math.hypot(dx,dy,dz)||1,cam=S.cam;cam.fov=c.fov,cam.near=c.near,cam.aspect=w/hh,cam.updateProjectionMatrix(),cam.position.set(ex+dx/dl*c.ahead,ey+dy/dl*c.ahead,ez+dz/dl*c.ahead),cam.lookAt(aim.x,aim.y,aim.z),cam.updateMatrixWorld();
const sx=P.z-bot.z,sz=-(P.x-bot.x),sl=Math.hypot(sx,sz)||1,ux=sx/sl*c.half,uz=sz/sl*c.half,b0=P.y+.1,b1=P.y+1.45;__aimBotCamSetStrip(S.body,[[P.x-ux,b0,P.z-uz],[P.x+ux,b0,P.z+uz],[P.x+ux,b1,P.z+uz],[P.x-ux,b1,P.z-uz],[P.x-ux,b0,P.z-uz]]);const hp=[];for(let i=0;i<17;i++){const a=i/16*Math.PI*2,k=Math.cos(a)*c.headR/c.half;hp.push([P.x+ux*k,P.y+c.head+Math.sin(a)*c.headR,P.z+uz*k])}__aimBotCamSetStrip(S.head,hp);S.body.mat.resolution.set(w,hh),S.head.mat.resolution.set(w,hh),S.group.visible=!0;
const tgt=R.getRenderTarget(),ac=R.autoClear,sct=R.getScissorTest();R.getViewport(S.vp),R.getScissor(S.sc);try{R.setRenderTarget(null),R.autoClear=!1,R.setScissorTest(!0),R.setScissor(x,y,w,hh),R.setViewport(x,y,w,hh),R.clear(!0,!0,!1),R.render(r.scene,cam)}finally{S.group.visible=!1,R.setViewport(S.vp.x,S.vp.y,S.vp.z,S.vp.w),R.setScissor(S.sc.x,S.sc.y,S.sc.z,S.sc.w),R.setScissorTest(sct),R.autoClear=ac,R.setRenderTarget(tgt)}
const rc=R.domElement.getBoundingClientRect(),fx=rc.width/W,fy=rc.height/H;Object.assign(S.el.style,{display:"block",left:rc.left+x*fx+"px",top:rc.top+(H-y-hh)*fy+"px",width:w*fx+"px",height:hh*fy+"px"});const lt="BOT CAM · "+bot.name+" · "+__aimBotCamRank(bot.err);S.label.textContent!==lt&&(S.label.textContent=lt);const ft="+ = its aim ("+Math.round(aim.lag*1e3)+" ms behind you) · green = you · F8 hides";S.foot.textContent!==ft&&(S.foot.textContent=ft)}catch(e){r.__aimBotCamErr||(r.__aimBotCamErr=!0,console.warn("bot-cam-v1:",e))}}
`;
const EDITS = {
  'OkAdunfX.js': [
    ['function __aimGuideLine(){', HELPER + 'function __aimGuideLine(){'],
    ['/* next-bot-xray-v1 */$?.__aimXray?.(', '/* bot-cam-v1 */r.__aimBotCamSnap={snap:ce,scn:Ds,t:(ce.tick+fe)*ve,running:t.phase.current==="running"};/* next-bot-xray-v1 */$?.__aimXray?.('],
    ['h.render(r.renderer);__aimRenderProbe.mark();r.present();', 'h.render(r.renderer);/* bot-cam-v1 */__aimBotCamFrame(r);__aimRenderProbe.mark();r.present();'],
  ],
};
function transform(name, s) {
  if (s.includes('bot-cam-v1')) return s;
  for (const [a, b] of EDITS[name]) { const n = s.split(a).length - 1; if (n !== 1) throw new Error(`${name}: expected 1 match, got ${n}: ${a.slice(0, 70)}`); s = s.replace(a, () => b); }
  return s;
}
module.exports = { transform, EDITS, HELPER };
if (require.main === module) for (const dir of ['app/site/next/js', 'app/site/_assets/r20261021-1/next/js']) for (const name of Object.keys(EDITS)) {
  const p = path.join(__dirname, '..', dir, name), s = fs.readFileSync(p, 'utf8'), out = transform(name, s);
  if (out === s) { console.log('already patched', p); continue; }
  fs.writeFileSync(p, out); console.log('patched', p);
}
