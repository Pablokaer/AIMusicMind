/* Staff panel in the editor sidebar: switch the AI on or off, today's numbers, what customers
   search for, and customers who asked for a member of staff. Shown only when unlocked. */
(function(){
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const box=$('aiBlk');
const REASONS={off:'Off topic',unclear:'Unclear',attack:'Rule-breaking attempts',insult:'Insults',moderation:'Flagged content',model:'Refused by the AI',
  staff:'Staff questions (discounts, delivery…)',hello:'Greetings',thanks:'Thanks',long:'Too long',paused:'Paused chats',budget:'Over budget',
  rewrite:'Replies corrected',unsafe:'Replies withheld',simple:'Simple search (AI off)',empty:'Empty'};
const fmt=n=>Number(n||0).toLocaleString('en-IE');
const ago=t=>{const m=Math.round((Date.now()-t)/60000);return m<1?'just now':m<60?m+' min ago':Math.round(m/60)+' h ago'};
let timer=null,seen=new Set();

async function load(){
  if(!SM.store.code()||$('editorView').hidden){box.hidden=true;return}
  try{
    const [s,h]=await Promise.all([SM.store.api('GET','/api/staff/stats'),SM.store.api('GET','/api/staff/help')]);
    const t=s.today||{},L=s.limits||{};
    const fixed=Object.entries(t).filter(([k])=>k.startsWith('fixed:')).map(([k,n])=>[k.slice(6),n]).sort((a,b)=>b[1]-a[1]);
    const fresh=h.requests.filter(r=>!seen.has(r.id));h.requests.forEach(r=>seen.add(r.id));
    box.innerHTML=`<div class="aip">
      <h3>Shopping assistant</h3>
      <div class="btns"><button class="b sm${s.aiEnabled?' pri':''}" data-ai="1">AI on</button><button class="b sm${s.aiEnabled?'':' pri'}" data-ai="0">AI off</button></div>
      <p class="help">${s.aiEnabled?'The assistant answers with AI.':'AI is off: customers get a simple search, and voice is off.'}</p>
      <h4>Customers asking for staff</h4>
      ${h.requests.length?h.requests.map(r=>`<div class="hr${fresh.some(f=>f.id===r.id)?' alert':''}"><span>${ago(r.created)}${r.note?' · looking at '+esc(r.note):''}</span><button class="b sm" data-done="${r.id}">Done</button></div>`).join(''):'<p class="help">Nobody waiting.</p>'}
      <h4>Today</h4>
      <div class="kv"><span>AI conversations</span><b>${fmt(t.chats)}</b><span>Tokens used</span><b>${fmt(t.tokens)} / ${fmt(L.dailyTokens)}</b>
        <span>Product research (web)</span><b>${fmt(t.research)}</b><span>Voice sessions</span><b>${fmt(t.voice)} / ${fmt(L.dailyVoice)}</b><span>Calls for staff</span><b>${fmt(t.help)}</b></div>
      <h4>Fixed replies (no AI cost)</h4>
      <div class="kv">${fixed.length?fixed.map(([k,n])=>`<span>${esc(REASONS[k]||k)}</span><b>${fmt(n)}</b>`).join(''):'<span>None yet</span><b></b>'}</div>
      <h4>Most searched (7 days)</h4>
      <div class="kv">${(s.topSearches||[]).length?s.topSearches.map(x=>`<span>${esc(x.query)}</span><b>${fmt(x.n)}</b>`).join(''):'<span>No searches yet</span><b></b>'}</div>
    </div>`;
    box.hidden=false;
    box.querySelectorAll('[data-ai]').forEach(b=>b.onclick=async()=>{await SM.store.api('PUT','/api/staff/ai',{enabled:b.dataset.ai==='1'});load()});
    box.querySelectorAll('[data-done]').forEach(b=>b.onclick=async()=>{await SM.store.api('POST','/api/staff/help/'+b.dataset.done+'/done');load()});
  }catch(e){box.hidden=true}
}
function tick(){clearInterval(timer);load();timer=setInterval(load,20000)}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)load()});
['staffForm','staffLock','tabEditor'].forEach(id=>{const el=$(id);if(el)el.addEventListener(id==='staffForm'?'submit':'click',()=>setTimeout(tick,400))});
addEventListener('hashchange',()=>setTimeout(tick,300));
tick();
})();
