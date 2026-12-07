// Imports products listed on musicminds.ie into data/<kind>.json, for the map's shelves.
// Usage: npm run import-cables | import-amps | import-keyboards   (= node scripts/import-site.js cables|amps|keyboards)
// Only products marked available are kept, in the site's own order, without duplicates.
// Amps and keyboards also get their photo saved to public/img/<kind>/<id>.jpg: the 3D map paints it on the model.
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
const BASE = 'https://www.musicminds.ie/';
const KINDS = {
  cables: { cats: ['accessories/cables/'] },
  amps: { photos: 'public/img/amps', cats: [
    'electric-bass-guitars/electric-bass-amps/combo-amps/', 'electric-bass-guitars/electric-bass-amps/practice-amps/',
    'electric-bass-guitars/electric-bass-amps/modeling-amps/', 'electric-bass-guitars/electric-bass-amps/amp-heads/',
    'electric-bass-guitars/electric-bass-amps/battery-amps/', 'electric-bass-guitars/electric-bass-amps/portable-amps/',
    'acoustic-guitars/acoustic-guitar-amps/combo-amps/', 'acoustic-guitars/acoustic-guitar-amps/modeling-amps/',
    'acoustic-guitars/acoustic-guitar-amps/battery-amps/', 'acoustic-guitars/acoustic-guitar-amps/portable-amps/'] },
  keyboards: { photos: 'public/img/keyboards', cats: [
    'pianos-keyboards/keyboards/', 'pianos-keyboards/digital-pianos/stage-pianos/', 'pianos-keyboards/professional-arranger/'] },
};
const kind = process.argv[2], K = KINDS[kind];
if (!K) { console.error('Usage: node scripts/import-site.js ' + Object.keys(KINDS).join('|')); process.exit(1); }
const UA = { 'User-Agent': 'Mozilla/5.0 (instore-assistant import)' };
const img = id => id ? `https://cdn.webshopapp.com/shops/351618/files/${id}/300x300x2/image.jpg` : '';
const out = [], seen = new Set();
for (const cat of K.cats) {
  for (let page = 1; page <= 20; page++) {
    const r = await fetch(`${BASE}${cat}page${page}.html?format=json&limit=100`, { headers: UA });
    if (!r.ok) { console.warn(`${cat} page ${page}: HTTP ${r.status}, skipped`); break; }
    const c = (await r.json()).collection || {};
    for (const p of Object.values(c.products || {})) {
      if (!p.available || seen.has(String(p.id))) continue; seen.add(String(p.id));
      out.push({ id: String(p.id), title: p.fulltitle || p.title, brand: p.brand?.title || '', code: p.code || p.sku || '',
        price: Number(p.price?.price_incl ?? p.price?.price ?? 0), url: BASE + String(p.url || '').replace(/^\//, ''),
        img: img(p.image), desc: String(p.description || '').replace(/<[^>]+>/g, '').trim().slice(0, 300), cat });
    }
    if (page >= (c.pages || 1)) break;
  }
}
if (K.photos) {
  mkdirSync(K.photos, { recursive: true });
  for (const p of out) {
    const file = `${K.photos}/${p.id}.jpg`;
    if (p.img && !existsSync(file)) { const r = await fetch(p.img, { headers: UA }); if (r.ok) writeFileSync(file, Buffer.from(await r.arrayBuffer())); }
    p.img = existsSync(file) ? `img/${K.photos.split('/').pop()}/${p.id}.jpg` : p.img;
  }
}
writeFileSync(new URL(`../data/${kind}.json`, import.meta.url), JSON.stringify({ updated: new Date().toISOString(), source: K.cats.map(c => BASE + c), items: out }, null, 1));
console.log(`${out.length} ${kind} saved to data/${kind}.json`);
