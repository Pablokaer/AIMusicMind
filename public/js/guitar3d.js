/* Guitar 3D models built from each product photo's silhouette.
   The photo outline (it.full) and body outline (it.body) are normalised: x in [0, it.asp], y in [0, 1], y = 1 at the headstock tip.
   From the outline we find the neck's centre line, taper, nut and joint, then build real parts:
   a bevelled body, a C-shaped neck whose fretboard sits on the top (not in the middle of the body), a heel on
   acoustic-type instruments, an angled headstock, frets, nut, bridge and saddle, tuners and strings.
   Every face that looks at the front takes the photo, projected straight on, so each model keeps its own finish.
   Group axes: +z is the front of the guitar, y = 0 at the bottom, body centred on z = 0. */
(function(){
'use strict';
const SM=window.SM=window.SM||{};
if(!window.THREE)return;

/* Real sizes (metres) per type. L length, D body depth, rise fretboard surface above the top, nd neck depth (fretboard included),
   tf fretboard thickness, jf fret at the body joint, lf last fret, n strings, tilt headstock angle (deg, symmetric headstocks only),
   bridge kind, bw bridge spread of the strings, bh string height over the top at the bridge, bev body edge radius. */
const T={
  electric: {L:1.00,D:.045,rise:.007,nd:.022,tf:.006,jf:16,lf:22,n:6,heel:0,tilt:14,bridge:'metal',bw:.052,bh:.012,bev:.007},
  bass:     {L:1.16,D:.045,rise:.007,nd:.024,tf:.006,jf:15,lf:20,n:4,heel:0,tilt:12,bridge:'metal',bw:.057,bh:.014,bev:.007},
  acoustic: {L:1.03,D:.110,rise:.007,nd:.022,tf:.006,jf:14,lf:20,n:6,heel:1,tilt:13,bridge:'wood', bw:.054,bh:.011,bev:.004},
  electro:  {L:1.03,D:.105,rise:.007,nd:.022,tf:.006,jf:14,lf:20,n:6,heel:1,tilt:13,bridge:'wood', bw:.054,bh:.011,bev:.004},
  classical:{L:1.00,D:.095,rise:.007,nd:.023,tf:.006,jf:12,lf:19,n:6,heel:1,tilt:12,bridge:'wood', bw:.058,bh:.012,bev:.004},
  ukulele:  {L:.56, D:.065,rise:.006,nd:.018,tf:.005,jf:12,lf:15,n:4,heel:1,tilt:10,bridge:'wood', bw:.040,bh:.009,bev:.003},
  banjo:    {L:.96, D:.075,rise:.008,nd:.020,tf:.006,jf:17,lf:22,n:5,heel:1,tilt:10,bridge:'banjo',bw:.045,bh:.016,bev:.004}};
const NECK_WOOD={electric:0xd2a466,bass:0xc99a5c,acoustic:0x6e4127,electro:0x6e4127,classical:0x7a4a2a,ukulele:0x6a3f25,banjo:0x5a3a22};
const PHOTO=0,RIM=1,NECK=2,METAL=3,IVORY=4,DARK=5;
const EM=.26;                                   // base glow of the photo, so prints read like the product shots
const frac=k=>1-Math.pow(2,-k/12);              // distance of fret k from the nut, as a share of the scale length

/* ---------- outline helpers (normalised units) ---------- */
function xsAt(f,y){const xs=[],n=f.length;
  for(let i=0;i<n;i+=2){const x1=f[i],y1=f[i+1],x2=f[(i+2)%n],y2=f[(i+3)%n];if((y1<=y&&y2>y)||(y2<=y&&y1>y))xs.push(x1+(y-y1)/(y2-y1)*(x2-x1))}
  return xs.sort((a,b)=>a-b)}
function span(f,y){const xs=xsAt(f,y);if(xs.length<2)return null;const l=xs[0],r=xs[xs.length-1];return{l,r,w:r-l,c:(l+r)/2}}
function spanAround(f,y,c){const xs=xsAt(f,y);let best=null;            // the filled interval holding x = c (or nearest to it)
  for(let i=0;i+1<xs.length;i+=2){const l=xs[i],r=xs[i+1],d=c<l?l-c:c>r?c-r:0;if(!best||d<best.d)best={l,r,w:r-l,c:(l+r)/2,d}}
  return best}
function vcross(f,x){let top=-1;const n=f.length;            // highest point where the outline crosses the vertical line at x
  for(let i=0;i<n;i+=2){const x1=f[i],y1=f[i+1],x2=f[(i+2)%n],y2=f[(i+3)%n];
    if((x1<=x&&x2>x)||(x2<=x&&x1>x)){const y=y1+(x-x1)/(x2-x1)*(y2-y1);if(y>top)top=y}}
  return top}
function clipAbove(f,yc){const out=[],n=f.length;           // Sutherland–Hodgman: keep y >= yc
  for(let i=0;i<n;i+=2){const ax=f[i],ay=f[i+1],bx=f[(i+2)%n],by=f[(i+3)%n],ain=ay>=yc,bin=by>=yc;
    if(ain)out.push(ax,ay);
    if(ain!==bin){const t=(yc-ay)/(by-ay);out.push(ax+t*(bx-ax),yc)}}
  return out}
function fit(pts){let n=0,sx=0,sy=0,sxx=0,sxy=0;pts.forEach(([x,y])=>{n++;sx+=x;sy+=y;sxx+=x*x;sxy+=x*y});
  const d=n*sxx-sx*sx;if(!n||Math.abs(d)<1e-12)return null;const b=(n*sxy-sx*sy)/d;return{a:(sy-b*sx)/n,b}}
const median=a=>{const s=a.slice().sort((p,q)=>p-q);return s.length?s[s.length>>1]:0};

/* Where the neck is, in normalised units, or null when the outline does not show one clearly. */
function analyse(it){
  const f=it.full,b=it.body;if(!f||f.length<12||!b||b.length<8)return null;
  let ytop=0,ybot=1,yb=0,bmin=1;
  for(let i=1;i<f.length;i+=2){ytop=Math.max(ytop,f[i]);ybot=Math.min(ybot,f[i])}
  for(let i=1;i<b.length;i+=2){yb=Math.max(yb,b[i]);bmin=Math.min(bmin,b[i])}
  const step=.004,prof=[];for(let y=ybot+step/2;y<ytop;y+=step){const s=span(f,y);if(s)prof.push({y,...s})}
  // the neck is the narrowest long stretch above the body: a low percentile of widths finds it past horns and shoulders
  const up=prof.filter(p=>p.y>yb+.02&&p.y<ytop-.03).map(p=>p.w).sort((a,b)=>a-b);
  const w0=up[Math.floor(up.length*.3)];if(!(w0>.012&&w0<.14))return null;
  const c0=median(prof.filter(p=>p.y>yb&&p.w<w0*1.2).map(p=>p.c));
  const neck=prof.map(p=>{const s=spanAround(f,p.y,c0);return{y:p.y,w:s.w,c:s.c,ow:p.w}});
  // neck starts at the first run of narrow samples above the body; the nut is the first clear widening after that
  let i0=neck.findIndex((p,i)=>p.y>yb-.06&&neck.slice(i,i+6).length===6&&neck.slice(i,i+6).every(q=>q.w<w0*1.25));
  if(i0<0)return null
  let yn=ytop-.004;
  let ic=i0;while(ic<neck.length-6&&!neck.slice(ic,ic+6).every(q=>q.ow<w0*1.25))ic++;   // past the horns: outer outline is just the neck
  for(let i=ic+12;i<neck.length-2;i++){if(neck[i].ow>w0*1.32&&neck[i+1].ow>w0*1.32&&neck[i+2].ow>w0*1.25){yn=neck[i].y-step;break}}
  const neckPts=neck.filter(p=>p.y>=neck[i0].y&&p.y<yn-.015&&p.w<w0*1.25);
  if(neckPts.length<10)return null
  const cf=fit(neckPts.map(p=>[p.y,p.c])),wf=fit(neckPts.map(p=>[p.y,p.w]));if(!cf||!wf)return null;
  const cx=y=>cf.a+cf.b*y,ww=y=>Math.max(w0*.6,wf.a+wf.b*y);
  // joint: where the body outline crosses the neck's centre line (between the horns on an electric)
  let yj=Math.max(vcross(b,cx(yb)-ww(yb)*.25),vcross(b,cx(yb)+ww(yb)*.25));
  if(!(yj>bmin))yj=yb;
  if(yn-yj<.15)return null
  return{ytop,ybot,yb,bmin,yj,yn,cx,ww,w0}}

/* ---------- triangle buckets, one per material ---------- */
function Buckets(n){this.b=Array.from({length:n},()=>({p:[],n:[],u:[]}))}
Buckets.prototype.tri=function(m,P,N,U){const k=this.b[m];for(let i=0;i<3;i++){k.p.push(P[i].x,P[i].y,P[i].z);k.n.push(N[i].x,N[i].y,N[i].z);k.u.push(U[i][0],U[i][1])}};
const _v=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()],_n=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()],_e1=new THREE.Vector3(),_e2=new THREE.Vector3(),_fn=new THREE.Vector3(),_nm=new THREE.Matrix3();
/* Append a three.js geometry through matrix m4; pick(faceNormal, groupIndex) chooses the bucket. */
Buckets.prototype.geo=function(geo,m4,pick){
  const g=geo.index?geo.toNonIndexed():geo,P=g.attributes.position,Nn=g.attributes.normal,UV=g.attributes.uv;
  _nm.getNormalMatrix(m4);const groups=g.groups.length?g.groups:[{start:0,count:P.count,materialIndex:0}];
  groups.forEach(gr=>{for(let t=gr.start;t<gr.start+gr.count;t+=3){
    for(let i=0;i<3;i++){_v[i].fromBufferAttribute(P,t+i).applyMatrix4(m4);_n[i].fromBufferAttribute(Nn,t+i).applyMatrix3(_nm).normalize()}
    _fn.crossVectors(_e1.subVectors(_v[1],_v[0]),_e2.subVectors(_v[2],_v[0]));if(_fn.lengthSq()<1e-16)continue;_fn.normalize();
    const m=typeof pick==='function'?pick(_fn,gr.materialIndex):pick;
    this.tri(m,_v,_n,[0,1,2].map(i=>UV?[UV.getX(t+i),UV.getY(t+i)]:[0,0]))}});
  if(g!==geo)g.dispose()};
/* Smooth the normals of one bucket across edges flatter than `deg`, keeping sharper corners crisp (body sides read as one curved surface). */
Buckets.prototype.smooth=function(m,deg){const k=this.b[m],P=k.p,N=k.n,cos=Math.cos(deg*Math.PI/180),map=new Map(),fn=[];
  const key=i=>Math.round(P[i]*2e4)+','+Math.round(P[i+1]*2e4)+','+Math.round(P[i+2]*2e4);
  for(let t=0;t<P.length;t+=9){const ax=P[t+3]-P[t],ay=P[t+4]-P[t+1],az=P[t+5]-P[t+2],bx=P[t+6]-P[t],by=P[t+7]-P[t+1],bz=P[t+8]-P[t+2];
    const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx,l=Math.hypot(nx,ny,nz)||1;const f={x:nx,y:ny,z:nz,ux:nx/l,uy:ny/l,uz:nz/l};fn.push(f);
    for(let v=0;v<3;v++){const kk=key(t+v*3);let a=map.get(kk);if(!a)map.set(kk,a=[]);a.push(f)}}
  for(let t=0,fi=0;t<P.length;t+=9,fi++){const f=fn[fi];for(let v=0;v<3;v++){let x=0,y=0,z=0;
    map.get(key(t+v*3)).forEach(g=>{if(g.ux*f.ux+g.uy*f.uy+g.uz*f.uz>=cos){x+=g.x;y+=g.y;z+=g.z}});
    const l=Math.hypot(x,y,z)||1;N[t+v*3]=x/l;N[t+v*3+1]=y/l;N[t+v*3+2]=z/l}}};
Buckets.prototype.build=function(){
  const g=new THREE.BufferGeometry(),p=[],n=[],u=[];let at=0;
  this.b.forEach((k,m)=>{const c=k.p.length/3;if(!c)return;p.push(...k.p);n.push(...k.n);u.push(...k.u);g.addGroup(at,c,m);at+=c});
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(u,2));
  g.computeBoundingSphere();g.computeBoundingBox();return g};

const UNIT_BOX=new THREE.BoxGeometry(1,1,1).toNonIndexed(),UNIT_CYL=new THREE.CylinderGeometry(1,1,1,8,1).toNonIndexed();
const M4=new THREE.Matrix4(),Q=new THREE.Quaternion(),E=new THREE.Euler(),V=new THREE.Vector3(),S=new THREE.Vector3();
const place=(x,y,z,sx,sy,sz,rx=0,ry=0,rz=0)=>M4.compose(V.set(x,y,z),Q.setFromEuler(E.set(rx,ry,rz)),S.set(sx,sy,sz));

/* ---------- the model ---------- */
function stringsOf(it,t){const m=/(\d{1,2})[\s-]*string/i.exec(it.title||'');const n=m?+m[1]:t.n;
  if(it.type==='banjo'&&/uk(e|u)|ukulele|banjolele/i.test(it.title||''))return 4;return n>=3&&n<=12?n:t.n}

function buildGeometry(it){
  const t=T[it.type]||T.electric,L=t.L,W=it.asp*L,D=t.D,A=analyse(it);
  const X=xn=>(xn-it.asp/2)*L,Y=yn=>yn*L;                         // normalised → metres (x centred)
  const uvOf=(x,y)=>[(x+W/2)/W,y/L];
  const B=new Buckets(6),lines=[];
  const shape=(flat)=>{const s=new THREE.Shape();for(let i=0;i<flat.length;i+=2){const x=X(flat[i]),y=Y(flat[i+1]);i?s.lineTo(x,y):s.moveTo(x,y)}return s};
  const planarUV={generateTopUV:(g,v,a,b,c)=>[a,b,c].map(k=>new THREE.Vector2((v[k*3]+W/2)/W,v[k*3+1]/L)),
    generateSideWallUV:(g,v,a,b,c,d)=>[a,b,c,d].map(k=>new THREE.Vector2((v[k*3]+W/2)/W,v[k*3+1]/L))};
  const zTop=D/2;

  // body: bevelled slab, photo on the front cap, rim colour on the sides and back
  const bev=Math.min(t.bev,D*.2),bodyGeo=new THREE.ExtrudeGeometry(shape(it.body),{depth:D-2*bev,bevelEnabled:true,bevelThickness:bev,bevelSize:bev,bevelOffset:-bev,bevelSegments:2,curveSegments:1,UVGenerator:planarUV});
  B.geo(bodyGeo,place(0,0,-(D-2*bev)/2,1,1,1),(fn,gi)=>gi===0&&fn.z>.5?PHOTO:RIM);bodyGeo.dispose();

  if(!A){ // no clear neck in the outline: the whole silhouette as a plate lying on the top
    const g=new THREE.ExtrudeGeometry(shape(it.full),{depth:.02,bevelEnabled:false,curveSegments:1,UVGenerator:planarUV});
    B.geo(g,place(0,0,zTop-.014,1,1,1),(fn,gi)=>gi===0&&fn.z>.5?PHOTO:NECK);g.dispose();
    B.smooth(RIM,42);return{geo:B.build(),lines:null,top:L}}

  const cx=y=>X(A.cx(y/L)),hw=y=>A.ww(y/L)*L/2;                  // neck centre and half width, at height y (metres)
  const Yn=Y(A.yn),Yj=Y(A.yj),Ytop=Y(A.ytop),zf=zTop+t.rise;
  // scale length from the fret at the joint; keep the bridge inside the lower body
  let s=(Yn-Yj)/frac(t.jf),Yb=Yn-s;const bLo=Y(A.bmin)+(Y(A.yb)-Y(A.bmin))*.14,bHi=Y(A.bmin)+(Yj-Y(A.bmin))*.5;
  if(Yb<bLo||Yb>bHi){Yb=Math.min(bHi,Math.max(bLo,Yb));s=Yn-Yb}
  const fretY=k=>Yn-s*frac(k),Y0=fretY(t.lf)-.006;               // fretboard ends just past the last fret
  const heelLen=t.heel?Math.min(.062*L,(Yn-Yj)*.25):0,heelX=t.heel?(zf-(-D/2+.008))-t.nd:0;
  const depth=y=>{if(y<Yj-.005)return t.heel?t.tf+.002:t.nd;if(!t.heel)return t.nd;const k=Math.min(1,Math.max(0,(y-Yj)/heelLen));return t.nd+heelX*Math.pow(1-k,2.2)};

  // neck: lofted along y, profile = fretboard top, fretboard edges, C-shaped back
  const ys=[];for(let y=Y0;y<Yj-.006;y+=.03)ys.push(y);ys.push(Yj-.006);if(t.heel)ys.push(Yj-.005);
  for(let k=0;k<=8;k++)ys.push(Yj+heelLen*k/8+(k?0:.0001));for(let y=Yj+heelLen+.04;y<Yn;y+=.04)ys.push(y);ys.push(Yn+.002);
  ys.sort((a,b)=>a-b);
  const K=9,sections=ys.map(y=>{const c=cx(y),h=hw(y),d=depth(y),zb=zf-t.tf,ins=.82,pts=[];
    const pu=(x,ux)=>uvOf(c+(ux===undefined?x:ux),y);
    pts.push({seg:0,p:[c-h,zf],n:[0,1],u:pu(-h,-h*ins)},{seg:0,p:[c+h,zf],n:[0,1],u:pu(h,h*ins)});                 // top
    pts.push({seg:1,p:[c+h,zf],n:[1,0],u:pu(h,h*ins)},{seg:1,p:[c+h,zb],n:[1,0],u:pu(h,h*ins)});                   // right edge
    for(let j=0;j<=K;j++){const a=-Math.PI*j/K,dz=Math.max(.0015,d-t.tf);
      pts.push({seg:2,p:[c+h*Math.cos(a),zb+dz*Math.sin(a)],n:[Math.cos(a)/h,Math.sin(a)/dz],u:[0,0]})}            // back
    pts.push({seg:3,p:[c-h,zb],n:[-1,0],u:pu(-h,-h*ins)},{seg:3,p:[c-h,zf],n:[-1,0],u:pu(-h,-h*ins)});              // left edge
    return{y,pts}});
  const segMat=[PHOTO,PHOTO,NECK,PHOTO];
  const vec=(p,y)=>new THREE.Vector3(p[0],y,p[1]),nrm=n=>new THREE.Vector3(n[0],0,n[1]).normalize();
  for(let i=0;i<sections.length-1;i++){const A0=sections[i],A1=sections[i+1];if(A1.y-A0.y<1e-5)continue;
    for(let j=0;j<A0.pts.length-1;j++){const a=A0.pts[j],b=A0.pts[j+1];if(a.seg!==b.seg)continue;const c=A1.pts[j],d=A1.pts[j+1],m=segMat[a.seg];
      const pa=vec(a.p,A0.y),pb=vec(b.p,A0.y),pc=vec(c.p,A1.y),pd=vec(d.p,A1.y);
      B.tri(m,[pa,pb,pc],[nrm(a.n),nrm(b.n),nrm(c.n)],[a.u,b.u,c.u]);B.tri(m,[pb,pd,pc],[nrm(b.n),nrm(d.n),nrm(c.n)],[b.u,d.u,c.u])}}
  { // end of the fretboard (faces down the body)
    const s0=sections[0],ctr=new THREE.Vector3(cx(s0.y),s0.y,zf-t.tf/2),dn=new THREE.Vector3(0,-1,0),uu=uvOf(cx(s0.y),s0.y);
    for(let j=0;j<s0.pts.length-1;j++){const a=vec(s0.pts[j].p,s0.y),b=vec(s0.pts[j+1].p,s0.y);if(a.distanceToSquared(b)<1e-12)continue;
      B.tri(s0.pts[j].seg===2?NECK:PHOTO,[ctr,b,a],[dn,dn,dn],[uu,uu,uu])}}

  // frets and nut
  for(let k=1;k<=t.lf;k++){const y=fretY(k);if(y<Y0+.002)break;B.geo(UNIT_BOX,place(cx(y),y,zf+.0009,hw(y)*2-.001,.0024,.0018),METAL)}
  B.geo(UNIT_BOX,place(cx(Yn),Yn+.002,zf+.0012,hw(Yn)*2+.001,.005,.0055),IVORY);

  // headstock: the outline above the nut, angled back on symmetric (3+3) heads, flat on inline (Fender-style) heads
  const Hs=Ytop-Yn,hasHead=Hs>.04*L;
  const nStr=stringsOf(it,t),n5=it.type==='banjo'&&nStr===5;
  const headStr=n5?4:nStr;
  let headM=new THREE.Matrix4(),inline=0,headFront=zf-t.tf,th=Math.max(.012,Math.min(.016,t.nd*.7));
  const hsSpan=y=>{const sp=span(it.full,y/L);return sp?{l:X(sp.l),r:X(sp.r)}:{l:cx(y)-hw(y),r:cx(y)+hw(y)}};
  if(hasHead){
    let left=0,right=0,cnt=0;for(let k=1;k<10;k++){const y=Yn+Hs*k/10,sp=hsSpan(y),c=cx(Yn);left+=c-sp.l;right+=sp.r-c;cnt++}
    const asym=(left-right)/(left+right);inline=Math.abs(asym)>.28&&headStr>=4?(asym>0?-1:1):0;
    const tilt=inline?0:t.tilt*Math.PI/180;if(inline)headFront=zf-t.tf-.002;
    headM.makeTranslation(0,Yn,headFront).multiply(new THREE.Matrix4().makeRotationX(-tilt)).multiply(new THREE.Matrix4().makeTranslation(0,-Yn,-headFront));
    const hb=.0018,hg=new THREE.ExtrudeGeometry(shape(clipAbove(it.full,A.yn-.008)),{depth:th-2*hb,bevelEnabled:true,bevelThickness:hb,bevelSize:hb,bevelOffset:-hb,bevelSegments:1,curveSegments:1,UVGenerator:planarUV});
    const m=headM.clone().multiply(new THREE.Matrix4().makeTranslation(0,0,headFront-(th-hb)));
    const inv=new THREE.Matrix4().extractRotation(headM).invert(),ln=new THREE.Vector3();
    B.geo(hg,m,fn=>{const lz=ln.copy(fn).applyMatrix4(inv).z;return lz<-.5?NECK:PHOTO});hg.dispose()}

  // tuners: posts on the face, keys out to the side, gear housings behind; the string ends where it winds on the post
  const posts=[],big=it.type==='bass'?1.45:it.type==='ukulele'?.75:1;
  const onHead=(x,y,z)=>new THREE.Vector3(x,y,z).applyMatrix4(headM);
  const tuner=(x,y,side,edgeX)=>{const ph=.011*big,pr=.0035*big;
    B.geo(UNIT_CYL,headM.clone().multiply(place(x,y,headFront+ph/2,pr,ph,pr,Math.PI/2)),METAL);
    B.geo(UNIT_CYL,headM.clone().multiply(place(x,y,headFront+.0012,pr*1.9,.0024,pr*1.9,Math.PI/2)),METAL);
    const gx=edgeX-side*.006*big;B.geo(UNIT_BOX,headM.clone().multiply(place(gx,y,headFront-th-.005*big,.013*big,.014*big,.010*big)),METAL);
    B.geo(UNIT_CYL,headM.clone().multiply(place(edgeX+side*.006*big,y,headFront-th-.005*big,.0022*big,.014*big,.0022*big,0,0,Math.PI/2)),METAL);
    B.geo(UNIT_BOX,headM.clone().multiply(place(edgeX+side*.017*big,y,headFront-th-.005*big,.016*big,.004*big,.013*big)),it.type==='classical'?IVORY:METAL);
    posts.push(onHead(x,y,headFront+ph*.65))};
  if(hasHead){
    if(inline){for(let i=0;i<headStr;i++){const y=Yn+Hs*(.2+.66*i/Math.max(1,headStr-1)),sp=hsSpan(y),e=inline<0?sp.l:sp.r;tuner(e-inline*.012,y,inline,e)}
      if(inline>0)posts.reverse()}
    else{const per=Math.ceil(headStr/2);
      for(let i=0;i<headStr;i++){const left=i<per,k=left?i:i-per,cntSide=left?per:headStr-per,y=Yn+Hs*(.28+.55*(cntSide>1?k/(cntSide-1):.5)),sp=hsSpan(y);
        if(left)tuner(sp.l+.013*big,y,-1,sp.l);else tuner(sp.r-.013*big,y,1,sp.r)}
      // order posts so each string runs to the post on its own side, nearest first, without crossing
      const L1=posts.slice(0,per),R1=posts.slice(per).reverse();posts.length=0;posts.push(...L1,...R1)}}

  // bridge
  const bc=cx(Yb);let zEnd=zTop+t.bh;
  if(t.bridge==='wood'){const bw=Math.max(t.bw+.05,t.bw*2.2),bd=t.bw*.55,bh=t.bh-.003;
    const g=UNIT_BOX;B.geo(g,place(bc,Yb-bd*.25,zTop+bh/2-.001,bw,bd,bh),fn=>fn.z>.5?DARK:DARK);
    if(it.type!=='classical')B.geo(g,place(bc,Yb,zTop+bh+.0012,t.bw+.012,.003,.0034),IVORY);
    else B.geo(g,place(bc,Yb,zTop+bh+.001,t.bw+.014,.004,.003),IVORY)}
  else if(t.bridge==='metal')zEnd=zTop+.005;   // electric bridges vary too much to guess: the photo shows the real one, strings come down to it
  else{B.geo(UNIT_BOX,place(bc,Yb,zTop+t.bh/2,t.bw+.02,.005,t.bh),NECK);
    B.geo(UNIT_BOX,place(bc,Y(A.bmin)+.06,zTop+.004,.045,.07,.004),METAL)}

  // strings: bridge → nut → tuner post (the banjo's short 5th string starts at the 5th fret)
  const nutSpread=hw(Yn)*2*.8;
  for(let i=0;i<nStr;i++){const fb=i/Math.max(1,nStr-1);const xb=bc-t.bw/2+t.bw*fb;
    if(n5&&i===0){const y5=fretY(5),x5=cx(y5)-hw(y5)*.86;lines.push(xb,Yb,zEnd,x5,y5,zf+.0025);
      B.geo(UNIT_CYL,place(x5-.006,y5,zf-t.tf-.002,.003,.016,.003,0,0,Math.PI/2),METAL);continue}
    const hi=n5?i-1:i,hs=n5?headStr:nStr;const xn=cx(Yn)-nutSpread/2+nutSpread*(hs>1?hi/(hs-1):.5);
    lines.push(xb,Yb,zEnd,xn,Yn,zf+.0028);
    const p=posts[hi];if(p)lines.push(xn,Yn,zf+.0028,p.x,p.y,p.z)}
  const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.Float32BufferAttribute(lines,3));
  B.smooth(RIM,42);
  return{geo:B.build(),lines:lg,top:L}}

/* ---------- materials, environment, factory ---------- */
SM.Guitar3D=function(renderer){
  // a soft studio light probe so lacquer, frets and tuners catch highlights
  let env=null;
  try{const s=new THREE.Scene(),mk=(w,h,c,x,y,z,ry,rx)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:c,side:THREE.DoubleSide}));m.position.set(x,y,z);m.rotation.set(rx||0,ry||0,0);s.add(m)};
    s.add(new THREE.Mesh(new THREE.BoxGeometry(12,6,12),new THREE.MeshBasicMaterial({color:0x5a5550,side:THREE.BackSide})));
    mk(12,12,new THREE.Color(.16,.15,.14),0,-2.95,0,0,Math.PI/2);
    mk(7,1.2,new THREE.Color(5,5,4.8),0,2.9,0,0,Math.PI/2);mk(1.2,7,new THREE.Color(3,3,2.9),3,2.9,0,0,Math.PI/2);
    mk(5,2.4,new THREE.Color(2.2,2.3,2.5),0,.6,5.9,0);mk(3,2,new THREE.Color(1.2,1.15,1.1),-5.9,.4,0,Math.PI/2);
    const pm=new THREE.PMREMGenerator(renderer);env=pm.fromScene(s,.035).texture;pm.dispose()}catch(e){env=null}
  const std=(o)=>new THREE.MeshStandardMaterial(Object.assign(env?{envMap:env}:{},o));
  const shared={neck:{},rim:{}};
  const metal=std({color:0xd8d8d8,metalness:.9,roughness:.26,envMapIntensity:1.1});
  const ivory=std({color:0xf2ecdc,roughness:.45,envMapIntensity:.4});
  const dark=std({color:0x24180f,roughness:.5,envMapIntensity:.5});
  const strMat=new THREE.LineBasicMaterial({color:0xdcd6c8,transparent:true,opacity:.7});
  const live=[],_w=new THREE.Vector3(),texLoader=new THREE.TextureLoader(),maxAniso=renderer.capabilities.getMaxAnisotropy(),texCache={},geoCache={};
  function make(it,rimHex){
    const g=new THREE.Group();
    const front=std({color:0xffffff,roughness:.32,metalness:0,envMapIntensity:.55,emissive:new THREE.Color(EM,EM,EM)});
    const tk='tex/'+encodeURIComponent(it.id)+'.jpg';
    const apply=t=>{front.map=t;front.emissiveMap=t;front.needsUpdate=true};
    if(texCache[tk])apply(texCache[tk]);else texLoader.load(tk,t=>{t.anisotropy=maxAniso;texCache[tk]=t;apply(t)});
    const rim=shared.rim[rimHex]||(shared.rim[rimHex]=std({color:new THREE.Color(rimHex).multiplyScalar(.82),roughness:.38,envMapIntensity:.6}));
    const neck=shared.neck[it.type]||(shared.neck[it.type]=std({color:NECK_WOOD[it.type]||0x8a5a33,roughness:.55,envMapIntensity:.45}));
    const c=geoCache[it.id]||(geoCache[it.id]=buildGeometry(it));
    const mesh=new THREE.Mesh(c.geo,[front,rim,neck,metal,ivory,dark]);mesh.castShadow=true;mesh.userData.keep=true;g.add(mesh);
    if(c.lines){const ls=new THREE.LineSegments(c.lines,strMat);ls.userData.keep=true;ls.raycast=()=>{};ls.visible=false;g.add(ls);live.push(ls)}
    g.userData={it,mats:[front],top:c.top};return g}
  /* Strings are 1-pixel lines: from afar they would paint every neck white, so they show only within reach. */
  function update(camera,near=3.2){const c=camera.position;for(let i=0;i<live.length;i++){const ls=live[i];ls.getWorldPosition(_w);_w.y+=.6;ls.visible=_w.distanceToSquared(c)<near*near}}
  function reset(){live.length=0}
  /* The real product photo as a flat cut-out of the guitar's own outline, laid just in front of the model.
     It starts invisible: the finder fades the 3D model out and this in when a guitar is selected. */
  function photo(it){const t=T[it.type]||T.electric,L=t.L,W=it.asp*L,f=it.full;let geo;
    if(f&&f.length>=6){const s=new THREE.Shape();for(let i=0;i<f.length;i+=2){const x=(f[i]-it.asp/2)*L,y=f[i+1]*L;i?s.lineTo(x,y):s.moveTo(x,y)}
      geo=new THREE.ShapeGeometry(s);const P=geo.attributes.position,U=geo.attributes.uv;for(let i=0;i<P.count;i++)U.setXY(i,(P.getX(i)+W/2)/W,P.getY(i)/L)}
    else{geo=new THREE.PlaneGeometry(W,L);geo.translate(0,L/2,0)}
    const mat=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide});
    const tk='tex/'+encodeURIComponent(it.id)+'.jpg',apply=x=>{if(mat.map&&mat.map.userData.hd&&!x.userData.hd)return;mat.map=x;mat.needsUpdate=true};
    if(texCache[tk])apply(texCache[tk]);else texLoader.load(tk,x=>{x.anisotropy=maxAniso;texCache[tk]=x;apply(x)});
    const m=new THREE.Mesh(geo,mat);m.userData.hd=()=>hd(it.id,apply);m.position.z=t.D/2+.03;m.renderOrder=5;m.visible=false;return m}
  /* HD photo (public/tex-hd, built by scripts/build-hd-textures.py), loaded only for the selected guitar.
     Same crop as the 512 px texture, so it drops onto the same outline. The 8 most recent stay in memory. */
  let hdIds=null;const hdCache=new Map();
  const hdReady=fetch('tex-hd/index.json').then(r=>r.ok?r.json():[]).then(a=>{hdIds=new Set(a.map(String))}).catch(()=>{hdIds=new Set()});
  function hd(id,apply){id=String(id);hdReady.then(()=>{if(!hdIds.has(id))return;const c=hdCache.get(id);
    if(c){hdCache.delete(id);hdCache.set(id,c);apply(c);return}
    texLoader.load('tex-hd/'+encodeURIComponent(id)+'.jpg',x=>{x.anisotropy=maxAniso;x.userData.hd=true;hdCache.set(id,x);
      while(hdCache.size>8){const[k,v]=hdCache.entries().next().value;hdCache.delete(k);v.dispose()}apply(x)})})}
  return{make,update,reset,photo,EM,size:type=>(T[type]||T.electric).L}};
SM.Guitar3D.analyse=analyse;
})();
