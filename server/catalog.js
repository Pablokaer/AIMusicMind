// Catalog snapshot (products + stock + map position) and the tools the AI may use.
// The AI only ever sees what these functions return, so it can only talk about
// products that are in stock INSTORE or INSTORAGE.
import { q } from './db.js';
import { loadCore } from './core.js';
import { bump } from './limits.js';
import { getDetails } from './details.js';

const TYPE_LABEL = { electric: 'Electric guitar', bass: 'Bass guitar', acoustic: 'Acoustic guitar', electro: 'Electro-acoustic guitar', classical: 'Classical guitar', ukulele: 'Ukulele', banjo: 'Banjo' };
let snap = null;
export const invalidate = () => { snap = null; };

export function liveMap() {
  const id = q.getSetting.get('liveMap')?.value;
  const row = id && q.map.get(id);
  const SM = loadCore();
  return row ? { id: row.id, name: row.name, layout: JSON.parse(row.layout) } : { id: null, name: 'Built-in template', layout: SM.defaultLayout() };
}

/* Everything in one pass; rebuilt after any stock or map change. */
export function catalog() {
  if (snap) return snap;
  const SM = loadCore();
  const all = q.products.all().map(r => ({ ...JSON.parse(r.data), instore: r.instore || 0, instorage: r.instorage || 0 }));
  const avail = all.filter(p => p.instore > 0 || p.instorage > 0);
  const map = liveMap();
  const slots = SM.slots(map.layout);
  const { placed } = SM.assign(avail.filter(p => p.instore > 0), slots);
  const where = new Map();
  placed.forEach(({ it, sl }) => where.set(it.id, { column: sl.col, position: sl.pos, display: sl.d.name, level: SM.levelName(sl.d, sl.li).toLowerCase(), section: sl.s.label || '' }));
  avail.forEach(p => {
    p.availability = p.instore > 0 ? 'INSTORE' : 'INSTORAGE';
    p.location = where.get(p.id) || null;
  });
  snap = { all, avail, byId: new Map(avail.map(p => [p.id, p])), map };
  return snap;
}

export function locationText(p) {
  if (p.availability === 'INSTORE' && p.location) {
    const l = p.location;
    return `On display: Column ${l.column}, Position ${l.position} (${l.display}, ${l.level} level)`;
  }
  if (p.availability === 'INSTORE') return 'In the shop; a staff member can point it out';
  return 'In the stockroom; a staff member can bring it out';
}

/* Compact record the AI sees. Prices are in euro. */
export function brief(p) {
  return {
    id: p.id, name: p.title, brand: p.brand || '', type: TYPE_LABEL[p.type] || p.type,
    price_eur: Number(p.price), availability: p.availability,
    where: locationText(p),
    left_handed: /left[\s-]?hand/i.test(p.title),
  };
}

/* Public record for the browser (cards, map). */
export function publicItem(p) {
  const { full, body, asp, rim, ...rest } = p;
  return { ...rest, asp, full, body, rim };
}

const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const SYN = {
  electric: ['electric', 'eletrica', 'electrica', 'eletrico', 'electrique', 'elektrisch'],
  bass: ['bass', 'baixo', 'bajo', 'basse'],
  acoustic: ['acoustic', 'acustico', 'acustica', 'folk', 'dreadnought', 'steel', 'aco'],
  electro: ['electro-acoustic', 'electroacoustic', 'eletroacustico', 'electroacustico', 'eletroacustica', 'pickup', 'plug'],
  classical: ['classical', 'classico', 'classica', 'nylon', 'spanish', 'flamenco', 'violao'],
  ukulele: ['ukulele', 'uke', 'ukelele', 'cavaquinho'],
  banjo: ['banjo'],
};
const LEFT = ['left', 'lefty', 'canhoto', 'canhota', 'zurdo', 'gaucher'];

export function searchCatalog(args = {}) {
  const { avail } = catalog();
  const query = norm(args.query);
  // Searched keywords feed the staff dashboard ("what are customers looking for?").
  const key = [query, ...(Array.isArray(args.types) ? args.types : [])].join(' ').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (key) bump('q:' + key);
  const toks = query.split(/[^a-z0-9.]+/).filter(t => t.length > 1);
  let types = Array.isArray(args.types) ? args.types.filter(t => TYPE_LABEL[t]) : [];
  if (!types.length) for (const [t, words] of Object.entries(SYN)) if (toks.some(k => words.includes(k))) types.push(t);
  const wantLeft = args.left_handed === true || toks.some(k => LEFT.includes(k));
  const stop = new Set(['guitar', 'guitars', 'guitarra', 'guitarras', 'the', 'for', 'and', 'with', 'uma', 'um', 'para', 'de', 'com', 'a', 'o', 'e', ...Object.values(SYN).flat(), ...LEFT]);
  const words = toks.filter(t => !stop.has(t));
  const min = Number.isFinite(+args.min_price_eur) ? +args.min_price_eur : 0;
  const max = Number.isFinite(+args.max_price_eur) && +args.max_price_eur > 0 ? +args.max_price_eur : Infinity;
  let res = avail.filter(p => {
    if (types.length && !types.includes(p.type)) return false;
    if (Number(p.price) < min || Number(p.price) > max) return false;
    if (args.brand && !norm(p.brand + ' ' + p.title).includes(norm(args.brand))) return false;
    if (wantLeft && !/left[\s-]?hand/i.test(p.title)) return false;
    if (args.availability && ['INSTORE', 'INSTORAGE'].includes(args.availability) && p.availability !== args.availability) return false;
    return true;
  }).map(p => {
    const hay = norm(p.title + ' ' + p.brand);
    const score = words.reduce((s, w) => s + (hay.includes(w) ? (w.length > 3 ? 3 : 1) : 0), 0) + (p.availability === 'INSTORE' ? .5 : 0);
    return { p, score };
  });
  if (words.length) { const hit = res.filter(r => r.score >= 1); if (hit.length) res = hit; }
  res.sort((a, b) => b.score - a.score || (args.sort === 'price_desc' ? b.p.price - a.p.price : a.p.price - b.p.price));
  const limit = Math.max(1, Math.min(10, args.limit | 0 || 6));
  return {
    total_matches: res.length,
    results: res.slice(0, limit).map(r => brief(r.p)),
    note: res.length ? undefined : 'Nothing in stock matches. Say so honestly and offer to search more broadly.',
  };
}

export function getProduct(args = {}) {
  const p = catalog().byId.get(String(args.id || ''));
  if (!p) return { error: 'Not in stock. Do not mention this product.' };
  return { ...brief(p), product_page: p.url };
}

/* Product sheet from the database: stock record + details. No web, no AI call. */
export function productSheet(args = {}) {
  const p = catalog().byId.get(String(args.id || ''));
  if (!p) return { error: 'Not in stock. Do not mention this product.' };
  const { _source, ...details } = getDetails(p.id) || {};
  return { ...brief(p), details };
}

export function showProducts(args = {}) {
  const ids = (Array.isArray(args.ids) ? args.ids : []).map(String).slice(0, 6);
  const { byId } = catalog();
  return { shown: ids.filter(id => byId.has(id)) };
}

export function catalogStats() {
  const { avail } = catalog();
  const count = t => avail.filter(p => p.type === t).length;
  return Object.fromEntries(Object.keys(TYPE_LABEL).map(t => [t, count(t)]));
}

/* Tool definitions (Responses API function schema), shared by text and voice. */
export const TOOLS = [
  {
    type: 'function', name: 'search_catalog',
    description: 'Search the shop\'s products that are in stock (INSTORE on the shop floor or INSTORAGE in the stockroom). The only source of product facts. Pass English keywords.',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: {
        query: { type: 'string', description: 'Keywords: model, brand, colour, style. English.' },
        types: { type: 'array', items: { type: 'string', enum: Object.keys(TYPE_LABEL) }, description: 'Restrict to these instrument types.' },
        brand: { type: 'string' },
        min_price_eur: { type: 'number' },
        max_price_eur: { type: 'number' },
        left_handed: { type: 'boolean' },
        availability: { type: 'string', enum: ['INSTORE', 'INSTORAGE'] },
        sort: { type: 'string', enum: ['price_asc', 'price_desc'] },
        limit: { type: 'integer', minimum: 1, maximum: 10 },
      },
    },
  },
  {
    type: 'function', name: 'get_product',
    description: 'Details for one in-stock product by id, including where it is.',
    parameters: { type: 'object', additionalProperties: false, properties: { id: { type: 'string' } }, required: ['id'] },
  },
  {
    type: 'function', name: 'get_product_details',
    description: 'The shop\'s product sheet for one in-stock product: sound, body and woods, finish, size, playability, electronics, what is included, who it suits. Call it when the customer asks about a product\'s details or sound, or to compare products; not just to list options.',
    parameters: { type: 'object', additionalProperties: false, properties: { id: { type: 'string' } }, required: ['id'] },
  },
  {
    type: 'function', name: 'show_products',
    description: 'Show product cards on the customer\'s screen and highlight the first one on the store map. Call it with the ids you recommend.',
    parameters: { type: 'object', additionalProperties: false, properties: { ids: { type: 'array', items: { type: 'string' }, maxItems: 6 } }, required: ['ids'] },
  },
];

/* Runs one tool. get_product_details is async (it may research the web); await the result. */
export function runTool(name, args) {
  if (name === 'get_product_details') {
    // Default: the shop's own database. DETAILS_SOURCE=web switches back to web research.
    if (process.env.DETAILS_SOURCE === 'web') return import('./research.js').then(m => m.getProductDetails(args));
    return productSheet(args);
  }
  if (name === 'search_catalog') return searchCatalog(args);
  if (name === 'get_product') return getProduct(args);
  if (name === 'show_products') return showProducts(args);
  return { error: 'Unknown tool' };
}
