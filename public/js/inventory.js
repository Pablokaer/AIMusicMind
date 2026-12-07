/* Virtual stock (staff only): find a product, set units on the shop floor and in the stockroom,
   and edit the product sheet the assistant reads. One "key: value" line per fact. */
(function(){
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const box=$('invBlk');let q='',only='',t=null;
const toText=d=>Object.entries(d||{}).map(([k,v])=>k+': '+v).join('\n');
const fromText=s=>Object.fromEntries(s.split('\n').map(l=>l.match(/^\s*([a-z_]{2,20})\s*:\s*(.+)$/i)).filter(Boolean).map(m=>[m[1].toLowerCase(),m[2].trim()]));
function shell(){
  box.innerHTML=`<div class="inv aip"><h3>Virtual stock</h3>
    <p class="help">Units on the shop floor and in the stockroom, and the product sheet the assistant reads (it never searches the web).</p>
    <div class="kv" id="invTot"></div>
    <label class="fld"><span>Find a product</span><input id="invQ" type="search" placeholder="e.g. cort acoustic, ukulele, jet"></label>
    <div class="btns">${[['','All'],['instore','On the floor'],['instorage','In the stockroom'],['none','Out of stock']].map(([k,l])=>`<button class="b sm${only===k?' pri':''}" data-only="${k}">${l}</button>`).join('')}</div>
    <div class="list" id="invList"></div></div>`;
  $('invQ').value=q;$('invQ').oninput=e=>{q=e.target.value;clearTimeout(t);t=setTimeout(load,250)};
  box.querySelectorAll('[data-only]').forEach(b=>b.onclick=()=>{only=b.dataset.only;shell();load()});
}
async function load(){
  try{const j=await SM.store.api('GET','/api/staff/inventory?q='+encodeURIComponent(q)+'&only='+only);
    $('invTot').innerHTML=`<span>Units on the floor</span><b>${j.totals.instore}</b><span>Units in the stockroom</span><b>${j.totals.instorage}</b><span>Matching products</span><b>${j.total}</b>`;
    $('invList').innerHTML=j.items.map(p=>`<div class="row" data-id="${esc(p.id)}"><b>${esc(p.title)}</b><span class="src">${esc(p.type)} · €${esc(p.price)} · sheet: ${esc(p.source)}</span>
      <div class="nums"><label>Floor <input type="number" min="0" step="1" value="${p.instore}" data-k="instore"></label><label>Stockroom <input type="number" min="0" step="1" value="${p.instorage}" data-k="instorage"></label><button class="b sm" data-save="stock">Save units</button></div>
      <details><summary>Product sheet</summary><textarea>${esc(toText(p.details))}</textarea><button class="b sm" data-save="sheet">Save sheet</button></details></div>`).join('')||'<p class="help">No products found.</p>';
    $('invList').querySelectorAll('[data-save]').forEach(b=>b.onclick=async()=>{const row=b.closest('.row'),id=row.dataset.id;
      try{if(b.dataset.save==='stock'){const v=k=>Math.max(0,parseInt(row.querySelector(`[data-k="${k}"]`).value,10)||0);
          await SM.store.api('PUT','/api/stock/'+encodeURIComponent(id),{instore:v('instore'),instorage:v('instorage')})}
        else await SM.store.api('PUT','/api/staff/details/'+encodeURIComponent(id),{details:fromText(row.querySelector('textarea').value)});
        b.textContent='Saved ✓';setTimeout(load,700)}catch(e){b.textContent='Could not save'}});
  }catch(e){box.hidden=true}
}
function show(){if(!SM.store.code()||$('editorView').hidden){box.hidden=true;return}if(box.hidden){box.hidden=false;shell();load()}}
['staffForm','staffLock','tabEditor'].forEach(id=>{const el=$(id);if(el)el.addEventListener(id==='staffForm'?'submit':'click',()=>setTimeout(()=>{box.hidden=true;show()},500))});
addEventListener('hashchange',()=>setTimeout(show,300));setTimeout(show,800);
})();
