/* Store finder: 3D map of the live layout, search, category sidebar, highlight. */
(function(){
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const TYPE_LABEL={acoustic:'Acoustic guitar',electro:'Electro-acoustic guitar',classical:'Classical guitar',electric:'Electric guitar',bass:'Bass guitar',ukulele:'Ukulele',banjo:'Banjo',cable:'Cable',amp:'Amplifier',keyboard:'Keyboard'};
const CATS=[
 {id:'acoustic',name:'Acoustic Guitars',subs:[['acoustic','Acoustic guitars'],['electro','Electro-acoustic guitars'],['classical','Classical guitars']]},
 {id:'electric',name:'Electric & Bass Guitars',subs:[['electric','Electric guitars'],['bass','Bass guitars']]},
 {id:'folk',name:'Folk Instruments',subs:[['ukulele','Ukuleles'],['banjo','Banjos']]},
 {id:'amps',name:'Amplifiers',subs:[['amp','Amplifiers']]},
 {id:'keyboards',name:'Keyboards',subs:[['keyboard','Keyboards']]},
 {id:'cables',name:'Cables',subs:[['cable','Cables']]}];
const isCable=it=>it.type==='cable';
const isAmp=it=>it.type==='amp',isKbd=it=>it.type==='keyboard',isShelf=it=>isCable(it)||isAmp(it)||isKbd(it);
const GUIT=()=>STOCK.filter(it=>!isShelf(it));
const CABLE_IMG='img/cable-pack.jpg',CABLE_TEX='img/cable-pack-3d.png',CABLE_ASP=321/512;   // one packshot stands for every cable
const thumb=it=>isCable(it)?CABLE_IMG:(isAmp(it)||isKbd(it))?it.img:'img/'+encodeURIComponent(it.id)+'.jpg';
const hexOf=it=>/^#[0-9a-f]{6}$/i.test(it.rim)?it.rim:'#8a8a8a';
const safeUrl=u=>/^https:\/\/www\.musicminds\.ie\//.test(u)?u:'#';
const price=it=>'€'+Number(it.price).toLocaleString('en-IE',{minimumFractionDigits:Number(it.price)%1?2:0,maximumFractionDigits:2});
const code=it=>it.col?'C'+it.col+' · P'+it.pos:(it.availability==='INSTORAGE'?'Stockroom':'Ask staff');
const idOf=it=>it.col?'c'+it.col+'-p'+it.pos:'item-'+it.id;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;

let STOCK=[],CABLES=[],LAYOUT=null,selected=null,view={level:'root'};
const nav=$('nav'),q=$('q');

/* ---------- Sidebar ---------- */
function itemBtn(it){
  return `<button class="it${selected===it?' on':''}" data-id="${esc(idOf(it))}"><img class="th" loading="lazy" alt="" src="${esc(thumb(it))}"><span class="nm"><b>${esc(it.title)}</b><small>${esc(price(it))}</small></span><span class="loc${it.col?'':' off'}">${esc(code(it))}</span></button>`}
const sortI=a=>a.slice().sort((x,y)=>x.title.localeCompare(y.title)||(x.col||99)-(y.col||99)||(x.pos||0)-(y.pos||0));
function render(){
  const term=q.value.trim().toLowerCase();$('qx').style.display=term?'block':'none';
  let h='';const D=LAYOUT?LAYOUT.displays:[];
  if(term){
    const toks=term.split(/\s+/);
    const res=STOCK.filter(it=>{const hay=[it.title,it.brand,TYPE_LABEL[it.type],it.col?'c'+it.col+' p'+it.pos+' c'+it.col+'p'+it.pos:''].join(' ').toLowerCase();return toks.every(t=>hay.includes(t))});
    h=`<div class="sec">${res.length} result${res.length===1?'':'s'} for “${esc(q.value.trim())}”</div>`+(res.length?sortI(res).slice(0,80).map(itemBtn).join(''):'<div class="empty">Nothing matches. Try a brand (Yamaha), a type (bass), a colour or a spot (C2 P24).</div>');
  }else if(view.level==='root'){
    h='<div class="sec">Shop by category</div>'+CATS.map(c=>{const n=STOCK.filter(it=>c.subs.some(s=>s[0]===it.type)).length;return `<button class="cat" data-cat="${c.id}">${c.name}<span>${n}</span></button>`}).join('')
     +'<div class="sec">Browse by column</div>'+D.map((d,i)=>`<button class="cat" data-col="${i+1}">Column ${i+1} — ${esc(d.name)}<span>${STOCK.filter(it=>it.col===i+1).length}</span></button>`).join('')
     +`<p class="note">${GUIT().length} instruments in stock: ${GUIT().filter(x=>x.instore>0).length} on the shop floor, ${GUIT().filter(x=>!(x.instore>0)).length} in the stockroom. ${STOCK.filter(isCable).length} cables, ${STOCK.filter(isAmp).length} amps and ${STOCK.filter(isKbd).length} keyboards from musicminds.ie, ${STOCK.filter(x=>isShelf(x)&&x.col).length} on display. Map: ${esc(SM.finder.mapName||'')}.</p>`;
  }else if(view.level==='cat'){
    const c=CATS.find(x=>x.id===view.cat);
    h=`<button class="crumb" data-back="root">‹ Back to all categories</button><h2>${c.name}</h2>`+c.subs.map(([t,l])=>`<button class="cat" data-sub="${t}">${l}<span>${STOCK.filter(it=>it.type===t).length}</span></button>`).join('');
  }else if(view.level==='sub'){
    const c=CATS.find(x=>x.id===view.cat),s=c.subs.find(x=>x[0]===view.sub),list=STOCK.filter(it=>it.type===view.sub);
    h=`<button class="crumb" data-back="cat">‹ Back to ${c.name}</button><h2>${s[1]}</h2>`+(list.length?sortI(list).map(itemBtn).join(''):'<div class="empty">None in stock right now.</div>');
  }else if(view.level==='col'){
    const d=D[view.col-1];
    if(!d){view={level:'root'};return render()}
    const items=STOCK.filter(it=>it.col===view.col).sort((a,b)=>a.pos-b.pos);
    const groups={};items.forEach(it=>{const k=it.slot?it.slot.li+'|'+it.slot.s.id:'cab|'+it.cell.cs.s.id;(groups[k]=groups[k]||[]).push(it)});
    h=`<button class="crumb" data-back="root">‹ Back to all categories</button><h2>Column ${view.col} — ${esc(d.name)}</h2>`
     +Object.values(groups).map(g=>{const s=g[0].slot,c=g[0].cell;const head=s?`${SM.levelName(s.d,s.li)} level · ${esc(s.s.label||SM.CATS[s.cat])}`:`${SM.levelName(c.cs.F.d,c.cs.F.d.levels.indexOf(c.cs.lv))} level · ${({amp:'Amps',kbd:'Keyboards'})[c.cs.kind]||'Cables'}`;return `<div class="sec">${head} · positions ${g[0].pos}–${g[g.length-1].pos}</div>`+g.map(itemBtn).join('')}).join('')
     +(items.length?'':'<div class="empty">No guitars on this column. It holds other stock.</div>');
  }
  nav.innerHTML=h;
}
nav.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.cat){view={level:'cat',cat:b.dataset.cat};render();nav.scrollTop=0}
  else if(b.dataset.sub){view={level:'sub',cat:view.cat,sub:b.dataset.sub};render();nav.scrollTop=0}
  else if(b.dataset.col){view={level:'col',col:+b.dataset.col};render();nav.scrollTop=0;flyColumn(+b.dataset.col)}
  else if(b.dataset.back){view=b.dataset.back==='cat'?{level:'cat',cat:view.cat}:{level:'root'};render()}
  else if(b.dataset.id){const it=STOCK.find(x=>idOf(x)===b.dataset.id);if(it)select(it)}
});
q.addEventListener('input',render);
$('qx').onclick=()=>{q.value='';render();q.focus()};
q.addEventListener('keydown',e=>{if(e.key==='Enter'){const f=nav.querySelector('.it');if(f)f.click()}});

SM.finder={setLayout,mapName:''};
if(!window.THREE||!THREE.OrbitControls){$('load').textContent='The 3D library could not load. Check your connection and reload.';return}

/* ---------- 3D base ---------- */
const map=$('map'),cv=$('cv');
const renderer=new THREE.WebGLRenderer({canvas:cv,antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(45,1,.1,300);
const controls=new THREE.OrbitControls(camera,cv);
controls.enableDamping=true;controls.maxPolarAngle=Math.PI/2-.04;controls.minDistance=1.2;controls.maxDistance=60;
const hemi=new THREE.HemisphereLight(0xffffff,0x8a7f70,.75);hemi.layers.enable(1);scene.add(hemi);
const sun=new THREE.DirectionalLight(0xffffff,.7);sun.castShadow=true;sun.layers.enable(1);sun.shadow.mapSize.set(2048,2048);scene.add(sun,sun.target);
const floorMat=new THREE.MeshStandardMaterial({roughness:.9});
const wallMat=new THREE.MeshStandardMaterial({transparent:true,opacity:.16,depthWrite:false,side:THREE.DoubleSide});
const lineMat=new THREE.LineBasicMaterial();
function themeColors(){scene.background=new THREE.Color(getComputedStyle(map).backgroundColor);
  const dark=map.classList.contains('dim');   // the Dark button on the map; the rest of the page stays light like the shop's site
  floorMat.color.set(dark?0x3a3631:0xcfc5b5);wallMat.color.set(dark?0x8c8c96:0xffffff);lineMat.color.set(dark?0xd8d4cc:0x2b2925)}
let world=new THREE.Group();scene.add(world);
let HOME={pos:new THREE.Vector3(-6,12,17),tgt:new THREE.Vector3(3,.8,6)},TOP=HOME;

function label(text,x,y,z,w=2.2,acc=false,parent=world){const c=document.createElement('canvas');c.width=512;c.height=128;const g=c.getContext('2d');
  g.fillStyle=acc?'#d90e25':'rgba(38,47,61,.92)';g.beginPath();g.moveTo(20,0);g.arcTo(512,0,512,128,20);g.arcTo(512,128,0,128,20);g.arcTo(0,128,0,0,20);g.arcTo(0,0,512,0,20);g.fill();
  g.fillStyle='#fff';let fs=64;g.font=`700 ${fs}px "Open Sans", Arial, sans-serif`;while(g.measureText(text).width>480&&fs>28){fs-=4;g.font=`700 ${fs}px "Open Sans", Arial, sans-serif`}
  g.textAlign='center';g.textBaseline='middle';g.fillText(text,256,68);
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),depthTest:false,sizeAttenuation:false}));const k=.075*w/1.7;s.scale.set(k,k/4,1);s.position.set(x,y,z);s.renderOrder=10;parent.add(s);return s}
function box(w,h,d,color,o={}){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color,roughness:.8,...o}));m.castShadow=m.receiveShadow=true;return m}
const yawOf=n=>Math.atan2(n.x,n.z);

/* ---------- guitars from photos (3D parts built in guitar3d.js) ---------- */
const G3=SM.Guitar3D(renderer),EM=G3.EM;
const makeGuitar=it=>G3.make(it,hexOf(it));

/* ---------- world from layout ---------- */
let guitars=[];const byId=new Map();
const PAL={cables:[0x1a1a1a,0xc0392b,0x2bb3a3,0x7d3cc8,0x1a1a1a,0xe0a020,0x1a1a1a],accessories:[0xe0461a,0x2e86de,0xf1c40f,0x27ae60,0xe84393,0x222222],pedals:[0xe0461a,0xf1c40f,0x2e86de,0x27ae60,0xeeeeee,0x8e44ad],
  books:[0xc0392b,0x2e86de,0xf1c40f,0x27ae60,0xe8e8e8,0x111111,0xe67e22],amps:[0x1e1e1e,0xd8cfb8,0x2a2a2a,0x3a2a20],keyboards:[0xc8a878,0x222222,0xe8e8e8]};
const UNIT={box:new THREE.BoxGeometry(1,1,1),torus:new THREE.TorusGeometry(1,.16,8,24),pack:new THREE.PlaneGeometry(1,1)};
const cableTex=new THREE.TextureLoader().load(CABLE_TEX);cableTex.anisotropy=renderer.capabilities.getMaxAnisotropy();
/* Amps: a cabinet whose front is the product photo, with the studio background (white or black) turned into black tolex. */
const tolex=new THREE.MeshStandardMaterial({color:0x1d1d1f,roughness:.8}),ampTex={};
function fitAmp(c,asp){const h=Math.min(c.maxH,c.maxW/asp),w=h*asp,d=Math.min(.3,Math.max(.16,w*.55));c.mesh.scale.set(w,h,d);c.mesh.position.set(c.x,c.yb+h/2,c.z);c.y=c.yb+h/2;c.h=h}
/* Keyboards: the top-down product photo on the top of a slim body, tilted 40° towards the customer like a shop display stand. */
const KBD_TILT=40*Math.PI/180,KBD_T=.06;
function fitKbd(c,asp){let w=c.maxW,d=w/asp;const ext=d*Math.sin(KBD_TILT)+KBD_T;if(ext>c.maxH){const k=(c.maxH-KBD_T)/(d*Math.sin(KBD_TILT));w*=k;d*=k}
  c.mesh.scale.set(w,KBD_T,d);c.mesh.rotation.x=KBD_TILT;c.mesh.position.set(c.x,c.yb+d*Math.sin(KBD_TILT)/2+KBD_T/2,c.z);c.y=c.mesh.position.y;c.h=d*Math.sin(KBD_TILT)+KBD_T}
function ampTexture(url,done){if(ampTex[url]){ampTex[url].then(done);return}
  ampTex[url]=new Promise(ok=>{const im=new Image();im.onload=()=>{const W=im.naturalWidth,H=im.naturalHeight,cv=document.createElement('canvas');cv.width=W;cv.height=H;
    const g=cv.getContext('2d');g.drawImage(im,0,0);const d=g.getImageData(0,0,W,H),a=d.data,seen=new Uint8Array(W*H),st=[];
    const br=a[0],bgG=a[1],bb=a[2],tol=br>200?24:30;   // studio background: white on most photos, black on some
    const white=i=>(a[i*4]>230&&a[i*4+1]>230&&a[i*4+2]>230)||(Math.abs(a[i*4]-br)<tol&&Math.abs(a[i*4+1]-bgG)<tol&&Math.abs(a[i*4+2]-bb)<tol);   // white, or the corner colour (black letterbox)
    for(let x=0;x<W;x++){st.push(x,(H-1)*W+x)}for(let y=0;y<H;y++){st.push(y*W,y*W+W-1)}
    while(st.length){const i=st.pop();if(seen[i]||!white(i))continue;seen[i]=1;const x=i%W,y=(i/W)|0;
      a[i*4]=29;a[i*4+1]=29;a[i*4+2]=31;if(x>0)st.push(i-1);if(x<W-1)st.push(i+1);if(y>0)st.push(i-W);if(y<H-1)st.push(i+W)}
    let x0=W,y0=H,x1=0,y1=0;for(let i=0;i<W*H;i++)if(!seen[i]){const x=i%W,y=(i/W)|0;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
    g.putImageData(d,0,0);if(x1<=x0||y1<=y0){x0=0;y0=0;x1=W-1;y1=H-1}
    const c2=document.createElement('canvas');c2.width=x1-x0+1;c2.height=y1-y0+1;c2.getContext('2d').drawImage(cv,x0,y0,c2.width,c2.height,0,0,c2.width,c2.height);
    const t=new THREE.CanvasTexture(c2);t.anisotropy=renderer.capabilities.getMaxAnisotropy();ok({t,asp:c2.width/c2.height})};
    im.onerror=()=>ok(null);im.src=url});ampTex[url].then(done)}
const cableMat=new THREE.MeshStandardMaterial({map:cableTex,transparent:true,alphaTest:.4,roughness:.75,side:THREE.DoubleSide});
function instanced(geo,list,color0,depthOffset,F,parent){
  if(!list.length)return;const mat=new THREE.MeshStandardMaterial({roughness:.6});
  const im=new THREE.InstancedMesh(geo,mat,list.length);const q=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),yawOf(F.n));
  const m4=new THREE.Matrix4(),col=new THREE.Color();
  list.forEach((p,i)=>{m4.compose(new THREE.Vector3(p.x+F.n.x*(depthOffset+p.dz),p.y,p.z+F.n.z*(depthOffset+p.dz)),q,new THREE.Vector3(p.sx,p.sy,p.sz));im.setMatrixAt(i,m4);col.setHex(p.c);im.setColorAt(i,col)});
  im.castShadow=true;im.receiveShadow=true;parent.add(im);return im}
function buildSection(F,lv,s,parent){
  const cols=Math.max(1,s.cols|0),rows=Math.max(1,s.rows|0),secLen=(s.u1-s.u0)*F.len,lvH=lv.y1-lv.y0,cw=secLen/cols,ch=lvH/rows;
  const at=u=>({x:F.L.x+(F.R.x-F.L.x)*u,z:F.L.z+(F.R.z-F.L.z)*u});const mid=at((s.u0+s.u1)/2);const yaw=yawOf(F.n);
  const put=(m,off,y)=>{m.position.set(mid.x+F.n.x*off,y,mid.z+F.n.z*off);m.rotation.y=yaw;parent.add(m)};
  const cells=[];const pal=PAL[s.kind]||[0x888888];
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const p=at(s.u0+(c+.5)/cols*(s.u1-s.u0));cells.push({x:p.x,z:p.z,yc:lv.y1-(r+.5)*ch,yb:lv.y1-(r+1)*ch,i:r*cols+c,r})}
  const planks=y=>put(box(secLen,.02,.32,0x9c8466),.17,y);
  if(s.kind==='cables'||s.kind==='accessories'){put(box(secLen,lvH*.96,.02,0x2a2a2e),.02,(lv.y0+lv.y1)/2)}
  if(s.kind==='cables'){const h=Math.min(ch*.92,cw*.92/CABLE_ASP),w=h*CABLE_ASP,R=h/2;   // packaged cables hanging on the board
    const im=cells.length?new THREE.InstancedMesh(UNIT.pack,cableMat,cells.length):null;
    if(im){const q=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),yawOf(F.n)),m4=new THREE.Matrix4();
      cells.forEach((p,i)=>{m4.compose(new THREE.Vector3(p.x+F.n.x*.05,p.yc,p.z+F.n.z*.05),q,new THREE.Vector3(w,h,1));im.setMatrixAt(i,m4)});
      im.castShadow=true;parent.add(im)}
    // each coil is one cable from musicminds.ie (filled after the guitars, see hangCables)
    if(im){im.userData.items=[];cableSecs.push({im,F,s,lv,cw,ch,R,cells:cells.map(p=>({x:p.x+F.n.x*.07,y:p.yc,z:p.z+F.n.z*.07}))})}}
  else if(s.kind==='accessories'){instanced(UNIT.box,cells.map(p=>({x:p.x,z:p.z,y:p.yc,sx:cw*.72,sy:ch*.75,sz:.03,dz:0,c:pal[(p.i*7)%pal.length]})),0,.05,F,parent)}
  else if(s.kind==='pedals'){for(let r=0;r<rows;r++)planks(lv.y1-(r+1)*ch+.01);const h=Math.min(ch*.4,.09);instanced(UNIT.box,cells.map(p=>({x:p.x,z:p.z,y:p.yb+.02+h/2,sx:cw*.62,sy:h,sz:.13,dz:0,c:pal[(p.i*5)%pal.length]})),0,.14,F,parent)}
  else if(s.kind==='books'){put(box(secLen,lvH,.36,0x6b5a48),.18,(lv.y0+lv.y1)/2);instanced(UNIT.box,cells.map(p=>({x:p.x,z:p.z,y:p.yb+ch*.45,sx:cw*.86,sy:ch*.8,sz:.2,dz:0,c:pal[(p.i*3)%pal.length]})),0,.3,F,parent)}
  else if(s.kind==='amps'){for(let r=0;r<rows;r++)planks(lv.y1-(r+1)*ch+.01);
    const sec={kind:'amp',F,s,lv,cw,ch,R:ch*.42,cells:[]};
    cells.forEach(p=>{const m=new THREE.Mesh(UNIT.box,[tolex,tolex,tolex,tolex,tolex,tolex]);m.castShadow=m.receiveShadow=true;
      const c={x:p.x+F.n.x*.18,yb:p.yb+.02,z:p.z+F.n.z*.18,maxW:cw*.86,maxH:ch*.84,mesh:m};fitAmp(c,1.25);m.rotation.y=yawOf(F.n);parent.add(m);sec.cells.push(c)});
    cableSecs.push(sec)}
  else if(s.kind==='keyboards'){for(let r=0;r<rows;r++)planks(lv.y1-(r+1)*ch+.01);
    const sec={kind:'kbd',F,s,lv,cw,ch,R:ch*.4,cells:[]};
    cells.forEach(p=>{const m=new THREE.Mesh(UNIT.box,[tolex,tolex,tolex,tolex,tolex,tolex]);m.castShadow=m.receiveShadow=true;m.rotation.order='YXZ';
      const c={x:p.x+F.n.x*.2,yb:p.yb+.02,z:p.z+F.n.z*.2,maxW:cw*.92,maxH:ch*.86,mesh:m};fitKbd(c,3.2);m.rotation.y=yawOf(F.n);parent.add(m);sec.cells.push(c)});
    cableSecs.push(sec)}
  else if(s.kind==='guitars'&&lv===F.d.levels[0]){put(box(secLen,.14,.3,0x1c1c1c),.62,.07)}
}
function buildWorld(L){
  scene.remove(world);world.traverse(o=>{if(o.geometry&&!o.userData.keep&&o.geometry!==UNIT.box&&o.geometry!==UNIT.torus&&o.geometry!==UNIT.pack)o.geometry.dispose()});
  world=new THREE.Group();scene.add(world);guitars=[];byId.clear();G3.reset();cableSecs=[];cableMeshes=[];
  const o=L.outline,H=L.wallH||2.9;
  let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;o.forEach(p=>{x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);z0=Math.min(z0,p.z);z1=Math.max(z1,p.z)});
  const cx=(x0+x1)/2,cz=(z0+z1)/2,span=Math.max(x1-x0,z1-z0,4);
  const fs=new THREE.Shape();o.forEach((p,i)=>i?fs.lineTo(p.x,-p.z):fs.moveTo(p.x,-p.z));
  const floor=new THREE.Mesh(new THREE.ShapeGeometry(fs),floorMat);floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;world.add(floor);
  const lines=[];
  const wallSeg=(a,b)=>{const len=Math.hypot(b.x-a.x,b.z-a.z);if(len<.01)return;const m=new THREE.Mesh(new THREE.BoxGeometry(len,H,.08),wallMat);m.position.set((a.x+b.x)/2,H/2,(a.z+b.z)/2);m.rotation.y=-Math.atan2(b.z-a.z,b.x-a.x);world.add(m);
    lines.push(a.x,0,a.z,b.x,0,b.z,a.x,H,a.z,b.x,H,b.z,a.x,0,a.z,a.x,H,a.z)};
  const S0=SM.surfaces(L);const doors=(L.entrances||[]).map(e=>({e,g:SM.entranceGeom(e,S0)})).filter(x=>x.g);
  o.forEach((p,i)=>{const q=o[(i+1)%o.length];const gaps=doors.filter(x=>x.e.host==='o:'+p.id).map(x=>[x.g.t0,x.g.t1]).sort((a,b)=>a[0]-b[0]);
    const P=t=>({x:p.x+(q.x-p.x)*t,z:p.z+(q.z-p.z)*t});let c=0;gaps.forEach(([a,b])=>{if(a>c)wallSeg(P(c),P(a));c=Math.max(c,b)});if(c<1)wallSeg(P(c),P(1))});
  (L.walls||[]).forEach(w=>wallSeg(w.a,w.b));
  doors.forEach(({g})=>{const yaw=Math.atan2(g.b.x-g.a.x,g.b.z-g.a.z);
    const mat=box(g.w,.012,.9,0x2a2622);mat.position.set(g.c.x+g.n.x*.45,.006,g.c.z+g.n.z*.45);mat.rotation.y=yaw+Math.PI/2;world.add(mat);
    const fr=new THREE.MeshStandardMaterial({color:0xd90e25,roughness:.5});[g.a,g.b].forEach(p=>{const post=new THREE.Mesh(new THREE.BoxGeometry(.08,H*.82,.12),fr);post.position.set(p.x,H*.41,p.z);world.add(post)});
    const lint=new THREE.Mesh(new THREE.BoxGeometry(.08,.08,g.w+.08),fr);lint.position.set(g.c.x,H*.82,g.c.z);lint.rotation.y=yaw;world.add(lint);
    const arrow=new THREE.Mesh(new THREE.ConeGeometry(.22,.5,3),new THREE.MeshStandardMaterial({color:0xd90e25}));arrow.rotation.set(Math.PI/2,0,0);
    const ag=new THREE.Group();ag.add(arrow);ag.position.set(g.c.x+g.n.x*.5,.03,g.c.z+g.n.z*.5);ag.rotation.y=Math.atan2(g.n.x,g.n.z);arrow.scale.set(1,1,.15);world.add(ag);
    label('Entrance',g.c.x-g.n.x*.3,H*.82+.55,g.c.z-g.n.z*.3,1.5,true)});
  const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.Float32BufferAttribute(lines,3));world.add(new THREE.LineSegments(lg,lineMat));
  (L.fixtures||[]).forEach(f=>{const m=box(f.w,f.h||1,f.d,f.kind==='island'?0xd9b98c:0x4a4038);m.position.set(f.x,(f.h||1)/2,f.z);world.add(m);
    if(f.kind!=='island'&&f.name)label(f.name,f.x,(f.h||1)+.5,f.z,1.4)});
  const S=SM.surfaces(L);
  L.displays.forEach((d,di)=>{const F=SM.displayFrame(d,S);if(!F)return;F.d=d;d._F=F;
    const top=SM.wallTop(d),mid={x:(F.L.x+F.R.x)/2,z:(F.L.z+F.R.z)/2};
    if(!d.host.startsWith('f:')){const p=box(F.len,top,.03,0xd9c4a0);p.position.set(mid.x+F.n.x*.02,top/2,mid.z+F.n.z*.02);p.rotation.y=yawOf(F.n);world.add(p)}
    d.levels.forEach(lv=>lv.sections.forEach(s=>buildSection(F,lv,s,world)));
    label('Column '+(di+1),mid.x+F.n.x*.4,top+.45,mid.z+F.n.z*.4,1.7)});
  // guitars
  const slots=SM.slots(L);STOCK.forEach(it=>{it.col=null;it.pos=null;it.slot=null});
  const {placed}=SM.assign(GUIT().filter(it=>it.instore>0),slots);
  placed.forEach(({it,sl})=>{it.col=sl.col;it.pos=sl.pos;it.slot=sl;const F=sl.d._F;if(!F)return;const lv=sl.d.levels[sl.li];
    const p={x:F.L.x+(F.R.x-F.L.x)*sl.u,z:F.L.z+(F.R.z-F.L.z)*sl.u};
    const g=makeGuitar(it);const Lg=g.userData.top;const stand=sl.li===0&&sl.row===0;const out=stand?.62:.3;
    g.position.set(p.x+F.n.x*out,stand?lv.y0+.04:Math.max(.02,sl.rowTop-.03-Lg),p.z+F.n.z*out);
    const fd=SM.faceDir(F,sl.s);g.rotation.y=Math.atan2(fd.x,fd.z);
    g.userData.home={p:g.position.clone(),ry:g.rotation.y,nrm:[F.n.x,F.n.z],r:[fd.side.x,fd.side.z],sign:fd.sign};
    world.add(g);guitars.push(g);byId.set(idOf(it),g)});
  hangCables(L,slots);
  HOME={pos:new THREE.Vector3(cx-span*.6,span*1.0,cz+span*.95),tgt:new THREE.Vector3(cx,.8,cz)};
  if(doors.length){const g=doors[0].g;HOME={pos:new THREE.Vector3(g.c.x-g.n.x*span*.55,span*.85,g.c.z-g.n.z*span*.55),tgt:new THREE.Vector3(cx,.8,cz)}}
  TOP={pos:new THREE.Vector3(cx,span*1.55,cz+.05),tgt:new THREE.Vector3(cx,0,cz)};
  sun.position.set(cx+5,14,cz-2);sun.target.position.set(cx,0,cz);Object.assign(sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span});sun.shadow.camera.updateProjectionMatrix();
  $('legend').innerHTML=L.displays.map((d,i)=>`<button data-col="${i+1}" title="${esc(d.name)}">C${i+1}</button>`).join('');
}

/* ---------- highlight ---------- */
const AC=0xd90e25;
const beacon=new THREE.Group();scene.add(beacon);beacon.visible=false;
const cone=new THREE.Mesh(new THREE.ConeGeometry(.13,.3,24),new THREE.MeshStandardMaterial({color:AC,emissive:AC,emissiveIntensity:.5}));cone.rotation.x=Math.PI;beacon.add(cone);
const beam=new THREE.Mesh(new THREE.CylinderGeometry(.22,.22,1,32,1,true),new THREE.MeshBasicMaterial({color:AC,transparent:true,opacity:.13,depthWrite:false,side:THREE.DoubleSide}));beacon.add(beam);
const ring=new THREE.Mesh(new THREE.RingGeometry(.3,.4,48),new THREE.MeshBasicMaterial({color:AC,transparent:true,opacity:.85,side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;beacon.add(ring);
const glow=new THREE.PointLight(AC,0,2.2);beacon.add(glow);   // lights the shelf around it, not the selected item (which keeps its true colours)
/* Spotlight on the selection: the scene fades 20% darker and the selected item (layer 1) is drawn on top at full brightness. */
const DIM=.2;let dimLevel=0,dimLast=0,hiObj=null;
const dimCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1),dimScene=new THREE.Scene();
const dimMat=new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:0,depthTest:false,depthWrite:false});
dimScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),dimMat));
function setHi(o){if(hiObj&&hiObj!==o)hiObj.traverse(x=>x.layers.set(0));hiObj=o;if(o)o.traverse(x=>x.layers.set(1));if(tag)tag.layers.set(o?1:0)}   // its position tag stays bright too
function draw(now){const target=selected&&beacon.visible&&hiObj?DIM:0,dt=Math.min(.1,(now-(dimLast||now))/1000);dimLast=now;
  dimLevel=reduced?target:dimLevel+(target-dimLevel)*Math.min(1,dt*7);if(Math.abs(dimLevel-target)<.002)dimLevel=target;
  renderer.autoClear=true;renderer.render(scene,camera);
  if(!hiObj)return;
  renderer.autoClear=false;
  if(dimLevel>0){dimMat.opacity=dimLevel;renderer.render(dimScene,dimCam)}
  renderer.clearDepth();const su=renderer.shadowMap.autoUpdate;renderer.shadowMap.autoUpdate=false;
  const bg=scene.background;scene.background=null;   // a colour background would clear the frame
  camera.layers.set(1);renderer.render(scene,camera);camera.layers.set(0);scene.background=bg;renderer.shadowMap.autoUpdate=su;renderer.autoClear=true}
let tag=null,tween=null,selT=0;
function flyTo(pos,tgt,ms=1000){if(reduced){camera.position.copy(pos);controls.target.copy(tgt);return}tween={p0:camera.position.clone(),t0:controls.target.clone(),p1:pos.clone(),t1:tgt.clone(),s:performance.now(),ms}}
function flyColumn(n){const d=LAYOUT&&LAYOUT.displays[n-1];if(!d||!d._F)return;const F=d._F;const mx=(F.L.x+F.R.x)/2,mz=(F.L.z+F.R.z)/2;const back=2.7;
  flyTo(new THREE.Vector3(mx+F.n.x*back,3.6,mz+F.n.z*back),new THREE.Vector3(mx,1.2,mz))}
function unhighlight(){setHi(null);if(!selected)return;const g=byId.get(idOf(selected));if(!g)return;g.userData.mats.forEach(m=>m.emissive.setRGB(EM,EM,EM));const h=g.userData.home;g.position.copy(h.p);g.rotation.y=h.ry;
  const mesh=g.children[0];if(mesh.userData.orig){mesh.material.forEach(m=>m.dispose());mesh.material=mesh.userData.orig;delete mesh.userData.orig}mesh.visible=true;
  const ph=g.userData.photo;if(ph){ph.visible=false;ph.material.opacity=0}}
/* Selected guitar: the model fades into its real photo. The model gets its own copy of its materials so the fade leaves the others alone. */
function toPhoto(g){const mesh=g.children[0];
  if(!mesh.userData.orig){mesh.userData.orig=mesh.material;mesh.material=mesh.material.map(m=>{const c=m.clone();c.transparent=true;return c})}
  if(!g.userData.photo){g.userData.photo=G3.photo(g.userData.it);g.add(g.userData.photo)}
  try{const hd=g.userData.photo.userData.hd;if(hd)hd()}catch(e){}}   // HD photo is a bonus: never let it stop the selection
const pop=$('gpop');let popOn=false;
function showPop(on){popOn=on;pop.classList.toggle('show',on);if(!on)pop.style.visibility='hidden'}
const lerpAng=(a,b,t)=>{let d=((b-a+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;return a+d*t};
const _pv=new THREE.Vector3();
/* The details panel sits beside the guitar and never on it: it tries right, left, below, above the guitar's on-screen box.
   When no side has room, the panel waits hidden and the camera pans (or steps back) until one does. */
const _bb=new THREE.Box3(),_c=new THREE.Vector3();let userMoving=false;
controls.addEventListener('start',()=>{userMoving=true});controls.addEventListener('end',()=>{userMoving=false});
function screenBox(g,W,H){_bb.setFromObject(g);let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  for(let k=0;k<8;k++){_c.set(k&1?_bb.max.x:_bb.min.x,k&2?_bb.max.y:_bb.min.y,k&4?_bb.max.z:_bb.min.z).project(camera);if(_c.z>1)return null;
    const x=(_c.x+1)/2*W,y=(1-_c.y)/2*H;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
  return{x0,y0,x1,y1}}
function placePop(g){const W=map.clientWidth,H=map.clientHeight,m=8;
  pop.classList.toggle('compact',W<560);const gap=W<560?10:16,pw=pop.offsetWidth,ph=pop.offsetHeight;
  const b=screenBox(g,W,H);if(!b){pop.style.visibility='hidden';return}
  const cy=Math.max(m,Math.min(H-ph-m,(b.y0+b.y1)/2-ph/2)),cx=Math.max(m,Math.min(W-pw-m,(b.x0+b.x1)/2-pw/2));
  const opts=[[b.x1+gap,cy],[b.x0-gap-pw,cy],[cx,b.y1+gap],[cx,b.y0-gap-ph]];
  const fit=opts.find(([x,y])=>x>=m&&y>=m&&x+pw<=W-m&&y+ph<=H-m);
  if(fit){pop.style.left=fit[0]+'px';pop.style.top=fit[1]+'px';pop.style.visibility='visible';return}
  pop.style.visibility='hidden';
  if(tween||userMoving)return;
  // make room: step back if the guitar plus the panel cannot fit side by side, else slide the guitar to the side that needs the least
  const bw=b.x1-b.x0,toTgt=controls.target.clone().sub(camera.position),dist=g.position.distanceTo(camera.position);
  if(bw+gap+pw+2*m>W||b.y1-b.y0>H-2*m){camera.position.addScaledVector(toTgt,-.04);return}
  const needR=(b.x1+gap+pw)-(W-m),needL=m-(b.x0-gap-pw),px=needR<=needL?needR:-needL;   // px > 0: move the guitar left on screen
  const perPx=2*dist*Math.tan(camera.fov*Math.PI/360)/H,right=toTgt.normalize().cross(camera.up).normalize();
  const step=right.multiplyScalar(px*perPx*.25+Math.sign(px)*.002);camera.position.add(step);controls.target.add(step)}
/* Cables: the coils on cable sections are the cables listed on musicminds.ie, in the site's order.
   Positions continue after the column's guitar positions. Spare coils (more cells than cables) are hidden. */
let cableSecs=[],cableMeshes=[];
function hangCables(L,slots){
  const queue=STOCK.filter(isCable),amps=STOCK.filter(isAmp),kbds=STOCK.filter(isKbd);queue.concat(amps,kbds).forEach(it=>{it.cell=null;it.mesh=null});let k=0,ka=0,kk=0;const m4=new THREE.Matrix4();
  cableSecs.forEach(cs=>{const di=L.displays.indexOf(cs.F.d),col=di+1;
    let pos=slots.filter(sl=>sl.col===col).length+cableSecs.filter(o=>o!==cs&&o.F.d===cs.F.d&&cableSecs.indexOf(o)<cableSecs.indexOf(cs)).reduce((n,o)=>n+o.cells.length,0);
    if(cs.kind==='amp'||cs.kind==='kbd'){const kb=cs.kind==='kbd';cs.cells.forEach((c,i)=>{const it=kb?kbds[kk++]:amps[ka++];if(!it)return;
        it.col=col;it.pos=++pos;it.cell={...c,cs,i};it.mesh=c.mesh;c.mesh.userData.it=it;cableMeshes.push(c.mesh);
        ampTexture(it.img,r=>{if(!r||c.mesh.userData.it!==it)return;const front=new THREE.MeshStandardMaterial({map:r.t,roughness:.55});
          c.mesh.material=kb?[tolex,tolex,front,tolex,tolex,tolex]:[tolex,tolex,tolex,tolex,front,tolex];(kb?fitKbd:fitAmp)(c,r.asp);it.cell.y=c.y;it.cell.h=c.h})});return}
    cs.cells.forEach((c,i)=>{const it=queue[k++];
      if(!it){cs.im.getMatrixAt(i,m4);m4.scale(new THREE.Vector3(0,0,0));cs.im.setMatrixAt(i,m4);return}
      it.col=col;it.pos=++pos;it.cell={...c,cs,i};cs.im.userData.items[i]=it});
    cs.im.instanceMatrix.needsUpdate=true;cableMeshes.push(cs.im)})}
let cableAnchor=null;
function selectCable(it,fly){const c=it.cell,F=c.cs.F,n=F.n;
  if(cableAnchor&&!cableAnchor.userData.it)world.remove(cableAnchor);
  if(it.mesh)return selectAmp(it,fly);
  cableAnchor=new THREE.Mesh(new THREE.BoxGeometry(c.cs.R*2.4,c.cs.R*2.4,.12),new THREE.MeshBasicMaterial({visible:false}));cableAnchor.raycast=()=>{};
  cableAnchor.position.set(c.x,c.y,c.z);cableAnchor.rotation.y=yawOf(n);world.add(cableAnchor);
  const px=c.x+n.x*.1,pz=c.z+n.z*.1,top=c.y+c.cs.R;
  beacon.visible=true;beacon.position.set(px,0,pz);selT=performance.now();
  cone.position.y=top+.32;beam.scale.y=top+.15;beam.position.y=(top+.15)/2;ring.position.y=.012;glow.position.y=c.y;glow.intensity=1.4;
  if(tag)world.remove(tag);tag=label('C'+it.col+' · P'+it.pos,px,top+.6,pz,1.1,true);
  if(fly){const tgt=new THREE.Vector3(c.x,c.y,c.z),near=map.clientWidth<560?.8:1,pos=new THREE.Vector3(c.x+n.x*2.6*near,c.y+1.0*near,c.z+n.z*2.6*near);
    if(map.clientWidth<560){const dir=tgt.clone().sub(pos),dist=dir.length(),right=dir.normalize().cross(new THREE.Vector3(0,1,0)).normalize();
      const k=.5*dist*Math.tan(camera.fov*Math.PI/360)*camera.aspect;pos.addScaledVector(right,k);tgt.addScaledVector(right,k)}
    flyTo(pos,tgt)}
  $('gWhere').textContent='Column '+it.col+' · Position '+it.pos;
  $('gRow').textContent=F.d.name+' · '+SM.levelName(F.d,c.cs.F.d.levels.indexOf(c.cs.lv))+' level · Cables';
  const R=c.cs.R,hi=new THREE.Mesh(UNIT.pack,new THREE.MeshStandardMaterial({map:cableTex,transparent:true,alphaTest:.4,roughness:.6,emissive:0xffffff,emissiveMap:cableTex,emissiveIntensity:.25,side:THREE.DoubleSide}));
  hi.scale.set(R*2*CABLE_ASP*1.12,R*2*1.12,1);hi.position.set(0,0,.08);hi.raycast=()=>{};cableAnchor.add(hi);
  setHi(cableAnchor);
  showPop(true)}
function selectAmp(it,fly){const c=it.cell,F=c.cs.F,n=F.n;cableAnchor=it.mesh;
  const px=c.x+n.x*.25,pz=c.z+n.z*.25,top=c.y+(c.h||c.cs.R)/2;
  beacon.visible=true;beacon.position.set(px,0,pz);selT=performance.now();
  cone.position.y=top+.32;beam.scale.y=top+.15;beam.position.y=(top+.15)/2;ring.position.y=.012;glow.position.y=c.y;glow.intensity=1.4;
  if(tag)world.remove(tag);tag=label('C'+it.col+' · P'+it.pos,px,top+.6,pz,1.1,true);
  if(fly){const tgt=new THREE.Vector3(c.x,c.y,c.z),near=map.clientWidth<560?.8:1,pos=new THREE.Vector3(c.x+n.x*3*near,c.y+1.0*near,c.z+n.z*3*near);
    if(map.clientWidth<560){const dir=tgt.clone().sub(pos),dist=dir.length(),right=dir.normalize().cross(new THREE.Vector3(0,1,0)).normalize();
      const k=.5*dist*Math.tan(camera.fov*Math.PI/360)*camera.aspect;pos.addScaledVector(right,k);tgt.addScaledVector(right,k)}
    flyTo(pos,tgt)}
  $('gWhere').textContent='Column '+it.col+' · Position '+it.pos;
  $('gRow').textContent=F.d.name+' · '+SM.levelName(F.d,F.d.levels.indexOf(c.cs.lv))+' level · '+(c.cs.kind==='kbd'?'Keyboards':'Amps');
  setHi(it.mesh);showPop(true)}
function select(it,fly=true){
  unhighlight();selected=it;
  $('cName').textContent=$('gName').textContent=it.title;$('cImg').src=thumb(it);$('cImg').alt=it.title;
  const gi=$('gImg');gi.hidden=!isShelf(it);if(isShelf(it)){gi.src=thumb(it);gi.alt=it.title}
  $('cMeta').textContent=TYPE_LABEL[it.type]+' · '+price(it);$('gMeta').textContent=TYPE_LABEL[it.type];$('gPrice').textContent=price(it);$('cLink').href=$('gLink').href=safeUrl(it.url);
  const card=$('card');card.classList.remove('show');showPop(false);
  nav.querySelectorAll('.it').forEach(b=>b.classList.toggle('on',b.dataset.id===idOf(it)));
  if(isShelf(it)&&it.cell){selectCable(it,fly);if(location.hash!=='#'+idOf(it))history.replaceState(null,'','#'+idOf(it));return}
  const g=byId.get(idOf(it));
  if(!g){void card.offsetWidth;card.classList.add('show');beacon.visible=false;if(tag){world.remove(tag);tag=null}$('cWhere').textContent=it.availability==='INSTORAGE'?'In the stockroom':'In the shop';$('cRow').textContent=it.availability==='INSTORAGE'?'Not on the shop floor. Ask a member of staff and they will bring it out for you.':'It is in the shop but not on a mapped display. Ask a member of staff.';return}
  const sl=it.slot,h=g.userData.home,OUT=.38,px=h.p.x+h.nrm[0]*OUT,pz=h.p.z+h.nrm[1]*OUT;
  const top=h.p.y+g.userData.top,mid=h.p.y+g.userData.top*.45;
  beacon.visible=true;beacon.position.set(px,0,pz);selT=performance.now();
  cone.position.y=top+.32;beam.scale.y=top+.15;beam.position.y=(top+.15)/2;ring.position.y=.012;glow.position.y=mid;glow.intensity=1.4;
  if(tag)world.remove(tag);tag=label('C'+it.col+' · P'+it.pos,px,top+.78,pz,1.1,true);
  if(fly){const tgt=new THREE.Vector3(px,mid,pz);const near=map.clientWidth<560?.68:1,fwd=(h.sign?1.9:2.8)*near,sd=(h.sign?2.3:.4)*near;const pos=new THREE.Vector3(tgt.x+h.nrm[0]*fwd+h.r[0]*sd,mid+.75*near,tgt.z+h.nrm[1]*fwd+h.r[1]*sd);
    if(map.clientWidth<560){const dir=tgt.clone().sub(pos),dist=dir.length(),right=dir.normalize().cross(new THREE.Vector3(0,1,0)).normalize();
      const halfW=dist*Math.tan(camera.fov*Math.PI/360)*camera.aspect,k=.5*halfW;pos.addScaledVector(right,k);tgt.addScaledVector(right,k)}
    flyTo(pos,tgt)}
  $('gWhere').textContent='Column '+it.col+' · Position '+it.pos;
  $('gRow').textContent=sl.d.name+' · '+SM.levelName(sl.d,sl.li)+' level'+(sl.s.label?' · '+sl.s.label:'');
  showPop(true);toPhoto(g);setHi(g);
  if(fly&&innerWidth<=760&&map.getBoundingClientRect().top<0)map.scrollIntoView({behavior:reduced?'auto':'smooth',block:'start'});
  if(location.hash!=='#'+idOf(it))history.replaceState(null,'','#'+idOf(it));
}
function clearSel(){unhighlight();selected=null;if(cableAnchor){if(!cableAnchor.userData.it)world.remove(cableAnchor);cableAnchor=null}beacon.visible=false;if(tag){world.remove(tag);tag=null}$('card').classList.remove('show');showPop(false);
  nav.querySelectorAll('.it.on').forEach(b=>b.classList.remove('on'));if(/^#(c\d|item-)/.test(location.hash))try{history.replaceState(null,'',location.pathname+location.search)}catch(e){}}
$('cardx').onclick=$('gx').onclick=clearSel;
$('legend').onclick=e=>{const b=e.target.closest('button');if(!b)return;const n=+b.dataset.col;view={level:'col',col:n};q.value='';render();flyColumn(n)};
const setTool=id=>['v3d','vtop'].forEach(k=>$(k).classList.toggle('on',k===id));
$('v3d').onclick=()=>{setTool('v3d');flyTo(HOME.pos,HOME.tgt)};
$('vtop').onclick=()=>{setTool('vtop');flyTo(TOP.pos,TOP.tgt)};
/* Dark button: darkens the 3D floor's background (remembered on this device) */
const dimBtn=$('vdim');
function setDim(on){map.classList.toggle('dim',on);dimBtn.classList.toggle('on',on);dimBtn.setAttribute('aria-pressed',on);dimBtn.querySelector('span').textContent=on?'Light':'Dark';
  dimBtn.title=on?'Lighten the background':'Darken the background';try{localStorage.setItem('mapDim',on?'1':'0')}catch(e){}themeColors()}
dimBtn.onclick=()=>setDim(!map.classList.contains('dim'));
$('vreset').onclick=()=>{setTool('v3d');clearSel();flyTo(HOME.pos,HOME.tgt)};

/* picking */
const ray=new THREE.Raycaster(),ptr=new THREE.Vector2();ray.layers.enableAll();let down=null;const tip=$('tip');
function pick(e){const r=cv.getBoundingClientRect();ptr.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(ptr,camera);
  const hit=ray.intersectObjects(guitars.concat(cableMeshes),true)[0];if(!hit)return null;
  if(hit.object.userData.items){const it=hit.object.userData.items[hit.instanceId];return it?{userData:{it}}:null}
  let o=hit.object;while(o&&!o.userData.it)o=o.parent;return o}
cv.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY]});
cv.addEventListener('pointerup',e=>{if(down&&Math.hypot(e.clientX-down[0],e.clientY-down[1])<6){const o=pick(e);if(o)select(o.userData.it)}down=null});
cv.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse'||e.buttons)return;const o=pick(e);cv.style.cursor=o?'pointer':'';
  if(o){const it=o.userData.it,r=map.getBoundingClientRect();tip.textContent=it.title+' · '+code(it);tip.style.left=(e.clientX-r.left)+'px';tip.style.top=(e.clientY-r.top)+'px';tip.style.display='block'}else tip.style.display='none'});
cv.addEventListener('pointerleave',()=>tip.style.display='none');

function size(){const w=map.clientWidth,h=map.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}
new ResizeObserver(size).observe(map);size();
try{if(localStorage.getItem('mapDim')==='1')setDim(true)}catch(e){}
themeColors();new MutationObserver(themeColors).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',themeColors);
const ease=t=>t<.5?4*t*t*t:1-(-2*t+2)**3/2;
function loop(now){requestAnimationFrame(loop);if(map.offsetParent===null)return;
  if(tween){const k=Math.min(1,(now-tween.s)/tween.ms),e=ease(k);camera.position.lerpVectors(tween.p0,tween.p1,e);controls.target.lerpVectors(tween.t0,tween.t1,e);if(k===1)tween=null}
  G3.update(camera);
  if(selected&&beacon.visible){const p=(Math.sin(now/260)+1)/2;const g=byId.get(idOf(selected));
    if(g){const mesh=g.children[0],ph=g.userData.photo,h=g.userData.home;
      const k=Math.min(1,(now-selT)/600),e=ease(k);g.position.set(h.p.x+h.nrm[0]*.38*e,h.p.y,h.p.z+h.nrm[1]*.38*e);
      const f=reduced?1:Math.min(1,Math.max(0,(now-selT-450)/700)),fe=ease(f);
      mesh.material[0].emissive.setRGB(EM+.45*p*(1-fe),EM+.08*p*(1-fe),Math.max(0,EM-.1*p*(1-fe)));
      mesh.material.forEach(m=>m.opacity=1-fe);mesh.visible=fe<1;if(g.children[1])g.children[1].visible=false;
      if(ph){ph.visible=fe>0;ph.material.opacity=fe}
      const face=Math.atan2(camera.position.x-g.position.x,camera.position.z-g.position.z);
      g.rotation.y=lerpAng(h.ry+(reduced?0:Math.sin((now-selT)/1100)*.4*e*(1-fe)),face,fe);
      if(popOn)placePop(g)}
    else if(cableAnchor&&popOn)placePop(cableAnchor);
    if(!reduced){cone.position.y+=Math.sin(now/300)*.0025;ring.scale.setScalar(1+p*.25);ring.material.opacity=.9-p*.5}}
  controls.update();draw(now)}
requestAnimationFrame(loop);

function fromHash(){const h=location.hash.slice(1);if(!h||h==='editor')return;const it=STOCK.find(x=>idOf(x)===h);if(it&&it!==selected)select(it)}
addEventListener('hashchange',fromHash);

let first=true;
function setLayout(L,name){
  const keep=selected&&selected.id;clearSel();LAYOUT=SM.clone(L);SM.finder.mapName=name||'';buildWorld(LAYOUT);
  if(view.level==='col'&&!LAYOUT.displays[view.col-1])view={level:'root'};render();size();
  if(first){camera.position.copy(HOME.pos);controls.target.copy(HOME.tgt);first=false;fromHash()}
  else if(keep){const it=STOCK.find(x=>x.id===keep);if(it)select(it,false)}
  const l=$('load');if(l)l.remove();
}
SM.finder.setLayout=setLayout;SM.finder.resize=size;
SM.finder.selectedId=()=>selected?String(selected.id):'';
SM.finder.selectById=id=>{const it=STOCK.find(x=>String(x.id)===String(id));if(it){if(innerWidth<=760)map.scrollIntoView({behavior:reduced?'auto':'smooth',block:'start'});select(it)}return it};
SM.finder.item=id=>STOCK.find(x=>String(x.id)===String(id));
const shelfList=k=>fetch('/api/shelf/'+k).then(r=>r.ok?r.json():{items:[]}).catch(()=>({items:[]}));
SM.finder.ready=Promise.all([fetch('/api/catalog').then(r=>{if(!r.ok)throw 0;return r.json()}),shelfList('cables'),shelfList('amps'),shelfList('keyboards')])
  .then(([d,c,a,kb])=>{STOCK=(d.items||[]).concat((c.items||[]).map(x=>({...x,id:'cb'+x.id,type:'cable',instore:1})),(a.items||[]).map(x=>({...x,id:'am'+x.id,type:'amp',instore:1})),(kb.items||[]).map(x=>({...x,id:'kb'+x.id,type:'keyboard',instore:1})));STOCK.forEach(it=>{delete it.col;delete it.pos})})
  .catch(()=>{const l=$('load');if(l)l.textContent='The catalog could not load. Reload the page to try again.'});
})();
