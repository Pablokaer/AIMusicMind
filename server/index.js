// In-store guitar finder + AI shopping assistant. Run: npm start
import express from 'express';
import rateLimit from 'express-rate-limit';
import { timingSafeEqual } from 'node:crypto';
import { resolve } from 'node:path';
import { readFileSync, statSync } from 'node:fs';
import { q } from './db.js';
import { catalog, invalidate, publicItem, runTool } from './catalog.js';
import { chat, createVoiceSession, cfg } from './ai.js';
import { importStockCsv } from './stock.js';
import { stats, aiEnabled, setAiEnabled, bump } from './limits.js';
import { seedDetails, getDetails, saveStaffDetails } from './details.js';
console.log(`Product sheets ready: ${seedDetails()} derived from names (staff-edited sheets kept).`);

const app = express();
const PORT = +process.env.PORT || 3000;
const ADMIN = process.env.ADMIN_TOKEN || '';
if (process.env.TRUST_PROXY) app.set('trust proxy', process.env.TRUST_PROXY === 'true' ? true : +process.env.TRUST_PROXY || process.env.TRUST_PROXY);
app.disable('x-powered-by');
app.use((req, res, next) => { res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Permissions-Policy': 'microphone=(self)' }); next(); });
app.use(express.json({ limit: '256kb' }));

const limit = (windowMin, max, message) => rateLimit({ windowMs: windowMin * 60000, limit: max, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: message } });
const chatLimit = limit(1, +process.env.CHAT_PER_MIN || 15, 'Too many messages. Please wait a moment.');
const voiceLimit = limit(10, +process.env.VOICE_SESSIONS_PER_10MIN || 4, 'Too many voice sessions. Please wait a few minutes.');
const toolLimit = limit(1, 90, 'Too many requests.');
const helpLimit = limit(10, 3, 'A member of staff has already been called. They will be with you shortly.');
// Wrong staff codes: 10 tries per 15 minutes per address, then a wait.
const staffLimit = rateLimit({ windowMs: 15 * 60000, limit: 10, skipSuccessfulRequests: true, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many wrong codes. Try again in 15 minutes.' } });

function staffCheck(req, res, next) {
  const got = String(req.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const ok = ADMIN && got.length === ADMIN.length && timingSafeEqual(Buffer.from(got), Buffer.from(ADMIN));
  if (!ok) return res.status(401).json({ error: 'Staff code required.' });
  next();
}
const staff = [staffLimit, staffCheck];
if (ADMIN && ADMIN.length < 20) console.warn('ADMIN_TOKEN is short. Use a long random code (20+ characters) before putting this online.');
const wrap = fn => (req, res) => Promise.resolve(fn(req, res)).catch(e => { console.error(e); res.status(e.status || 500).json({ error: e.status ? e.message : 'Something went wrong. Please try again.' }); });

/* ---------- public ---------- */
app.get('/api/health', (req, res) => {
  const on = !cfg.mock && aiEnabled();
  res.json({ ok: true, ai: cfg.mock ? 'demo' : on ? 'openai' : 'off', textModel: cfg.textModel, voiceModel: cfg.voiceModel, voice: on });
});
// Shelf products from musicminds.ie (npm run import-cables / import-amps), shown on the map's cable and amp sections.
const shelf = {};
function shelfItems(kind) {
  const file = resolve(import.meta.dirname, `../data/${kind}.json`), c = shelf[kind] || (shelf[kind] = { t: 0, items: [] });
  try { const t = statSync(file).mtimeMs; if (t !== c.t) Object.assign(c, { t, items: JSON.parse(readFileSync(file, 'utf8')).items || [] }); }
  catch { Object.assign(c, { t: 0, items: [] }); }
  return c.items;
}
app.get('/api/shelf/:kind', (req, res) => {
  if (!['cables', 'amps', 'keyboards'].includes(req.params.kind)) return res.status(404).json({ error: 'Unknown list.' });
  res.set('Cache-Control', 'public, max-age=60').json({ items: shelfItems(req.params.kind) });
});
app.get('/api/cables', (req, res) => res.set('Cache-Control', 'public, max-age=60').json({ items: shelfItems('cables') }));
app.get('/api/catalog', (req, res) => {
  const c = catalog();
  res.set('Cache-Control', 'public, max-age=30').json({ items: c.avail.map(publicItem), map: { id: c.map.id, name: c.map.name } });
});
app.get('/api/maps', (req, res) => {
  const maps = Object.fromEntries(q.maps.all().map(m => [m.id, { name: m.name, updated: m.updated, layout: JSON.parse(m.layout) }]));
  res.set('Cache-Control', 'no-cache').json({ maps, live: q.getSetting.get('liveMap')?.value || null });
});

const cleanHistory = h => (Array.isArray(h) ? h : []).slice(-16)
  .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
  .map(m => {
    const out = { role: m.role, content: m.content.slice(0, 1200) };
    // Products an earlier reply showed (ids only; names and prices come from the catalog).
    if (m.role === 'assistant' && Array.isArray(m.products)) out.products = m.products.map(String).filter(id => /^[\w-]{1,40}$/.test(id)).slice(0, 6);
    return out;
  });
app.post('/api/chat', chatLimit, wrap(async (req, res) => {
  const history = cleanHistory(req.body.messages);
  if (!history.length || history[history.length - 1].role !== 'user') return res.status(400).json({ error: 'Send a message.' });
  res.json(await chat(history, req.body.clientId));
}));
app.post('/api/voice/session', voiceLimit, wrap(async (req, res) => {
  const sdp = String(req.body.sdp || '');
  if (!sdp.startsWith('v=0') || sdp.length > 20000) return res.status(400).json({ error: 'Bad voice offer.' });
  res.json(await createVoiceSession(sdp, req.body.clientId));
}));
// Voice delegation: the browser receives the AI's tool calls and runs them here.
app.post('/api/tools/:name', toolLimit, wrap(async (req, res) => {
  if (!['search_catalog', 'get_product', 'get_product_details', 'show_products'].includes(req.params.name)) return res.status(404).json({ error: 'Unknown tool' });
  const result = await runTool(req.params.name, req.body || {});
  const { byId } = catalog();
  const cards = req.params.name === 'show_products' ? result.shown.map(id => publicItem(byId.get(id))) : undefined;
  res.json({ result, cards });
}));
// A customer asks for a member of staff (no personal data: just the time and the product on screen).
app.post('/api/help', helpLimit, (req, res) => {
  const pid = String(req.body?.productId || '').slice(0, 40);
  const p = pid && catalog().byId.get(pid);
  q.addHelp.run(Date.now(), p ? p.id : null, p ? p.title.slice(0, 120) : null);
  bump('help'); res.json({ ok: true });
});

/* ---------- staff ---------- */
app.post('/api/staff/check', staff, (req, res) => res.json({ ok: true }));
app.get('/api/staff/stats', staff, (req, res) => res.json(stats(7)));
app.put('/api/staff/ai', staff, (req, res) => { setAiEnabled(!!req.body?.enabled); res.json({ ok: true, aiEnabled: aiEnabled() }); });
app.get('/api/staff/help', staff, (req, res) => res.json({ requests: q.openHelp.all() }));
app.post('/api/staff/help/:id/done', staff, (req, res) => { q.doneHelp.run(+req.params.id || 0); res.json({ ok: true }); });
app.put('/api/maps/:id', staff, (req, res) => {
  const { name, layout } = req.body || {};
  if (!/^[\w.-]{1,80}$/.test(req.params.id) || typeof name !== 'string' || !layout || !Array.isArray(layout.outline) || !Array.isArray(layout.displays)) return res.status(400).json({ error: 'Invalid map.' });
  q.saveMap.run({ id: req.params.id, name: name.slice(0, 80), updated: Date.now(), layout: JSON.stringify(layout) });
  invalidate(); res.json({ ok: true });
});
app.delete('/api/maps/:id', staff, (req, res) => {
  q.delMap.run(req.params.id);
  if (q.getSetting.get('liveMap')?.value === req.params.id) q.setSetting.run('liveMap', '');
  invalidate(); res.json({ ok: true });
});
app.put('/api/live', staff, (req, res) => {
  const id = String(req.body?.mapId || '');
  if (id && !q.map.get(id)) return res.status(404).json({ error: 'No such map.' });
  q.setSetting.run('liveMap', id); invalidate(); res.json({ ok: true });
});
app.put('/api/stock/:id', staff, (req, res) => {
  const instore = Math.max(0, req.body?.instore | 0), instorage = Math.max(0, req.body?.instorage | 0);
  if (!q.product.get(req.params.id)) return res.status(404).json({ error: 'No such product.' });
  q.setStock.run({ id: req.params.id, instore, instorage, now: Date.now() }); invalidate(); res.json({ ok: true });
});
app.post('/api/stock/import', staff, express.text({ type: '*/*', limit: '2mb' }), (req, res) => {
  const r = importStockCsv(String(req.body || '')); invalidate(); res.json(r);
});
// Virtual stock: find products, see shop-floor / stockroom units and their product sheet.
app.get('/api/staff/inventory', staff, (req, res) => {
  const words = String(req.query.q || '').toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  const only = String(req.query.only || '');
  const items = catalog().all.filter(p => {
    const hay = (p.brand + ' ' + p.title + ' ' + p.type).toLowerCase();
    if (!words.every(w => hay.includes(w))) return false;
    if (only === 'instore') return p.instore > 0;
    if (only === 'instorage') return p.instorage > 0;
    if (only === 'none') return !p.instore && !p.instorage;
    return true;
  });
  const totals = catalog().all.reduce((t, p) => ({ instore: t.instore + (p.instore || 0), instorage: t.instorage + (p.instorage || 0) }), { instore: 0, instorage: 0 });
  res.json({ total: items.length, totals, items: items.slice(0, 40).map(p => {
    const { _source, ...details } = getDetails(p.id) || {};
    return { id: p.id, title: p.title, type: p.type, price: p.price, instore: p.instore, instorage: p.instorage, details, source: _source || 'none' };
  }) });
});
app.put('/api/staff/details/:id', staff, (req, res) => {
  if (!q.product.get(req.params.id)) return res.status(404).json({ error: 'No such product.' });
  res.json({ ok: true, details: saveStaffDetails(req.params.id, req.body?.details) });
});
app.get('/api/stock', staff, (req, res) => res.json({ items: catalog().all.map(p => ({ id: p.id, title: p.title, instore: p.instore, instorage: p.instorage })) }));

/* ---------- static ---------- */
app.use(express.static(resolve('public'), { maxAge: '1h', setHeaders: (res, p) => {
  if (/[\\/](tex|img)[\\/]/.test(p)) res.set('Cache-Control', 'public, max-age=604800, immutable');
  else if (/\.(html|js|css|json)$/.test(p)) res.set('Cache-Control', 'no-cache'); // revalidate (ETag) so an update never mixes old and new scripts
} }));

app.listen(PORT, () => console.log(`Store assistant on http://localhost:${PORT}  (AI: ${cfg.mock ? 'demo mode, no OpenAI key' : cfg.textModel + ' + ' + cfg.voiceModel})`));
