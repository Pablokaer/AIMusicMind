/* Map editor: plan view (drag corners, walls, fixtures, displays) + wall elevation (levels and sections). */
(function(){
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const r2=v=>Math.round(v*100)/100, fm=v=>r2(v).toFixed(2);
const plan=$('plan'),elev=$('elev'),insp=$('insp');
const E=SM.editor={id:null,name:'',L:null,dirty:false,sel:null,disp:null,undo:[],redo:[],snap:true,vw:null,opened:false};

/* ---------- history ---------- */
const snapshot=()=>JSON.stringify(E.L);
function pushUndo(s){E.undo.push(s||snapshot());if(E.undo.length>60)E.undo.shift();E.redo=[]}
function changed(){E.dirty=true;status();drawAll()}
function change(fn){pushUndo();fn();changed()}
function undo(){if(!E.undo.length)return;E.redo.push(snapshot());E.L=JSON.parse(E.undo.pop());validateSel();changed()}
function redo(){if(!E.redo.length)return;E.undo.push(snapshot());E.L=JSON.parse(E.redo.pop());validateSel();changed()}
function validateSel(){const s=E.sel;if(!s)return;const L=E.L;
  const ok={v:()=>L.outline.some(v=>v.id===s.id),e:()=>L.outline.some(v=>v.id===s.id),f:()=>L.fixtures.some(f=>f.id===s.id),w:()=>L.walls.some(w=>w.id===s.id),
    d:()=>L.displays.some(d=>d.id===s.id),sec:()=>!!findSec(s.did,s.id),en:()=>(L.entrances||[]).some(x=>x.id===s.id)}[s.t];
  if(!ok||!ok())E.sel=null;if(E.disp&&!L.displays.some(d=>d.id===E.disp))E.disp=null}
const disp=id=>E.L.displays.find(d=>d.id===id);
function findSec(did,sid){const d=disp(did);if(!d)return null;for(let li=0;li<d.levels.length;li++){const s=d.levels[li].sections.find(x=>x.id===sid);if(s)return {d,li,s}}return null}

/* ---------- maps ---------- */
function openMap(id,name,layout,unsaved){E.id=id;E.name=name;E.L=SM.clone(layout);if(!E.L.entrances)E.L.entrances=[];E.dirty=!!unsaved;E.sel=null;E.disp=null;E.undo=[];E.redo=[];E.vw=null;E.userView=false;drawAll();fillMaps();status()}
function fillMaps(){const st=SM.store,sel=$('mapSel');const ids=Object.keys(st.maps).sort((a,b)=>st.maps[b].updated-st.maps[a].updated);
  let h=ids.map(id=>`<option value="${esc(id)}"${id===E.id?' selected':''}>${esc(st.maps[id].name)}${st.live===id?' — live':''}</option>`).join('');
  if(E.id&&!st.maps[E.id])h=`<option value="${esc(E.id)}" selected>${esc(E.name)} (not saved)</option>`+h;
  sel.innerHTML=h;$('mapName').value=E.name;
  const live=st.live===E.id&&!E.dirty;$('btnLive').textContent=st.live===E.id?(E.dirty?'Save and update live map':'This is the live map'):'Use in store finder';$('btnLive').disabled=live}
function status(){const st=SM.store;const where='Saved on the shop server';
  $('edStatus').textContent=E.dirty?'Unsaved changes':(st.maps[E.id]?where:'Not saved yet');$('edStatus').className='ed-status'+(E.dirty?' dirty':'');
  $('btnSave').disabled=!E.dirty&&!!st.maps[E.id];$('btnUndo').disabled=!E.undo.length;$('btnRedo').disabled=!E.redo.length;fillMaps()}
let confirmFn=null;
function ask(msg,yes,label){$('askMsg').textContent=msg;$('askYes').textContent=label||'Discard changes';$('ask').hidden=false;confirmFn=yes}
$('askYes').onclick=()=>{$('ask').hidden=true;const f=confirmFn;confirmFn=null;f&&f()};
$('askNo').onclick=()=>{$('ask').hidden=true;confirmFn=null};
const guard=fn=>E.dirty?ask('You have unsaved changes to “'+E.name+'”.',fn):fn();
$('mapSel').onchange=e=>{const id=e.target.value;if(id===E.id)return;const m=SM.store.maps[id];guard(()=>{if(m)openMap(id,m.name,m.layout)});fillMaps()};
$('mapName').oninput=e=>{E.name=e.target.value||'Untitled map';E.dirty=true;status()};
$('btnNew').onclick=()=>guard(()=>openMap(SM.uid('map-'),'New store',SM.blankLayout(),true));
$('btnTpl').onclick=()=>guard(()=>openMap(SM.uid('map-'),'Copy of current store',SM.defaultLayout(),true));
$('btnDup').onclick=()=>openMap(SM.uid('map-'),'Copy of '+E.name,E.L,true);
$('btnDel').onclick=()=>{if(!SM.store.maps[E.id]){guard(openDefault);return}
  ask('Delete “'+E.name+'” for everyone? This cannot be undone.',async()=>{try{await SM.store.remove(E.id)}catch(e){toast('Could not delete: '+(e.message||e.code||'error'))}openDefault()},'Delete map')};
async function save(){if(!SM.store.code()){toast('Enter the staff code at the top to save');document.getElementById('staffCode').focus();return}try{await SM.store.save(E.id,E.name,E.L);E.dirty=false;status();toast('Map saved')}catch(e){toast(e&&e.status===401?'The staff code is wrong or has changed. Unlock again to save.':'Could not save: '+((e&&e.message)||'error'))}}
$('btnSave').onclick=save;
$('btnLive').onclick=async()=>{await save();if(E.dirty)return;try{await SM.store.setLive(E.id);toast('The store finder now uses “'+E.name+'”');status()}catch(e){toast('Could not set the live map')}};
$('btnPreview').onclick=()=>SM.app.preview(E.L,E.name);
$('btnUndo').onclick=undo;$('btnRedo').onclick=redo;
$('snap').onchange=e=>{E.snap=e.target.checked};
function toast(t){const el=$('toast');el.textContent=t;el.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove('show'),2600)}
function openDefault(){const st=SM.store;const id=st.live&&st.maps[st.live]?st.live:Object.keys(st.maps)[0];
  if(id)openMap(id,st.maps[id].name,st.maps[id].layout);else openMap('current-store','Current store',SM.defaultLayout(),false)}

/* ---------- tools ---------- */
function center(){const o=E.L.outline;let x=0,z=0;o.forEach(p=>{x+=p.x;z+=p.z});return {x:x/o.length,z:z/o.length}}
$('addIsland').onclick=()=>change(()=>{const c=center();const f={id:SM.uid('f'),kind:'island',name:'Island',x:r2(c.x),z:r2(c.z),w:.5,d:3,h:2.7};E.L.fixtures.push(f);E.sel={t:'f',id:f.id}});
$('addBlock').onclick=()=>change(()=>{const c=center();const f={id:SM.uid('f'),kind:'block',name:'Counter',x:r2(c.x),z:r2(c.z),w:1.6,d:.6,h:1};E.L.fixtures.push(f);E.sel={t:'f',id:f.id}});
$('addDoor').onclick=()=>{const L=E.L,o=L.outline;let best=null,bz=-1e9;o.forEach((a,i)=>{const b=o[(i+1)%o.length];const mz=(a.z+b.z)/2,len=Math.hypot(b.x-a.x,b.z-a.z);if(len>1&&mz>bz){bz=mz;best=a}});
  if(!best)return;change(()=>{const e={id:SM.uid('en'),host:'o:'+best.id,t:.5,w:1.2};L.entrances.push(e);E.sel={t:'en',id:e.id}});toast('Drag the entrance along any outer wall')};
$('addWall').onclick=()=>change(()=>{const c=center();const w={id:SM.uid('w'),a:{x:r2(c.x-1),z:r2(c.z)},b:{x:r2(c.x+1),z:r2(c.z)}};E.L.walls.push(w);E.sel={t:'w',id:w.id}});

/* ---------- plan view ---------- */
let PW=0,PH=0;
function fit(){const o=E.L.outline;let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;o.forEach(p=>{x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);z0=Math.min(z0,p.z);z1=Math.max(z1,p.z)});
  const s=Math.min((PW-60)/Math.max(x1-x0,1),(PH-60)/Math.max(z1-z0,1));E.vw={s,ox:(PW-(x1-x0)*s)/2-x0*s,oy:(PH-(z1-z0)*s)/2-z0*s}}
const X=x=>x*E.vw.s+E.vw.ox,Y=z=>z*E.vw.s+E.vw.oy;
function toWorld(e){const r=plan.getBoundingClientRect();return {x:(e.clientX-r.left-E.vw.ox)/E.vw.s,z:(e.clientY-r.top-E.vw.oy)/E.vw.s}}
const snapv=v=>E.snap?Math.round(v/.05)*.05:v;
const isSel=(t,id)=>E.sel&&E.sel.t===t&&E.sel.id===id;
function drawPlan(){
  const r=plan.getBoundingClientRect();const resized=Math.abs(r.width-PW)>2||Math.abs(r.height-PH)>2;PW=r.width;PH=r.height;if(!PW||!PH)return;if(!E.vw||(resized&&!E.userView))fit();
  const L=E.L,s=E.vw.s,S=SM.surfaces(L);let h='';
  // grid
  const wx0=-E.vw.ox/s,wx1=(PW-E.vw.ox)/s,wz0=-E.vw.oy/s,wz1=(PH-E.vw.oy)/s;const step=s*.5>10?.5:1;
  for(let x=Math.floor(wx0/step)*step;x<=wx1;x+=step)h+=`<line class="g${Math.abs(x%1)<1e-6?' g1':''}" x1="${X(x)}" y1="0" x2="${X(x)}" y2="${PH}"/>`;
  for(let z=Math.floor(wz0/step)*step;z<=wz1;z+=step)h+=`<line class="g${Math.abs(z%1)<1e-6?' g1':''}" x1="0" y1="${Y(z)}" x2="${PW}" y2="${Y(z)}"/>`;
  h+=`<polygon class="floor" points="${L.outline.map(p=>X(p.x)+','+Y(p.z)).join(' ')}"/>`;
  // fixtures
  L.fixtures.forEach(f=>{const x=X(f.x-f.w/2),y=Y(f.z-f.d/2),w=f.w*s,hh=f.d*s;const on=isSel('f',f.id);
    h+=`<rect class="fx ${f.kind}${on?' on':''}" data-k="f:${f.id}" x="${x}" y="${y}" width="${w}" height="${hh}" rx="2"/>`;
    if(Math.max(w,hh)>40)h+=`<text class="fxl" x="${X(f.x)}" y="${Y(f.z)}" ${hh>w?`transform="rotate(-90 ${X(f.x)} ${Y(f.z)})"`:''}>${esc(f.name||'')}</text>`;
    if(on)[[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([sx,sz])=>h+=`<rect class="hd" data-k="fc:${f.id}:${sx}:${sz}" x="${X(f.x+sx*f.w/2)-7}" y="${Y(f.z+sz*f.d/2)-7}" width="14" height="14" rx="3"/>`)});
  // interior walls
  L.walls.forEach(w=>{const on=isSel('w',w.id);
    h+=`<line class="iw${on?' on':''}" x1="${X(w.a.x)}" y1="${Y(w.a.z)}" x2="${X(w.b.x)}" y2="${Y(w.b.z)}" stroke-width="${Math.max(4,.1*s)}"/><line class="hit" data-k="w:${w.id}" x1="${X(w.a.x)}" y1="${Y(w.a.z)}" x2="${X(w.b.x)}" y2="${Y(w.b.z)}"/>`;
    if(on)h+=`<circle class="vh" data-k="wa:${w.id}" cx="${X(w.a.x)}" cy="${Y(w.a.z)}" r="8"/><circle class="vh" data-k="wb:${w.id}" cx="${X(w.b.x)}" cy="${Y(w.b.z)}" r="8"/>`});
  // outline edges + lengths
  const o=L.outline;o.forEach((a,i)=>{const b=o[(i+1)%o.length];const sf=S['o:'+a.id];const on=isSel('e',a.id);
    h+=`<line class="ow${on?' on':''}" x1="${X(a.x)}" y1="${Y(a.z)}" x2="${X(b.x)}" y2="${Y(b.z)}"/><line class="hit" data-k="e:${a.id}" x1="${X(a.x)}" y1="${Y(a.z)}" x2="${X(b.x)}" y2="${Y(b.z)}"/>`;
    if(sf&&sf.len*s>46)h+=`<text class="dim" x="${X((a.x+b.x)/2-sf.n.x*.38)}" y="${Y((a.z+b.z)/2-sf.n.z*.38)}">${fm(sf.len)} m</text>`});
  // entrances
  (L.entrances||[]).forEach(en=>{const g=SM.entranceGeom(en,S);if(!g)return;const on=isSel('en',en.id),n=g.n;
    const ax=X(g.a.x),ay=Y(g.a.z),bx=X(g.b.x),by=Y(g.b.z),r=g.w*s;const sx=X(g.a.x+n.x*g.w),sy=Y(g.a.z+n.z*g.w);
    const ux=(g.b.x-g.a.x)/g.w,uz=(g.b.z-g.a.z)/g.w;const sweep=(n.x*uz-n.z*ux)>0?1:0;
    h+=`<line class="gap" x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}"/><path class="swing${on?' on':''}" d="M${ax},${ay} L${sx},${sy} A${r},${r} 0 0 ${sweep} ${bx},${by}"/>`;
    const ox=g.c.x-n.x*.55,oz=g.c.z-n.z*.55,tx=g.c.x-n.x*.12,tz=g.c.z-n.z*.12;
    h+=`<path class="enarrow" d="M${X(tx+n.x*.0)},${Y(tz)} m0,0 L${X(tx-n.x*.28+uz*.0+ux*.16)},${Y(tz-n.z*.28+uz*.16)} L${X(tx-n.x*.28-ux*.16)},${Y(tz-n.z*.28-uz*.16)} Z"/>`;
    h+=`<text class="enl" x="${X(ox-n.x*.15)}" y="${Y(oz-n.z*.15)}">Entrance</text>`;
    h+=`<line class="hit enhit" data-k="en:${en.id}" x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}"/>`;
    if(on)[[ax,ay,0],[bx,by,1]].forEach(([x,y,k])=>h+=`<circle class="dh" data-k="enh:${en.id}:${k}" cx="${x}" cy="${y}" r="8"/>`)});
  // displays
  L.displays.forEach((d,di)=>{const sf=S[d.host];if(!sf)return;const on=(E.sel&&((E.sel.t==='d'&&E.sel.id===d.id)||(E.sel.t==='sec'&&E.sel.did===d.id)));
    const P=t=>({x:sf.a.x+(sf.b.x-sf.a.x)*t,z:sf.a.z+(sf.b.z-sf.a.z)*t});const p0=P(d.t0),p1=P(d.t1),n=sf.n,o1=.06,o2=.26;
    const pts=[[p0,o1],[p1,o1],[p1,o2],[p0,o2]].map(([p,k])=>X(p.x+n.x*k)+','+Y(p.z+n.z*k)).join(' ');
    h+=`<polygon class="dp${on?' on':''}" data-k="d:${d.id}" points="${pts}"/>`;
    const mx=(p0.x+p1.x)/2+n.x*.16,mz=(p0.z+p1.z)/2+n.z*.16;h+=`<text class="dpl" x="${X(mx+n.x*.42)}" y="${Y(mz+n.z*.42)}">C${di+1}</text>`;
    if(on)[[p0,0],[p1,1]].forEach(([p,k])=>h+=`<circle class="dh" data-k="dh:${d.id}:${k}" cx="${X(p.x+n.x*.16)}" cy="${Y(p.z+n.z*.16)}" r="8"/>`)});
  // vertices
  o.forEach(v=>h+=`<circle class="vh${isSel('v',v.id)?' on':''}" data-k="v:${v.id}" cx="${X(v.x)}" cy="${Y(v.z)}" r="7"/>`);
  // scale bar
  h+=`<g class="sb"><line x1="16" y1="${PH-18}" x2="${16+s}" y2="${PH-18}"/><text x="${16+s/2}" y="${PH-24}">1 m</text></g>`;
  plan.setAttribute('viewBox',`0 0 ${PW} ${PH}`);plan.innerHTML=h;
}
/* plan pointer handling */
let drag=null;
let lastDown={t:0,k:'',x:0,y:0};
function isDouble(e,k){const now=performance.now();const dbl=lastDown.k===k&&now-lastDown.t<400&&Math.hypot(e.clientX-lastDown.x,e.clientY-lastDown.y)<10;lastDown=dbl?{t:0,k:'',x:0,y:0}:{t:now,k,x:e.clientX,y:e.clientY};return dbl}
plan.addEventListener('pointerdown',e=>{
  if(e.button===2)return;const el=e.target.closest('[data-k]');const p=toWorld(e);plan.setPointerCapture(e.pointerId);
  if(el&&el.dataset.k.startsWith('e:')&&isDouble(e,el.dataset.k)){addCorner(el.dataset.k.slice(2),p);return}
  if(!el||e.button===1){drag={k:'pan',sx:e.clientX,sy:e.clientY,ox:E.vw.ox,oy:E.vw.oy,moved:false};return}
  const [k,id,a,b]=el.dataset.k.split(':');const L=E.L;
  drag={k,id,a,b,p0:p,snap:snapshot(),moved:false};
  if(k==='v')E.sel={t:'v',id};
  else if(k==='e'){E.sel={t:'e',id};const i=L.outline.findIndex(v=>v.id===id);const va=L.outline[i],vb=L.outline[(i+1)%L.outline.length];drag.va={...va};drag.vb={...vb};const n=SM.surfaces(L)['o:'+id].n;drag.n=n}
  else if(k==='f'||k==='fc'){E.sel={t:'f',id};drag.f={...L.fixtures.find(f=>f.id===id)}}
  else if(k==='w'||k==='wa'||k==='wb'){E.sel={t:'w',id};drag.w=SM.clone(L.walls.find(w=>w.id===id))}
  else if(k==='d'||k==='dh'){const d=disp(id);E.sel={t:'d',id};E.disp=id;drag.d={t0:d.t0,t1:d.t1};drag.sf=SM.surfaces(L)[d.host]}
  else if(k==='en'||k==='enh'){E.sel={t:'en',id}}
  if(!(k==='d'||k==='dh'))E.disp=null;
  drawAll();
});
plan.addEventListener('pointermove',e=>{
  if(!drag)return;
  if(drag.k==='pan'){const dx=e.clientX-drag.sx,dy=e.clientY-drag.sy;if(Math.abs(dx)+Math.abs(dy)>3)drag.moved=true;E.vw.ox=drag.ox+dx;E.vw.oy=drag.oy+dy;E.userView=true;drawPlan();return}
  const p=toWorld(e),L=E.L;const dx=p.x-drag.p0.x,dz=p.z-drag.p0.z;if(!drag.moved&&Math.hypot(dx,dz)*E.vw.s<3)return;drag.moved=true;
  const k=drag.k;
  if(k==='v'){const v=L.outline.find(v=>v.id===drag.id);v.x=r2(snapv(p.x));v.z=r2(snapv(p.z))}
  else if(k==='e'){const t=snapv(dx*drag.n.x+dz*drag.n.z);const i=L.outline.findIndex(v=>v.id===drag.id);const va=L.outline[i],vb=L.outline[(i+1)%L.outline.length];
    va.x=r2(drag.va.x+drag.n.x*t);va.z=r2(drag.va.z+drag.n.z*t);vb.x=r2(drag.vb.x+drag.n.x*t);vb.z=r2(drag.vb.z+drag.n.z*t)}
  else if(k==='f'){const f=L.fixtures.find(f=>f.id===drag.id);f.x=r2(snapv(drag.f.x+dx-drag.f.w/2)+drag.f.w/2);f.z=r2(snapv(drag.f.z+dz-drag.f.d/2)+drag.f.d/2)}
  else if(k==='fc'){const f=L.fixtures.find(f=>f.id===drag.id),o=drag.f,sx=+drag.a,sz=+drag.b;const fx=o.x-sx*o.w/2,fz=o.z-sz*o.d/2;const cx=snapv(p.x),cz=snapv(p.z);
    f.w=r2(Math.max(.2,Math.abs(cx-fx)));f.d=r2(Math.max(.2,Math.abs(cz-fz)));f.x=r2(fx+sx*f.w/2);f.z=r2(fz+sz*f.d/2)}
  else if(k==='w'){const w=L.walls.find(w=>w.id===drag.id),o=drag.w;const sx=snapv(dx),sz=snapv(dz);w.a={x:r2(o.a.x+sx),z:r2(o.a.z+sz)};w.b={x:r2(o.b.x+sx),z:r2(o.b.z+sz)}}
  else if(k==='wa'||k==='wb'){const w=L.walls.find(w=>w.id===drag.id);w[k==='wa'?'a':'b']={x:r2(snapv(p.x)),z:r2(snapv(p.z))}}
  else if(k==='dh'||k==='d'){const d=disp(drag.id),sf=drag.sf;if(!sf)return;const len=sf.len,minT=Math.min(.9,.3/len);
    const tOf=pt=>((pt.x-sf.a.x)*(sf.b.x-sf.a.x)+(pt.z-sf.a.z)*(sf.b.z-sf.a.z))/(len*len);const sn=t=>E.snap?Math.round(t*len/.05)*.05/len:t;
    if(k==='dh'){const t=sn(Math.max(0,Math.min(1,tOf(p))));if(drag.a==='0')d.t0=+Math.max(0,Math.min(t,d.t1-minT)).toFixed(4);else d.t1=+Math.min(1,Math.max(t,d.t0+minT)).toFixed(4)}
    else{const dt=sn(tOf(p)-tOf(drag.p0));const w=drag.d.t1-drag.d.t0;d.t0=+Math.max(0,Math.min(1-w,drag.d.t0+dt)).toFixed(4);d.t1=+(d.t0+w).toFixed(4)}}
  else if(k==='en'){const en=L.entrances.find(x=>x.id===drag.id),o=L.outline;let best=null;
    o.forEach((a,i)=>{const b=o[(i+1)%o.length];const len=Math.hypot(b.x-a.x,b.z-a.z);if(len<.5)return;let t=((p.x-a.x)*(b.x-a.x)+(p.z-a.z)*(b.z-a.z))/(len*len);t=Math.max(0,Math.min(1,t));
      const d=Math.hypot(a.x+(b.x-a.x)*t-p.x,a.z+(b.z-a.z)*t-p.z);if(!best||d<best.d)best={d,a,t,len}});
    if(best){const w=Math.min(en.w,best.len*.98),hh=w/2/best.len;let t=E.snap?Math.round(best.t*best.len/.05)*.05/best.len:best.t;en.host='o:'+best.a.id;en.w=w;en.t=+Math.max(hh,Math.min(1-hh,t)).toFixed(4)}}
  else if(k==='enh'){const en=L.entrances.find(x=>x.id===drag.id),sf=SM.surfaces(L)[en.host];if(sf){const len=sf.len;const t=((p.x-sf.a.x)*(sf.b.x-sf.a.x)+(p.z-sf.a.z)*(sf.b.z-sf.a.z))/(len*len);
    let w=Math.abs(t-en.t)*2*len;w=E.snap?Math.round(w/.05)*.05:w;en.w=r2(Math.max(.6,Math.min(len*.98,w)));const hh=en.w/2/len;en.t=+Math.max(hh,Math.min(1-hh,en.t)).toFixed(4)}}
  drawPlan();if(E.disp)drawElev();
});
plan.addEventListener('pointerup',e=>{if(!drag)return;const d=drag;drag=null;
  if(d.k==='pan'){if(!d.moved){E.sel=null;E.disp=null;drawAll()}return}
  if(d.moved){pushUndo(d.snap);changed()}else drawAll()});
plan.addEventListener('wheel',e=>{e.preventDefault();const r=plan.getBoundingClientRect(),mx=e.clientX-r.left,my=e.clientY-r.top;zoomAt(mx,my,e.deltaY<0?1.15:1/1.15)},{passive:false});
function zoomAt(mx,my,f){const v=E.vw;const ns=Math.max(8,Math.min(400,v.s*f));const k=ns/v.s;v.ox=mx-(mx-v.ox)*k;v.oy=my-(my-v.oy)*k;v.s=ns;E.userView=true;drawPlan()}
$('zIn').onclick=()=>zoomAt(PW/2,PH/2,1.25);$('zOut').onclick=()=>zoomAt(PW/2,PH/2,.8);$('zFit').onclick=()=>{E.userView=false;fit();drawPlan()};

function addCorner(vid,pt){change(()=>{const L=E.L,o=L.outline,i=o.findIndex(v=>v.id===vid),a=o[i],b=o[(i+1)%o.length];
  const len2=(b.x-a.x)**2+(b.z-a.z)**2;let t=pt?((pt.x-a.x)*(b.x-a.x)+(pt.z-a.z)*(b.z-a.z))/len2:.5;t=Math.max(.05,Math.min(.95,t));
  const nv={id:SM.uid('v'),x:r2(a.x+(b.x-a.x)*t),z:r2(a.z+(b.z-a.z)*t)};o.splice(i+1,0,nv);
  L.displays.forEach(d=>{if(d.host!=='o:'+vid)return;
    if(d.t1<=t){d.t0=d.t0/t;d.t1=d.t1/t}else if(d.t0>=t){d.host='o:'+nv.id;d.t0=(d.t0-t)/(1-t);d.t1=(d.t1-t)/(1-t)}
    else if(t-d.t0>=d.t1-t){d.t0=d.t0/t;d.t1=1}else{d.host='o:'+nv.id;d.t0=0;d.t1=(d.t1-t)/(1-t)}});
  (L.entrances||[]).forEach(en=>{if(en.host!=='o:'+vid)return;if(en.t<t)en.t=en.t/t;else{en.host='o:'+nv.id;en.t=(en.t-t)/(1-t)}});
  E.sel={t:'v',id:nv.id}})}
function delSel(){const s=E.sel;if(!s)return;const L=E.L;
  if(s.t==='v'||s.t==='e'){if(L.outline.length<=3){toast('A floor needs at least 3 corners');return}
    if(s.t==='e'){toast('Select a corner to delete it, or a display to remove it');return}
    change(()=>{const i=L.outline.findIndex(v=>v.id===s.id);const prev=L.outline[(i-1+L.outline.length)%L.outline.length];L.outline.splice(i,1);
      L.displays.forEach(d=>{if(d.host==='o:'+s.id)d.host='o:'+prev.id});(L.entrances||[]).forEach(en=>{if(en.host==='o:'+s.id)en.host='o:'+prev.id});E.sel=null})}
  else if(s.t==='f')change(()=>{L.fixtures=L.fixtures.filter(f=>f.id!==s.id);L.displays=L.displays.filter(d=>!d.host.startsWith('f:'+s.id+':'));E.sel=null;validateSel()});
  else if(s.t==='w')change(()=>{L.walls=L.walls.filter(w=>w.id!==s.id);L.displays=L.displays.filter(d=>!d.host.startsWith('w:'+s.id+':'));E.sel=null;validateSel()});
  else if(s.t==='d')change(()=>{L.displays=L.displays.filter(d=>d.id!==s.id);E.sel=null;E.disp=null});
  else if(s.t==='en')change(()=>{L.entrances=L.entrances.filter(x=>x.id!==s.id);E.sel=null});
  else if(s.t==='sec')change(()=>{const f=findSec(s.did,s.id);if(f)f.d.levels[f.li].sections=f.d.levels[f.li].sections.filter(x=>x.id!==s.id);E.sel={t:'d',id:s.did}});
}
function addDisplay(host){const S=SM.surfaces(E.L),sf=S[host];if(!sf)return;
  change(()=>{const full=host.startsWith('f:')||host.startsWith('w:');const t0=full?.02:.05,t1=full?.98:.95;const len=sf.len*(t1-t0);
    const d={id:SM.uid('d'),name:sf.label,host,t0,t1,levels:SM.newLevels()};
    d.levels[2].sections.push(SM.newSection('guitars',0,1,Math.max(1,Math.round(len/.2)),1,'electric'));
    E.L.displays.push(d);E.sel={t:'d',id:d.id};E.disp=d.id})}

/* ---------- elevation (one display: 3 levels, sections) ---------- */
let EW=0,EH=0,ef=null;
function elevGeom(d,F){const pl=92,pr=18,pt=14,pb=28;const H=E.L.wallH||2.9;
  return {pl,pr,pt,pb,len:F.len,H,ux:u=>pl+u*(EW-pl-pr),yy:y=>EH-pb-y/H*(EH-pt-pb),uOf:px=>(px-pl)/(EW-pl-pr),yOf:py=>(EH-pb-py)/(EH-pt-pb)*H}}
function drawElev(){
  const wrap=$('elevWrap');const d=E.disp&&disp(E.disp);if(!d){wrap.hidden=true;return}wrap.hidden=false;
  const F=SM.displayFrame(d,SM.surfaces(E.L));if(!F){wrap.hidden=true;return}
  const r=elev.getBoundingClientRect();EW=r.width;EH=r.height;if(!EW||!EH)return;ef=elevGeom(d,F);const g=ef;
  const ci=E.L.displays.indexOf(d)+1;$('elevTitle').textContent=`Column ${ci} — ${d.name} · ${fm(F.len)} m wide · seen from the aisle`;
  let h=`<rect class="ewall" x="${g.ux(0)}" y="${g.yy(g.H)}" width="${g.ux(1)-g.ux(0)}" height="${g.yy(0)-g.yy(g.H)}"/>`;
  d.levels.forEach((lv,li)=>{const y0=g.yy(lv.y0),y1=g.yy(lv.y1);
    h+=`<rect class="band b${li%2}" data-k="band:${li}" x="${g.ux(0)}" y="${y1}" width="${g.ux(1)-g.ux(0)}" height="${y0-y1}"/>`;
    h+=`<text class="bl" x="10" y="${(y0+y1)/2-4}">${SM.levelName(d,li)}</text><text class="bl2" x="10" y="${(y0+y1)/2+12}">${fm(lv.y0)}–${fm(lv.y1)} m</text>`;
    lv.sections.forEach(s=>{const x0=g.ux(s.u0),x1=g.ux(s.u1),w=x1-x0,hh=y0-y1;const K=SM.KINDS[s.kind]||SM.KINDS.empty;const on=E.sel&&E.sel.t==='sec'&&E.sel.id===s.id;
      h+=`<g class="sc${on?' on':''}"><rect data-k="s:${li}:${s.id}" x="${x0+1}" y="${y1+2}" width="${Math.max(2,w-2)}" height="${hh-4}" rx="4" fill="${K.color}" fill-opacity=".16" stroke="${K.color}"/>`;
      const cols=Math.max(1,s.cols|0),rows=Math.max(1,s.rows|0),cw=(w-2)/cols,ch=(hh-4)/rows;
      if(s.kind!=='empty'&&cw>=3&&ch>=3){let ic='';for(let rr=0;rr<rows;rr++)for(let c=0;c<cols;c++){const cx=x0+1+cw*(c+.5),cy=y1+2+ch*(rr+.5);
        if(s.kind==='guitars'){const bw=Math.min(cw*.55,ch*.3),bh=Math.min(ch*.38,bw*1.4);ic+=`<rect x="${cx-bw/2}" y="${cy+ch*.42-bh}" width="${bw}" height="${bh}" rx="${bw/2.4}"/><rect x="${cx-.8}" y="${cy-ch*.42}" width="1.6" height="${ch*.84-bh}"/>`}
        else if(s.kind==='cables')ic+=`<circle cx="${cx}" cy="${cy}" r="${Math.min(cw,ch)*.32}" fill="none" stroke-width="1.6"/>`;
        else ic+=`<rect x="${cx-cw*.36}" y="${cy-ch*.36}" width="${cw*.72}" height="${ch*.72}" rx="1.5"/>`}
        h+=`<g class="ic" fill="${K.color}" stroke="${K.color}" pointer-events="none">${ic}</g>`}
      const fa={left:'← faces left',front:'faces straight out',right:'faces right →'}[SM.faceOf(s)];
      const txt=s.kind==='guitars'?`${SM.CATS[s.cat]||'Guitars'} · ${cols}${rows>1?'×'+rows:''} · ${fa}`:`${K.label} · ${cols}×${rows}`;
      if(w>60)h+=`<text class="stx" x="${x0+w/2}" y="${y1+16}" pointer-events="none">${esc(s.label||txt)}</text>`;
      h+=`<rect class="rs" data-k="sl:${li}:${s.id}" x="${x0}" y="${y1+2}" width="9" height="${hh-4}"/><rect class="rs" data-k="sr:${li}:${s.id}" x="${x1-9}" y="${y1+2}" width="9" height="${hh-4}"/></g>`});
    h+=`<line class="lb" data-k="lb:${li}" x1="${g.ux(0)}" y1="${y1}" x2="${g.ux(1)}" y2="${y1}"/>`});
  for(let m=0;m<=F.len+1e-6;m+=F.len>8?1:.5){const x=g.ux(m/F.len);h+=`<line class="tk" x1="${x}" y1="${EH-g.pb}" x2="${x}" y2="${EH-g.pb+5}"/>${Math.abs(m%1)<1e-6?`<text class="tkl" x="${x}" y="${EH-8}">${m} m</text>`:''}`}
  elev.setAttribute('viewBox',`0 0 ${EW} ${EH}`);elev.innerHTML=h;
}
function gaps(lv,exclude){const xs=lv.sections.filter(s=>s.id!==exclude).sort((a,b)=>a.u0-b.u0);const out=[];let c=0;xs.forEach(s=>{if(s.u0-c>.001)out.push([c,s.u0]);c=Math.max(c,s.u1)});if(1-c>.001)out.push([c,1]);return out}
function fitInto(lv,s){const gs=gaps(lv,s.id);if(!gs.length)return false;const w=s.u1-s.u0,c=(s.u0+s.u1)/2;
  let best=gs.find(g=>c>=g[0]&&c<=g[1])||gs.reduce((b,g)=>Math.min(Math.abs(g[0]-c),Math.abs(g[1]-c))<Math.min(Math.abs(b[0]-c),Math.abs(b[1]-c))?g:b);
  const nw=Math.min(w,best[1]-best[0]);s.u0=Math.max(best[0],Math.min(best[1]-nw,s.u0));s.u1=s.u0+nw;return true}
function addSection(li,at){const d=disp(E.disp);if(!d)return;const lv=d.levels[li];const gs=gaps(lv);
  if(!gs.length||Math.max(...gs.map(g=>g[1]-g[0]))<.02){toast('This level is full. Make a section narrower first.');return}
  let g=at!=null?gs.find(g=>at>=g[0]&&at<=g[1]):null;if(!g)g=gs.reduce((b,x)=>x[1]-x[0]>b[1]-b[0]?x:b);
  const F=SM.displayFrame(d,SM.surfaces(E.L));const len=(g[1]-g[0])*F.len;
  change(()=>{const s=SM.newSection(li===0?'cables':'guitars',g[0],g[1],li===0?Math.max(1,Math.round(len/.25)):Math.max(1,Math.round(len/.2)),li===0?4:1,'electric');lv.sections.push(s);E.sel={t:'sec',did:d.id,id:s.id}})}
let ed=null;
elev.addEventListener('pointerdown',e=>{const el=e.target.closest('[data-k]');if(!el||!ef)return;const [k,a,b]=el.dataset.k.split(':');const d=disp(E.disp);
  elev.setPointerCapture(e.pointerId);const r=elev.getBoundingClientRect();const u=ef.uOf(e.clientX-r.left);
  if(k==='band'){if(isDouble(e,el.dataset.k)){addSection(+a,u);return}E.sel={t:'d',id:d.id};drawAll();return}
  if(k==='lb'){ed={k,li:+a,snap:snapshot(),moved:false};return}
  const li=+a,s=d.levels[li].sections.find(x=>x.id===b);E.sel={t:'sec',did:d.id,id:b};
  ed={k,li,id:b,u0:u,o:{u0:s.u0,u1:s.u1},snap:snapshot(),moved:false};drawAll()});
elev.addEventListener('pointermove',e=>{if(!ed||!ef)return;const d=disp(E.disp);const r=elev.getBoundingClientRect();const px=e.clientX-r.left,py=e.clientY-r.top;
  let u=ef.uOf(px),y=ef.yOf(py);const sn=v=>E.snap?Math.round(v*ef.len/.05)*.05/ef.len:v;ed.moved=true;
  if(ed.k==='lb'){const lv=d.levels,i=ed.li;y=E.snap?Math.round(y/.05)*.05:y;
    const n=lv.length-1;if(i<n){y=Math.max(lv[i].y0+.3,Math.min(lv[i+1].y1-.3,y));lv[i].y1=r2(y);lv[i+1].y0=r2(y)}else{lv[n].y1=r2(Math.max(lv[n].y0+.3,Math.min(ef.H,y)))}
    drawElev();return}
  const f=findSec(d.id,ed.id);if(!f)return;const s=f.s,lv=d.levels[f.li];const minW=Math.min(.5,.1/ef.len*2);
  if(ed.k==='s'){const w=ed.o.u1-ed.o.u0;let n0=sn(ed.o.u0+(u-ed.u0));n0=Math.max(0,Math.min(1-w,n0));s.u0=n0;s.u1=n0+w;
    const tl=d.levels.findIndex(l=>y>=l.y0&&y<l.y1);if(tl>=0&&tl!==f.li){lv.sections=lv.sections.filter(x=>x!==s);d.levels[tl].sections.push(s)}}
  else if(ed.k==='sl'){const left=Math.max(0,...lv.sections.filter(x=>x!==s&&x.u1<=ed.o.u0+1e-6).map(x=>x.u1));s.u0=Math.max(left,Math.min(s.u1-minW,sn(u)))}
  else if(ed.k==='sr'){const right=Math.min(1,...lv.sections.filter(x=>x!==s&&x.u0>=ed.o.u1-1e-6).map(x=>x.u0));s.u1=Math.min(right,Math.max(s.u0+minW,sn(u)))}
  drawElev()});
elev.addEventListener('pointerup',()=>{if(!ed)return;const x=ed;ed=null;if(!x.moved){drawAll();return}
  if(x.k!=='lb'){const d=disp(E.disp),f=findSec(d.id,x.id);if(f&&!fitInto(d.levels[f.li],f.s)){E.L=JSON.parse(x.snap);toast('No room there. The section went back.');drawAll();return}}
  pushUndo(x.snap);changed()});
$('elevClose').onclick=()=>{E.disp=null;if(E.sel&&(E.sel.t==='sec'))E.sel=null;drawAll()};

/* ---------- columns: split, fill a wall, quick counts ---------- */
function splitDisplay(d,n){if(!(n>=2&&n<=20)){toast('Choose between 2 and 20 columns');return}
  const S=SM.surfaces(E.L),sf=S[d.host];if(!sf)return;const w=(d.t1-d.t0)/n;if(w*sf.len<.3){toast('Too narrow: each column would be under 0.3 m');return}
  change(()=>{const i=E.L.displays.indexOf(d);const out=[];
    for(let k=0;k<n;k++){const c=SM.clone(d);c.id=SM.uid('d');c.name=d.name+' '+(k+1);c.t0=+(d.t0+w*k).toFixed(4);c.t1=+(d.t0+w*(k+1)).toFixed(4);
      c.levels.forEach(l=>l.sections.forEach(s=>{s.id=SM.uid('s');s.cols=Math.max(1,Math.round((s.cols|0)/n))}));out.push(c)}
    E.L.displays.splice(i,1,...out);E.sel={t:'d',id:out[0].id};E.disp=out[0].id});
  toast('Split into '+n+' columns')}
function fillSurface(key,n){if(!(n>=1&&n<=20)){toast('Choose between 1 and 20 columns');return}
  const S=SM.surfaces(E.L),sf=S[key];if(!sf)return;if(E.L.displays.some(d=>d.host===key)){toast('This side already has columns. Select one and split it.');return}
  const full=key.startsWith('f:')||key.startsWith('w:');const t0=full?.02:.05,t1=full?.98:.95,w=(t1-t0)/n;if(w*sf.len<.3){toast('Too narrow: each column would be under 0.3 m');return}
  change(()=>{let first=null;for(let k=0;k<n;k++){const len=w*sf.len;const d={id:SM.uid('d'),name:sf.label+(n>1?' '+(k+1):''),host:key,t0:+(t0+w*k).toFixed(4),t1:+(t0+w*(k+1)).toFixed(4),levels:SM.newLevels()};
      d.levels[2].sections.push(SM.newSection('guitars',0,1,Math.max(1,Math.round(len/.2)),1,'electric'));E.L.displays.push(d);first=first||d}
    E.sel={t:'d',id:first.id};E.disp=first.id})}
const fillCols=key=>E.L.displays.some(d=>d.host===key)?'':`<div class="row2"><label class="fld"><span>Columns on this side</span><input type="number" data-filln="${key}" value="3" min="1" max="20" step="1"></label><div class="fld"><span>&nbsp;</span><button class="b" data-fill="${key}">Create columns</button></div></div>`;
function countTable(d){return d.levels.map((l,li)=>li).reverse().map(li=>{const l=d.levels[li];
  const rows=l.sections.slice().sort((a,b)=>a.u0-b.u0).map(s=>{const K=SM.KINDS[s.kind]||SM.KINDS.empty;const what=s.kind==='guitars'?(SM.CATS[s.cat]||'Guitars'):K.label;
    return s.kind==='empty'?`<div class="cnt"><span><i style="background:${K.color}"></i>${esc(s.label||what)}</span><em>—</em></div>`
      :`<div class="cnt"><span><i style="background:${K.color}"></i><button class="lnk" data-selsec="${s.id}">${esc(s.label||what)}</button></span><input type="number" min="1" max="200" step="1" value="${Math.max(1,s.cols|0)}" data-cnt="${s.id}" aria-label="Items per row">${(s.rows|0)>1?`<em>× ${s.rows} rows</em>`:''}</div>`}).join('');
  return `<div class="cntl"><b>${SM.levelName(d,li)}</b>${rows||'<span class="help">Empty</span>'}<button class="b sm" data-addsec="${li}">+ Section</button></div>`}).join('')}
function bindCounts(d){insp.querySelectorAll('[data-cnt]').forEach(el=>el.onchange=()=>{const v=Math.round(+el.value);if(!(v>=1))return;
    const s=d.levels.flatMap(l=>l.sections).find(x=>x.id===el.dataset.cnt);if(s)change(()=>{s.cols=Math.min(200,v)})});
  insp.querySelectorAll('[data-selsec]').forEach(b=>b.onclick=()=>{E.sel={t:'sec',did:d.id,id:b.dataset.selsec};drawAll()})}

/* ---------- inspector ---------- */
const num=(id,label,val,step=.05,min='')=>`<label class="fld"><span>${label}</span><input type="number" id="${id}" value="${val}" step="${step}" ${min!==''?`min="${min}"`:''} inputmode="decimal"></label>`;
const txt=(id,label,val)=>`<label class="fld"><span>${label}</span><input type="text" id="${id}" value="${esc(val)}"></label>`;
const sel=(id,label,opts,val)=>`<label class="fld"><span>${label}</span><select id="${id}">${Object.entries(opts).map(([k,v])=>`<option value="${k}"${k===val?' selected':''}>${esc(v)}</option>`).join('')}</select></label>`;
function bindNum(id,fn){const el=$(id);if(!el)return;el.onchange=()=>{const v=parseFloat(el.value);if(!isFinite(v))return;change(()=>fn(v))}}
function bindTxt(id,fn){const el=$(id);if(!el)return;el.onchange=()=>change(()=>fn(el.value.slice(0,60)))}
function drawInsp(){
  const s=E.sel,L=E.L,S=SM.surfaces(L);let h='';
  const dispList=host=>L.displays.map((d,i)=>[d,i]).filter(([d])=>d.host===host).map(([d,i])=>`<button class="lnk" data-seld="${d.id}">Column ${i+1} — ${esc(d.name)}</button>`).join('');
  if(!s){
    h=`<h3>Map layout</h3><p class="help">Drag a corner to reshape the floor, drag a wall to move it, double-click a wall to add a corner. Click a display (orange band) to edit its levels below the plan.</p>
    <div class="sec2">Displays (columns) · ${L.displays.reduce((n,d)=>n+SM.displayCount(d),0)} items in the store</div>${L.displays.map((d,i)=>`<button class="lnk" data-seld="${d.id}">Column ${i+1} — ${esc(d.name)} · ${SM.displayCount(d)}</button>`).join('')||'<p class="help">None yet. Select a wall or island and add one.</p>'}
    <div class="sec2">Entrance</div>${(L.entrances||[]).map((en,i)=>`<button class="lnk" data-selen="${en.id}">Entrance${L.entrances.length>1?' '+(i+1):''} · ${fm(en.w)} m wide</button>`).join('')||'<p class="help">No entrance yet. Click “+ Entrance”, then drag it to the right wall.</p>'}
    <div class="sec2">Fixtures</div>${L.fixtures.map(f=>`<button class="lnk" data-self="${f.id}">${esc(f.name||f.kind)}</button>`).join('')||'<p class="help">None.</p>'}
    ${num('wallH','Ceiling height (m)',L.wallH||2.9,.05,2)}`;
  }else if(s.t==='en'){const en=L.entrances.find(x=>x.id===s.id),g=SM.entranceGeom(en,S);
    h=`<h3>Entrance</h3><p class="help">On ${esc(g?g.surf.label:'?')}. Drag the doorway in the plan to slide it along this wall or onto another outer wall. Drag its round ends to make it wider. The 3D view opens looking in from here.</p>
    <div class="row2">${num('enw','Width (m)',fm(en.w),.05,.6)}${num('enc','Centre from wall start (m)',fm(g?g.t0*g.len+g.w/2:0))}</div>
    <div class="btns"><button class="b" id="delIt">Delete entrance</button></div>`;
  }else if(s.t==='v'){const v=L.outline.find(v=>v.id===s.id);
    h=`<h3>Corner</h3><div class="row2">${num('vx','X (m)',fm(v.x))}${num('vz','Y (m)',fm(v.z))}</div><div class="btns"><button class="b" id="delIt">Delete corner</button></div>`;
  }else if(s.t==='e'){const i=L.outline.findIndex(v=>v.id===s.id),sf=S['o:'+s.id];
    h=`<h3>Outer wall ${i+1}</h3>${num('elen','Length (m)',fm(sf.len),.05,.3)}<p class="help">Drag the wall in the plan to give the room more or less space.</p>
    <div class="btns"><button class="b" id="addCorner">Add corner in the middle</button><button class="b pri" data-add="o:${s.id}">Add display on this wall</button></div>${dispList('o:'+s.id)}${fillCols('o:'+s.id)}`;
  }else if(s.t==='f'){const f=L.fixtures.find(f=>f.id===s.id);
    h=`<h3>${esc(f.name||'Fixture')}</h3>${txt('fname','Name',f.name||'')}${sel('fkind','Type',{island:'Display island',block:'Counter / block'},f.kind)}
    <div class="row2">${num('fx','Centre X (m)',fm(f.x))}${num('fz','Centre Y (m)',fm(f.z))}</div><div class="row2">${num('fw','Width (m)',fm(f.w),.05,.2)}${num('fd','Depth (m)',fm(f.d),.05,.2)}</div>${num('fh','Height (m)',fm(f.h||1),.05,.2)}
    <div class="btns"><button class="b" id="frot">Rotate 90°</button><button class="b" id="delIt">Delete</button></div>
    <div class="sec2">Displays on its sides</div>${[0,1,2,3].map(k=>{const key='f:'+f.id+':'+k;return `<div class="face"><span>${['Top','Right','Bottom','Left'][k]} side · ${fm(S[key].len)} m</span>${dispList(key)||`<button class="b sm" data-add="${key}">Add display</button>`}</div>${fillCols(key)}`}).join('')}`;
  }else if(s.t==='w'){const w=L.walls.find(w=>w.id===s.id);
    h=`<h3>Inner wall</h3>${num('wlen','Length (m)',fm(Math.hypot(w.b.x-w.a.x,w.b.z-w.a.z)),.05,.3)}<div class="btns"><button class="b" id="delIt">Delete wall</button></div>
    <div class="sec2">Displays</div>${[0,1].map(k=>{const key='w:'+w.id+':'+k;return `<div class="face"><span>Side ${'AB'[k]}</span>${dispList(key)||`<button class="b sm" data-add="${key}">Add display</button>`}</div>${fillCols(key)}`}).join('')}`;
  }else if(s.t==='d'){const d=disp(s.id),di=L.displays.indexOf(d),F=SM.displayFrame(d,S),sf=S[d.host];
    h=`<h3>Column ${di+1}</h3>${txt('dname','Name',d.name)}${sel('dcol','Column number',Object.fromEntries(L.displays.map((x,i)=>[String(i),'Column '+(i+1)])),String(di))}
    <p class="help">On ${esc(sf?sf.label:'?')} · ${fm(F?F.len:0)} m wide. Drag its orange ends in the plan to resize it.</p>
    <div class="row2">${num('dfrom','Starts at (m)',fm(d.t0*sf.len))}${num('dto','Ends at (m)',fm(d.t1*sf.len))}</div>
    <div class="sec2">Levels</div><div class="seg" role="group">${[3,4].map(n=>`<button class="b sm${d.levels.length===n?' pri':''}" data-nlev="${n}">${n} levels</button>`).join('')}</div>
    <div class="sec2">Level heights (top edge, m)</div><div class="row${d.levels.length}">${d.levels.map((l,i)=>num('lh'+i,SM.levelName(d,i),fm(l.y1))).join('')}</div>
    <div class="sec2">What each level holds · ${SM.displayCount(d)} items in this column</div>${countTable(d)}
    <div class="sec2">Split this column</div><div class="row2">${num('dsplit','Into how many columns',2,1,2)}<div class="fld"><span>&nbsp;</span><button class="b" id="dsplitGo">Split</button></div></div>
    <p class="help">Cuts it into equal columns side by side. Each new column keeps the same levels and sections, with the item counts shared out by width.</p>
    <div class="sec2">Guitars on this column face</div><div class="btns">${['left','front','right'].map(f=>`<button class="b sm" data-dface="${f}">${{left:'← Left',front:'Straight out',right:'Right →'}[f]}</button>`).join('')}</div><p class="help">As seen standing in the aisle, facing the wall. Sets every guitar section on this column; each section can still be changed on its own.</p>
    <p class="help">In the wall view below: drag a section to move it (also between levels), drag its edges to resize, double-click empty space to add one.</p>
    <div class="btns"><button class="b" id="delIt">Delete display</button></div>`;
  }else if(s.t==='sec'){const f=findSec(s.did,s.id);const d=f.d,sc=f.s,F=SM.displayFrame(d,S);const w=(sc.u1-sc.u0)*F.len;const per=w/Math.max(1,sc.cols);
    h=`<button class="crumb" data-seld="${d.id}">‹ Column ${L.displays.indexOf(d)+1} — ${esc(d.name)}</button><h3>${SM.levelName(d,f.li)} level section</h3>
    ${sel('skind','Holds',Object.fromEntries(Object.entries(SM.KINDS).map(([k,v])=>[k,v.label])),sc.kind)}
    ${sc.kind==='guitars'?sel('scat','Which guitars',SM.CATS,sc.cat||'any'):''}
    ${sc.kind==='guitars'?`<div class="sec2">Which way they face</div><div class="seg" role="group">${['left','front','right'].map(f=>`<button class="b sm${SM.faceOf(sc)===f?' pri':''}" data-sface="${f}">${{left:'← Left',front:'Straight out',right:'Right →'}[f]}</button>`).join('')}</div>
      ${SM.faceOf(sc)==='front'?'':num('sang','Angle from straight out (°)',SM.angleOf(sc),5,0)}<p class="help">As seen standing in the aisle, facing the wall. Left and right are mirror images.</p>`:''}
    <div class="row2">${num('scols',sc.kind==='guitars'?'Guitars per row':'Columns',sc.cols,1,1)}${num('srows','Rows',sc.rows,1,1)}</div>
    <p class="help">${fm(per*100/100)} m per ${sc.kind==='guitars'?'guitar':'column'} · ${Math.max(1,sc.cols)*Math.max(1,sc.rows)} ${sc.kind==='guitars'?'spots':'cells'}</p>
    <div class="row2">${num('sfrom','From left (m)',fm(sc.u0*F.len))}${num('swid','Width (m)',fm(w),.05,.1)}</div>
    <div class="btns"><button class="b sm" data-span="full">Whole level</button><button class="b sm" data-span="left">Left half</button><button class="b sm" data-span="right">Right half</button></div>
    ${txt('slabel','Label (optional)',sc.label||'')}
    <div class="btns"><button class="b" id="delIt">Delete section</button></div>`;
  }
  insp.innerHTML=h;
  // bindings
  insp.querySelectorAll('[data-seld]').forEach(b=>b.onclick=()=>{E.sel={t:'d',id:b.dataset.seld};E.disp=b.dataset.seld;drawAll()});
  insp.querySelectorAll('[data-selen]').forEach(b=>b.onclick=()=>{E.sel={t:'en',id:b.dataset.selen};drawAll()});
  insp.querySelectorAll('[data-self]').forEach(b=>b.onclick=()=>{E.sel={t:'f',id:b.dataset.self};drawAll()});
  insp.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>addDisplay(b.dataset.add));
  insp.querySelectorAll('[data-addsec]').forEach(b=>b.onclick=()=>addSection(+b.dataset.addsec));
  insp.querySelectorAll('[data-fill]').forEach(b=>b.onclick=()=>{const key=b.dataset.fill,inp=insp.querySelector(`[data-filln="${key}"]`);fillSurface(key,Math.round(+inp.value||0))});
  const del=$('delIt');if(del)del.onclick=delSel;
  bindNum('wallH',v=>{L.wallH=Math.max(2,Math.min(6,v))});
  if(!s)return;
  if(s.t==='en'){const en=L.entrances.find(x=>x.id===s.id);const sf=S[en.host];
    bindNum('enw',v=>{en.w=r2(Math.max(.6,Math.min(sf.len*.98,v)));const hh=en.w/2/sf.len;en.t=Math.max(hh,Math.min(1-hh,en.t))});
    bindNum('enc',v=>{const hh=Math.min(en.w,sf.len*.98)/2/sf.len;en.t=Math.max(hh,Math.min(1-hh,v/sf.len))})}
  if(s.t==='d'){const d=disp(s.id);insp.querySelectorAll('[data-dface]').forEach(b=>b.onclick=()=>change(()=>{d.levels.forEach(l=>l.sections.forEach(x=>{if(x.kind==='guitars')x.face=b.dataset.dface}))}))}
  if(s.t==='v'){const v=L.outline.find(v=>v.id===s.id);bindNum('vx',x=>v.x=r2(x));bindNum('vz',z=>v.z=r2(z))}
  if(s.t==='e'){const i=L.outline.findIndex(v=>v.id===s.id),a=L.outline[i],b=L.outline[(i+1)%L.outline.length];
    bindNum('elen',len=>{const c=Math.hypot(b.x-a.x,b.z-a.z)||1;len=Math.max(.3,len);b.x=r2(a.x+(b.x-a.x)/c*len);b.z=r2(a.z+(b.z-a.z)/c*len)});$('addCorner').onclick=()=>addCorner(s.id)}
  if(s.t==='f'){const f=L.fixtures.find(f=>f.id===s.id);bindTxt('fname',v=>f.name=v);$('fkind').onchange=e=>change(()=>{f.kind=e.target.value});
    bindNum('fx',v=>f.x=r2(v));bindNum('fz',v=>f.z=r2(v));bindNum('fw',v=>f.w=Math.max(.2,r2(v)));bindNum('fd',v=>f.d=Math.max(.2,r2(v)));bindNum('fh',v=>f.h=Math.max(.2,r2(v)));
    $('frot').onclick=()=>change(()=>{[f.w,f.d]=[f.d,f.w];L.displays.forEach(d=>{const m=d.host.match(/^f:(.+):(\d)$/);if(m&&m[1]===f.id)d.host='f:'+f.id+':'+((+m[2]+1)%4)})})}
  if(s.t==='w'){const w=L.walls.find(w=>w.id===s.id);bindNum('wlen',len=>{const c=Math.hypot(w.b.x-w.a.x,w.b.z-w.a.z)||1;len=Math.max(.3,len);w.b={x:r2(w.a.x+(w.b.x-w.a.x)/c*len),z:r2(w.a.z+(w.b.z-w.a.z)/c*len)}})}
  if(s.t==='d'){const d=disp(s.id),sf=S[d.host];bindTxt('dname',v=>d.name=v);
    $('dcol').onchange=e=>change(()=>{const to=+e.target.value;const i=L.displays.indexOf(d);L.displays.splice(i,1);L.displays.splice(to,0,d)});
    bindNum('dfrom',v=>{d.t0=Math.max(0,Math.min(d.t1-.3/sf.len,v/sf.len))});bindNum('dto',v=>{d.t1=Math.min(1,Math.max(d.t0+.3/sf.len,v/sf.len))});
    d.levels.forEach((_,i)=>bindNum('lh'+i,v=>{const lv=d.levels,n=lv.length-1;if(i<n){v=Math.max(lv[i].y0+.3,Math.min(lv[i+1].y1-.3,v));lv[i].y1=r2(v);lv[i+1].y0=r2(v)}else lv[n].y1=r2(Math.max(lv[n].y0+.3,Math.min(L.wallH||2.9,v)))}));
    insp.querySelectorAll('[data-nlev]').forEach(b=>b.onclick=()=>{const n=+b.dataset.nlev;if(n===d.levels.length)return;
      if(n===3&&d.levels[2].sections.length){toast('Empty the Upper middle level first (delete or move its sections)');return}change(()=>SM.setLevelCount(d,n))});
    bindCounts(d);
    $('dsplitGo').onclick=()=>splitDisplay(d,Math.round(+$('dsplit').value||0))}
  if(s.t==='sec'){const f=findSec(s.did,s.id),sc=f.s,F=SM.displayFrame(f.d,S),lv=f.d.levels[f.li];
    $('skind').onchange=e=>change(()=>{sc.kind=e.target.value;if(sc.kind==='guitars'){sc.rows=1}});
    const sc2=$('scat');if(sc2)sc2.onchange=e=>change(()=>{sc.cat=e.target.value});
    insp.querySelectorAll('[data-sface]').forEach(b=>b.onclick=()=>change(()=>{sc.face=b.dataset.sface}));bindNum('sang',v=>sc.angle=Math.max(0,Math.min(80,Math.round(v))));
    bindNum('scols',v=>sc.cols=Math.max(1,Math.min(200,Math.round(v))));bindNum('srows',v=>sc.rows=Math.max(1,Math.min(50,Math.round(v))));
    const setSpan=(a,b)=>{const o={u0:sc.u0,u1:sc.u1};sc.u0=Math.max(0,a);sc.u1=Math.min(1,b);if(!fitInto(lv,sc)){sc.u0=o.u0;sc.u1=o.u1;toast('Other sections are in the way')}};
    bindNum('sfrom',v=>{const w=sc.u1-sc.u0;setSpan(v/F.len,v/F.len+w)});bindNum('swid',v=>setSpan(sc.u0,sc.u0+Math.max(.1,v)/F.len));
    insp.querySelectorAll('[data-span]').forEach(b=>b.onclick=()=>change(()=>{const k=b.dataset.span;const others=lv.sections.filter(x=>x!==sc);
      if(k==='full'&&others.length){toast('Other sections share this level. Delete or shrink them first.');return}
      if(k==='full')setSpan(0,1);else if(k==='left')setSpan(0,.5);else setSpan(.5,1)}));
    bindTxt('slabel',v=>sc.label=v)}
}
function drawAll(){if(!E.L||$('editorView').hidden)return;drawElev();drawPlan();drawInsp();$('hint').textContent=hintText()}
function hintText(){const s=E.sel;if(!s)return 'Drag corners or walls · double-click a wall to add a corner · scroll to zoom · drag empty space to pan';
  return {en:'Drag the doorway along any outer wall · drag its round ends to resize',v:'Drag the corner · Delete key removes it',e:'Drag to move this wall · double-click to add a corner',f:'Drag to move · drag the square handles to resize',w:'Drag to move · drag the round ends to change length',d:'Drag the band to slide it · drag the round ends to resize',sec:'Edit the section in the wall view below'}[s.t]}
new ResizeObserver(()=>{if(!$('editorView').hidden){drawPlan();drawElev()}}).observe($('editorView'));
document.addEventListener('keydown',e=>{if($('editorView').hidden)return;const tag=(e.target.tagName||'').toLowerCase();if(tag==='input'||tag==='select'||tag==='textarea')return;
  if((e.key==='Delete'||e.key==='Backspace')&&E.sel){e.preventDefault();delSel()}
  else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo()}
  else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();redo()}
  else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();save()}
  else if(e.key==='Escape'){E.sel=null;drawAll()}});
addEventListener('beforeunload',e=>{if(E.dirty){e.preventDefault();e.returnValue=''}});

SM.editor.show=function(){if(!E.L)openDefault();else{fillMaps();status()}requestAnimationFrame(drawAll)};
SM.store.onChange(()=>{if(!E.L)return;if(!E.dirty&&!SM.store.maps[E.id]&&Object.keys(SM.store.maps).length)openDefault();else{fillMaps();status()}});
})();
