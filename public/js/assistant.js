/* Shopping assistant: text chat (server → gpt-6.2-sol) and voice (WebRTC → gpt-live-1.1).
   Every product shown comes from the shop's own catalog API, never from the model's text. */
(function(){
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const price=p=>'€'+Number(p).toLocaleString('en-IE',{minimumFractionDigits:Number(p)%1?2:0,maximumFractionDigits:2});
const panel=$('asst'),log=$('asstLog'),input=$('asstInput'),sendBtn=$('asstSend'),micBtn=$('asstMic'),stateEl=$('asstState');
/* One id per conversation (not per device): limits and pauses apply to one customer's chat, so a
   shared shop screen is not blocked for the next customer. A new chat gets a new id. */
const newId=()=>{try{return crypto.randomUUID()}catch(e){return String(Math.random()).slice(2)}};
let clientId='';try{clientId=sessionStorage.getItem('asst.id')||'';if(!clientId){clientId=newId();sessionStorage.setItem('asst.id',clientId)}}catch(e){clientId=newId()}
const freshChat=()=>{history=[];clientId=newId();try{sessionStorage.removeItem('asst.history');sessionStorage.setItem('asst.id',clientId)}catch(e){}log.innerHTML=''};
/* The chat is forgotten after 20 minutes without use, so the next customer at a shop screen starts fresh. */
const IDLE_MS=20*60000,MAX_CHARS=300,MAX_TURNS=30;
let history=[];try{const h=JSON.parse(sessionStorage.getItem('asst.history')||'{}');if(h.t&&Date.now()-h.t<IDLE_MS&&Array.isArray(h.items))history=h.items}catch(e){}
let lastActive=Date.now();
const saveHist=()=>{lastActive=Date.now();try{sessionStorage.setItem('asst.history',JSON.stringify({t:lastActive,items:history.slice(-40)}))}catch(e){}};
setInterval(()=>{if(history.length&&Date.now()-lastActive>IDLE_MS&&!busy&&!voice){freshChat();if(!panel.hidden)welcome()}},60000);
let health={voice:false,ai:'demo'};

/* ---------- panel ---------- */
function open(){panel.hidden=false;$('asstFab').hidden=true;document.body.classList.add('asst-open');setTimeout(()=>input.focus(),50);if(!log.children.length)welcome()}
function close(){panel.hidden=true;$('asstFab').hidden=false;document.body.classList.remove('asst-open');if(voice)stopVoice()}
$('asstFab').onclick=open;$('asstClose').onclick=close;
$('asstReset').onclick=()=>{freshChat();welcome()};
function welcome(){
  bubble('assistant','Hi! I am the shop\'s AI assistant. Tell me what you are looking for, like your budget, the style of music or who it is for, and I will find it in our shop and show you exactly where it is. Staff can confirm anything I say.',false);
  const s=document.createElement('div');s.className='chips';
  ['A first guitar under €150','Left-handed electric guitar','A guitar for a 10-year-old','Bass guitars in stock'].forEach(t=>{const b=document.createElement('button');b.type='button';b.textContent=t;b.onclick=()=>{s.remove();send(t)};s.appendChild(b)});
  log.appendChild(s);
  history.forEach(m=>bubble(m.role,m.content,false));
}
function bubble(role,text,scroll=true){const d=document.createElement('div');d.className='msg '+(role==='user'?'me':'ai');d.textContent=text;log.appendChild(d);if(scroll)log.scrollTop=log.scrollHeight;return d}
function typing(on){let t=$('asstTyping');if(on&&!t){t=document.createElement('div');t.id='asstTyping';t.className='msg ai typing';t.innerHTML='<i></i><i></i><i></i>';t.setAttribute('aria-label','Assistant is typing');log.appendChild(t);log.scrollTop=log.scrollHeight}else if(!on&&t)t.remove()}
function cards(items,autoShow){
  if(!items||!items.length)return;const wrap=document.createElement('div');wrap.className='cards';
  items.forEach(p=>{const where=p.location?`Column ${p.location.column} · Position ${p.location.position}`:(p.availability==='INSTORAGE'?'In the stockroom, ask staff':'In the shop, ask staff');
    const c=document.createElement('div');c.className='pc';
    c.innerHTML=`<img src="img/${esc(p.id)}.jpg" alt="" loading="lazy"><div class="pcb"><b>${esc(p.title)}</b><span class="pp">${esc(price(p.price))}</span><span class="pw ${p.location?'on':'off'}">${esc(where)}</span>
      <div class="pcbtn">${p.location?`<button type="button" data-show="${esc(p.id)}">Show in store</button>`:''}<a href="${/^https:\/\/www\.musicminds\.ie\//.test(p.url)?esc(p.url):'#'}" target="_blank" rel="noopener">Details</a></div></div>`;
    wrap.appendChild(c)});
  log.appendChild(wrap);log.scrollTop=log.scrollHeight;
  if(autoShow&&innerWidth>900){const first=items.find(p=>p.location);if(first&&SM.finder.selectById)SM.finder.selectById(first.id)}
}
log.addEventListener('click',e=>{const b=e.target.closest('[data-show]');if(!b)return;SM.finder.selectById(b.dataset.show);if(innerWidth<=900)close()});

/* ---------- text ---------- */
let busy=false;
async function send(text){
  text=String(text||'').trim().slice(0,MAX_CHARS);if(!text||busy)return;
  if(voice){sendTypedToVoice(text);return}
  if(history.filter(m=>m.role==='user').length>=MAX_TURNS){bubble('assistant','We have covered a lot! To keep going, tap “New chat”, or tap “Call staff” and a member of the team will help you in person.');input.value='';autosize();return}
  busy=true;sendBtn.disabled=true;input.value='';autosize();
  bubble('user',text);history.push({role:'user',content:text});saveHist();typing(true);
  try{
    const r=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:history.slice(-16),clientId})});
    const j=await r.json().catch(()=>({}));typing(false);
    if(!r.ok){bubble('assistant',j.error||'Sorry, something went wrong. Please try again.');history.pop();saveHist()}
    else{bubble('assistant',j.reply);history.push({role:'assistant',content:j.reply,products:(j.products||[]).map(p=>String(p.id))});saveHist();cards(j.products,true)}
  }catch(e){typing(false);bubble('assistant','I could not reach the shop server. Check your connection and try again.');history.pop();saveHist()}
  busy=false;sendBtn.disabled=false;
}
$('asstForm').onsubmit=e=>{e.preventDefault();send(input.value)};
input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send(input.value)}});
function autosize(){input.style.height='auto';input.style.height=Math.min(120,input.scrollHeight)+'px'}
input.addEventListener('input',autosize);

/* ---------- call staff ---------- */
$('asstStaff').onclick=async()=>{const b=$('asstStaff');if(b.disabled)return;b.disabled=true;
  try{const r=await fetch('/api/help',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({productId:SM.finder.selectedId?SM.finder.selectedId():''})});
    const j=await r.json().catch(()=>({}));bubble('assistant',r.ok?'Thanks! We have let the team know, and someone will be with you shortly.':(j.error||'Please ask at the counter.'))}
  catch(e){bubble('assistant','Please ask at the counter, a member of staff will help you.')}
  setTimeout(()=>{b.disabled=false},60000)};

/* ---------- voice (GPT-Live over WebRTC) ---------- */
let voice=null;
function setState(t,cls){stateEl.textContent=t;stateEl.className='asst-state'+(cls?' '+cls:'')}
async function startVoice(){
  if(!health.voice){setState('Voice is not set up on this server yet','warn');return}
  if(!navigator.mediaDevices||!window.RTCPeerConnection){setState('This browser does not support voice','warn');return}
  micBtn.classList.add('on');micBtn.setAttribute('aria-pressed','true');setState('Connecting…');
  const v=voice={pc:null,dc:null,stream:null,audio:new Audio(),pending:{},cur:{user:null,assistant:null},timers:{}};
  v.audio.autoplay=true;
  try{
    v.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
    v.pc=new RTCPeerConnection();
    v.pc.ontrack=e=>{v.audio.srcObject=e.streams[0]};
    v.stream.getTracks().forEach(t=>v.pc.addTrack(t,v.stream));
    v.dc=v.pc.createDataChannel('oai-events');
    v.dc.onmessage=e=>{try{onEvent(JSON.parse(e.data))}catch(err){console.warn(err)}};
    v.pc.onconnectionstatechange=()=>{if(['failed','closed'].includes(v.pc.connectionState)&&voice===v)stopVoice('Voice disconnected')};
    await v.pc.setLocalDescription(await v.pc.createOffer());
    await new Promise(res=>{if(v.pc.iceGatheringState==='complete')return res();const t=setTimeout(res,2500);v.pc.addEventListener('icegatheringstatechange',()=>{if(v.pc.iceGatheringState==='complete'){clearTimeout(t);res()}})});
    const r=await fetch('/api/voice/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sdp:v.pc.localDescription.sdp,clientId})});
    const j=await r.json().catch(()=>({}));
    if(!r.ok||!j.sdp)throw new Error(j.error||'Could not start voice');
    if(voice!==v)return;
    await v.pc.setRemoteDescription({type:'answer',sdp:j.sdp});
    v.maxTimer=setTimeout(()=>{if(voice===v)stopVoice('Voice chat ended after 5 minutes. Tap the mic to start again.')},5*60000);
    v.last=Date.now();v.idle=setInterval(()=>{if(voice===v&&Date.now()-v.last>90000)stopVoice('Voice chat ended after 90 seconds of silence.')},5000);
  }catch(e){const msg=e&&e.name==='NotAllowedError'?'Microphone access was blocked':(e.message||'Could not start voice');stopVoice(msg)}
}
function stopVoice(msg){
  const v=voice;voice=null;micBtn.classList.remove('on');micBtn.setAttribute('aria-pressed','false');
  if(v){try{v.dc&&v.dc.readyState==='open'&&v.dc.send(JSON.stringify({type:'session.close'}))}catch(e){}
    clearTimeout(v.maxTimer);clearInterval(v.idle);Object.values(v.timers).forEach(clearTimeout);
    setTimeout(()=>{try{v.pc&&v.pc.close()}catch(e){}v.stream&&v.stream.getTracks().forEach(t=>t.stop());v.audio.srcObject=null},1200)}
  setState(msg||'',msg?'warn':'');
}
micBtn.onclick=()=>voice?stopVoice():startVoice();
const eid=p=>p+'_'+Math.random().toString(36).slice(2,10);
const vsend=o=>{if(voice&&voice.dc&&voice.dc.readyState==='open')voice.dc.send(JSON.stringify(o))};
function sendTypedToVoice(text){input.value='';autosize();bubble('user',text);
  vsend({type:'response.item.create',event_id:eid('typed'),item:{type:'message',role:'user',content:[{type:'input_text',text}]}});vsend({type:'response.create',event_id:eid('go')})}
async function runCalls(did){
  const v=voice;if(!v)return;const calls=v.pending[did]||[];delete v.pending[did];if(!calls.length)return;
  setState('Checking the shop…','busy');
  for(const c of calls){let args={};try{args=JSON.parse(c.arguments||'{}')}catch(e){}
    let out={error:'Lookup failed'};
    try{const r=await fetch('/api/tools/'+encodeURIComponent(c.name),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(args)});const j=await r.json();out=j.result||out;if(j.cards)cards(j.cards,true)}catch(e){}
    vsend({type:'response.item.create',event_id:eid('tool'),item:{type:'function_call_output',call_id:c.call_id,output:JSON.stringify(out)}});
  }
  vsend({type:'response.create',event_id:eid('continue')});
  setState('Listening… tap the mic to stop','live');
}
function transcript(role,ev){
  const v=voice;if(!v)return;const delta=typeof ev.delta==='string'?ev.delta:null;const full=typeof ev.transcript==='string'?ev.transcript:(typeof ev.text==='string'?ev.text:null);
  if(delta!=null){if(!v.cur[role])v.cur[role]=bubble(role,'');v.cur[role].textContent+=delta;log.scrollTop=log.scrollHeight}
  if(full!=null&&(/done|completed|final/.test(ev.type)||delta==null)){if(!v.cur[role])v.cur[role]=bubble(role,'');v.cur[role].textContent=full;v.cur[role]=null}
}
function onEvent(ev){
  const v=voice;if(!v)return;const t=String(ev.type||'');if(/transcript|speech|delegation|response\.event/.test(t))v.last=Date.now();
  if(t==='session.started'){setState('Listening… tap the mic to stop','live');return}
  if(t==='session.closed'){if(voice===v)stopVoice();return}
  if(t==='error'||t.endsWith('.error')){console.warn(ev);setState((ev.error&&ev.error.message)||'Voice error','warn');return}
  if(t==='session.delegation.created'){setState('Checking the shop…','busy');return}
  if(t==='response.event'&&ev.event){const n=ev.event,did=ev.delegation_id||'_';
    if(n.type==='response.output_item.done'&&n.item&&n.item.type==='function_call'){(v.pending[did]=v.pending[did]||[]).push(n.item);clearTimeout(v.timers[did]);v.timers[did]=setTimeout(()=>runCalls(did),1500);return}
    if(n.type==='response.completed'||n.type==='response.done'){clearTimeout(v.timers[did]);runCalls(did);return}
    return}
  if(t.includes('transcript')){transcript(/input|user/.test(t)?'user':'assistant',ev)}
}

/* ---------- start ---------- */
fetch('/api/health').then(r=>r.json()).then(h=>{health=h;
  $('asstMode').textContent=h.ai==='demo'?'Demo mode: no AI key on the server':h.ai==='off'?'Simple search (AI switched off)':'AI assistant · text and voice';
  micBtn.disabled=!h.voice;micBtn.title=h.voice?'Talk to the assistant':'Voice needs the OpenAI key on the server'}).catch(()=>{});
})();
