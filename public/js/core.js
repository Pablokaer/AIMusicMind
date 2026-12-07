/* Store map core: layout model, geometry helpers, slot numbering, storage.
   Units are metres. Plan coordinates: x to the right, z down the floor plan. */
(function(){
const SM = window.SM = {};

SM.KINDS = {
  guitars:     {label:'Guitars',      color:'#e0461a'},
  cables:      {label:'Cables',       color:'#2bb3a3'},
  accessories: {label:'Accessories',  color:'#7d3cc8'},
  pedals:      {label:'Pedals',       color:'#d4a017'},
  books:       {label:'Books',        color:'#2e86de'},
  amps:        {label:'Amps',         color:'#555b66'},
  keyboards:   {label:'Keyboards',    color:'#8a6d3b'},
  empty:       {label:'Empty space',  color:'#9aa0a6'}
};
SM.CATS = {any:'Any guitar', electric:'Electric guitars', bass:'Bass guitars', acoustic:'Acoustic guitars', electro:'Electro-acoustic guitars', classical:'Classical guitars', ukulele:'Ukuleles', banjo:'Banjos'};
SM.LEVEL_NAMES = ['Bottom','Middle','Top'];
SM.LEVEL_NAMES4 = ['Bottom','Lower middle','Upper middle','Top'];
/* Name of level li on a display (3 or 4 levels). */
SM.levelName = (d,li) => ((d&&d.levels&&d.levels.length===4)?SM.LEVEL_NAMES4:SM.LEVEL_NAMES)[li] || ('Level '+(li+1));
/* Change a display to n levels (3 or 4). Going 3→4 adds an empty "Upper middle"; 4→3 needs that level empty. */
SM.setLevelCount = function(d,n){
  const lv=d.levels,cur=lv.length;if(n===cur)return true;
  if(n===4&&cur===3)lv.splice(2,0,{y0:0,y1:0,sections:[]});
  else if(n===3&&cur===4){if(lv[2].sections.length)return false;lv.splice(2,1)}
  else return false;
  const top=lv[lv.length-1].y1||2.8,b=Math.min(lv[0].y1,top-.3*(n-1)),step=(top-b)/(n-1);
  lv.forEach((l,i)=>{l.y0=i?Math.round((b+step*(i-1))*100)/100:0;l.y1=i===n-1?top:Math.round((b+step*i)*100)/100});
  return true;
};
/* Items a section holds (cells of any kind except empty space). */
SM.secCount = s => s.kind==='empty'?0:Math.max(1,s.cols|0)*Math.max(1,s.rows|0);
SM.displayCount = d => d.levels.reduce((n,l)=>n+l.sections.reduce((m,s)=>m+SM.secCount(s),0),0);
SM.TYPE_LEN = {electric:1.0,bass:1.16,acoustic:1.03,electro:1.03,classical:1.0,ukulele:.56,banjo:.96};

let seq = 0;
SM.uid = p => (p||'x') + Date.now().toString(36).slice(-5) + (seq++).toString(36) + Math.random().toString(36).slice(2,5);
SM.clone = o => JSON.parse(JSON.stringify(o));

function levels(b,m,t){ // each: array of sections
  return [{y0:0,y1:.95,sections:b||[]},{y0:.95,y1:1.75,sections:m||[]},{y0:1.75,y1:2.8,sections:t||[]}];
}
SM.newLevels = () => levels();
function sec(kind,u0,u1,cols,rows,cat,label){return {id:SM.uid('s'),kind,cat:cat||'any',u0,u1,cols,rows,label:label||''}}
SM.newSection = sec;

/* The built-in template: the current store, traced from the floor plan and photos. */
SM.defaultLayout = function(){
  const v = (id,x,z)=>({id,x,z});
  return {
    v:1, wallH:2.9,
    outline:[v('v1',0,0),v('v2',3.95,0),v('v3',3.95,1.675),v('v4',6.8,1.675),v('v5',6.8,12.075),v('v6',0,12.075)],
    walls:[
      {id:'w1',a:{x:6.8,z:8.8},b:{x:4.925,z:8.8}},
      {id:'w2',a:{x:4.925,z:8.8},b:{x:4.925,z:10.625}},
      {id:'w3',a:{x:4.925,z:10.625},b:{x:2.025,z:10.625}},
      {id:'w4',a:{x:2.025,z:10.625},b:{x:2.025,z:12.075}}],
    fixtures:[
      {id:'f1',kind:'island',name:'Centre island',x:3.425,z:5.55,w:.49,d:5.25,h:2.7},
      {id:'f2',kind:'block',name:'Counter',x:3.6,z:9.4,w:1.8,d:.6,h:1},
      {id:'f3',kind:'block',name:'Till',x:5.9,z:10.2,w:.6,d:1.4,h:1},
      {id:'f4',kind:'block',name:'Stock',x:1.6,z:11.4,w:2.6,d:.6,h:.6}],
    displays:[
      {id:'d1',name:'Left wall',host:'o:v6',t0:.147,t1:.818,levels:levels(
        [sec('books',0,1,22,3)],[],
        [sec('guitars',0,23/28,23,1,'classical'),sec('guitars',23/28,1,5,1,'banjo')])},
      {id:'d2',name:'Centre island, left face',host:'f:f1:3',t0:.03,t1:.97,levels:levels(
        [sec('guitars',0,14/26,14,1,'electro'),sec('guitars',14/26,1,12,1,'electric')],[],
        [sec('guitars',0,1,26,1,'electric')])},
      {id:'d3',name:'Centre island, right face',host:'f:f1:1',t0:.03,t1:.97,levels:levels(
        [sec('accessories',0,1,18,2)],[sec('cables',0,1,24,3)],
        [sec('guitars',0,16/26,16,1,'electric'),sec('guitars',16/26,1,10,1,'bass')])},
      {id:'d4',name:'Right wall',host:'o:v4',t0:.05,t1:.656,levels:levels(
        [sec('guitars',0,1,22,1,'electro')],[sec('guitars',0,1,22,1,'acoustic')],
        [sec('guitars',0,1,12,1,'ukulele')])},
      {id:'d5',name:'Amps wall',host:'o:v3',t0:.04,t1:.96,levels:levels(
        [sec('amps',0,1,5,2)],[sec('amps',0,1,6,1)],[])},
      {id:'d6',name:'Keyboards',host:'o:v1',t0:.05,t1:.95,levels:levels(
        [sec('keyboards',0,1,3,3)],[],[])}
    ]
  };
};
SM.blankLayout = function(){
  const v=(id,x,z)=>({id,x,z});
  return {v:1,wallH:2.9,outline:[v('v1',0,0),v('v2',7,0),v('v3',7,11),v('v4',0,11)],walls:[],fixtures:[],displays:[],entrances:[{id:'e1',host:'o:v3',t:.5,w:1.4}]};
};

/* ---------- geometry ---------- */
SM.pip = function(pt,poly){let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];
  if(((a.z>pt.z)!==(b.z>pt.z))&&(pt.x<(b.x-a.x)*(pt.z-a.z)/(b.z-a.z)+a.x))c=!c}return c};
function seg(a,b,n,label){const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1e-6;return {a,b,n,len,label}}
/* All surfaces a display can hang on, keyed by host string. */
SM.surfaces = function(L){
  const S={},o=L.outline,N=o.length;
  for(let i=0;i<N;i++){const a=o[i],b=o[(i+1)%N];const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1e-6;
    let n={x:-dz/len,z:dx/len};const mid={x:(a.x+b.x)/2+n.x*.05,z:(a.z+b.z)/2+n.z*.05};
    if(!SM.pip(mid,o))n={x:-n.x,z:-n.z};
    S['o:'+a.id]=seg({x:a.x,z:a.z},{x:b.x,z:b.z},n,'Outer wall '+(i+1))}
  (L.fixtures||[]).forEach(f=>{const x0=f.x-f.w/2,x1=f.x+f.w/2,z0=f.z-f.d/2,z1=f.z+f.d/2;const nm=f.name||'Fixture';
    S['f:'+f.id+':0']=seg({x:x0,z:z0},{x:x1,z:z0},{x:0,z:-1},nm+' · top side');
    S['f:'+f.id+':1']=seg({x:x1,z:z0},{x:x1,z:z1},{x:1,z:0},nm+' · right side');
    S['f:'+f.id+':2']=seg({x:x1,z:z1},{x:x0,z:z1},{x:0,z:1},nm+' · bottom side');
    S['f:'+f.id+':3']=seg({x:x0,z:z1},{x:x0,z:z0},{x:-1,z:0},nm+' · left side')});
  (L.walls||[]).forEach((w,i)=>{const dx=w.b.x-w.a.x,dz=w.b.z-w.a.z,len=Math.hypot(dx,dz)||1e-6;const n={x:-dz/len,z:dx/len};const o4=.04;
    S['w:'+w.id+':0']=seg({x:w.a.x+n.x*o4,z:w.a.z+n.z*o4},{x:w.b.x+n.x*o4,z:w.b.z+n.z*o4},n,'Inner wall '+(i+1)+' · side A');
    S['w:'+w.id+':1']=seg({x:w.b.x-n.x*o4,z:w.b.z-n.z*o4},{x:w.a.x-n.x*o4,z:w.a.z-n.z*o4},{x:-n.x,z:-n.z},'Inner wall '+(i+1)+' · side B')});
  return S;
};
/* A display's frame as seen standing in front of it: left end, right end, normal (out of the wall), right vector. */
SM.displayFrame = function(d,S){
  const s=S[d.host];if(!s)return null;
  const P=t=>({x:s.a.x+(s.b.x-s.a.x)*t,z:s.a.z+(s.b.z-s.a.z)*t});
  let p0=P(d.t0),p1=P(d.t1);const r={x:s.n.z,z:-s.n.x};
  if((p1.x-p0.x)*r.x+(p1.z-p0.z)*r.z<0){const t=p0;p0=p1;p1=t}
  return {L:p0,R:p1,n:s.n,r,len:Math.hypot(p1.x-p0.x,p1.z-p0.z),surf:s};
};
SM.wallTop = d => Math.max(...d.levels.map(l=>l.y1));
/* Entrance: a doorway centred at t along an outer wall, w metres wide. */
SM.entranceGeom = function(e,S){const s=S[e.host];if(!s)return null;const w=Math.min(e.w,s.len*.98),h=w/2/s.len;const t=Math.max(h,Math.min(1-h,e.t));
  const P=t=>({x:s.a.x+(s.b.x-s.a.x)*t,z:s.a.z+(s.b.z-s.a.z)*t});return {t0:t-h,t1:t+h,a:P(t-h),b:P(t+h),c:P(t),n:s.n,len:s.len,w,surf:s}};
/* Which way guitars in a section face, as seen standing in the aisle facing the wall. */
SM.FACES={left:'Turned to the left',front:'Straight out',right:'Turned to the right'};
SM.faceOf = s => SM.FACES[s.face]?s.face:'right';
SM.angleOf = s => Math.max(0,Math.min(80,isFinite(+s.angle)&&s.angle!==''&&s.angle!=null?+s.angle:55));
SM.faceDir = function(F,s){const f=SM.faceOf(s);if(f==='front')return {x:F.n.x,z:F.n.z,side:{x:F.r.x,z:F.r.z},sign:0};
  const sg=f==='left'?-1:1,a=SM.angleOf(s)*Math.PI/180;return {x:F.n.x*Math.cos(a)+F.r.x*sg*Math.sin(a),z:F.n.z*Math.cos(a)+F.r.z*sg*Math.sin(a),side:{x:F.r.x*sg,z:F.r.z*sg},sign:sg}};

/* Guitar slots, numbered per column: top level first, left to right, top row first. */
SM.slots = function(L){
  const out=[];
  L.displays.forEach((d,di)=>{let pos=1;
    for(let li=d.levels.length-1;li>=0;li--){const lv=d.levels[li];
      lv.sections.slice().sort((a,b)=>a.u0-b.u0).forEach(s=>{
        if(s.kind!=='guitars')return;const rows=Math.max(1,s.rows|0),cols=Math.max(1,s.cols|0);
        for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)
          out.push({col:di+1,pos:pos++,d,di,li,s,row:r,c,u:s.u0+(c+.5)/cols*(s.u1-s.u0),rowTop:lv.y1-r*(lv.y1-lv.y0)/rows,cat:s.cat||'any'});
      })}
  });
  return out;
};
/* Put catalog items into slots: each slot takes the next unused item of its category. */
SM.assign = function(items,slots){
  const byType={},used=new Set();items.forEach(it=>{(byType[it.type]=byType[it.type]||[]).push(it)});
  const ptr={};const placed=[];
  const order=['electric','electro','acoustic','classical','bass','ukulele','banjo'];
  slots.forEach(sl=>{let it=null;
    if(sl.cat!=='any'){const arr=byType[sl.cat]||[];let i=ptr[sl.cat]||0;while(i<arr.length&&used.has(arr[i]))i++;it=arr[i]||null;ptr[sl.cat]=i+1}
    else{for(const t of order){const arr=byType[t]||[];const f=arr.find(x=>!used.has(x));if(f){it=f;break}}}
    if(it){used.add(it);placed.push({it,sl})}});
  return {placed,unplaced:items.filter(i=>!used.has(i))};
};

/* ---------- storage: the shop's server (maps are read by everyone, saved with a staff code) ---------- */
const st = SM.store = {mode:'server',maps:{},live:null,ready:false,listeners:[]};
const CODE='storemap.staffCode';
st.code = () => { try { return sessionStorage.getItem(CODE) || '' } catch (e) { return '' } };
st.setCode = c => { try { c ? sessionStorage.setItem(CODE, c) : sessionStorage.removeItem(CODE) } catch (e) {} };
st.onChange = fn => st.listeners.push(fn);
const emit = () => st.listeners.forEach(f=>{try{f()}catch(e){console.error(e)}});
async function api(method,path,body){
  const r=await fetch(path,{method,headers:{'Content-Type':'application/json','Authorization':'Bearer '+st.code()},body:body?JSON.stringify(body):undefined});
  const j=await r.json().catch(()=>({}));
  if(!r.ok){const e=new Error(j.error||('Error '+r.status));e.status=r.status;if(r.status===401)e.code='invalid_argument';throw e}
  return j;
}
st.api = api;
st.checkCode = async c => { const old=st.code(); st.setCode(c); try { await api('POST','/api/staff/check'); return true } catch (e) { st.setCode(old); return false } };
st.init = async function(){
  try{const j=await api('GET','/api/maps');st.maps={};Object.entries(j.maps||{}).forEach(([id,m])=>{st.maps[id]={name:String(m.name||'Untitled map'),updated:+m.updated||0,layout:m.layout}});st.live=j.live||null}
  catch(e){console.error(e)}
  st.ready=true;emit();
};
st.liveLayout = function(){const m=st.live&&st.maps[st.live];return m?m.layout:SM.defaultLayout()};
st.liveName = function(){const m=st.live&&st.maps[st.live];return m?m.name:'Built-in template'};
st.save = async function(id,name,layout){
  const rec={name:String(name).slice(0,80),updated:Date.now(),layout:SM.clone(layout)};
  await api('PUT','/api/maps/'+encodeURIComponent(id),{name:rec.name,layout:rec.layout});
  st.maps[id]=rec;emit();
};
st.remove = async function(id){
  await api('DELETE','/api/maps/'+encodeURIComponent(id));
  delete st.maps[id];if(st.live===id)st.live=null;emit();
};
st.setLive = async function(id){
  await api('PUT','/api/live',{mapId:id});
  st.live=id;emit();
};
})();
