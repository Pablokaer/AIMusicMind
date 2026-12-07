// Product sheets: the shop's own database of what each instrument is like. The assistant reads
// these instead of searching the web. A first sheet is derived from the product's name and type
// (woods, size, cutaway, pickups, left-handed, colour, what comes with it); staff can edit any sheet,
// and an edited sheet is never overwritten.
import { db, q } from './db.js';

/* What every instrument of a type has in common (true of the type, not a claim about one model). */
const TYPE = {
  classical: { strings: 'nylon strings', sound: 'warm, soft, rounded tone', play: 'nylon strings are gentle on fingertips; wide, flat neck', suits: 'beginners, classical, flamenco, fingerstyle, bossa nova' },
  acoustic: { strings: 'steel strings', sound: 'bright, crisp tone that projects without an amp', play: 'slimmer neck than a classical guitar', suits: 'strumming, singing along, folk, pop, rock' },
  electro: { strings: 'steel strings', sound: 'acoustic tone unplugged; plugs into an amp or PA for gigs', play: 'slimmer neck than a classical guitar', suits: 'playing live, open mics, recording, church bands', electronics: 'built-in pickup and preamp' },
  electric: { strings: 'steel strings', sound: 'from clean and sparkling to overdriven, shaped by the amp and pickups', play: 'thin neck and light strings, easy for bends and chords', suits: 'rock, blues, pop, metal, jazz', electronics: 'magnetic pickups; needs an amp' },
  bass: { strings: '4 strings', sound: 'deep, solid low end that drives the band', play: 'longer neck, thicker strings', suits: 'band players, rock, pop, funk, jazz', electronics: 'pickups; needs a bass amp' },
  ukulele: { strings: '4 nylon strings', sound: 'bright, cheerful, sweet tone', play: 'small, light and easy to learn: first chords come fast', suits: 'beginners, kids, travel, singing along' },
  banjo: { strings: 'banjo strings', sound: 'bright, punchy, ringing tone that cuts through', play: 'drum-like head gives fast, crisp attack', suits: 'folk, bluegrass, Irish trad, country' },
};

/* Things the name tells us. Each: test on the lowercase title -> fact. */
const FROM_NAME = [
  [/\bsolid\b.*\b(spruce|cedar|mahogany|top)\b|\bsolid (canadian )?(cedar|spruce|mahogany)/, t => ['body', `solid ${(t.match(/(canadian cedar|cedar|spruce|mahogany)/) || ['wood'])[0]} top: richer tone that opens up as it is played`]],
  [/\bspruce\b/, () => ['body', 'spruce top: clear, articulate, bright tone']],
  [/\bcedar\b/, () => ['body', 'cedar top: warm, responsive tone, lovely for fingerpicking']],
  [/\bmahogany\b|\bsapel+e?i?\b/, t => ['body', /sapel/.test(t) ? 'sapele (mahogany family) body: warm, focused midrange' : 'mahogany: warm, woody tone with strong mids']],
  [/\bmaple\b|mapleglo/, () => ['body', 'maple: bright, tight, defined tone']],
  [/\brosewood\b|\brbrd\b/, () => ['body', 'rosewood: rich lows and sparkling highs']],
  [/\bkoa\b/, () => ['body', 'koa: sweet, bright, singing tone']],
  [/\blinden\b|basswood/, () => ['body', 'linden (basswood): light, balanced, even tone']],
  [/\bwalnut\b/, () => ['body', 'walnut: warm, balanced tone']],
  [/\bpaulownia\b/, () => ['body', 'paulownia body: very light and comfortable']],
  [/open pore/, () => ['finish', 'open-pore finish: natural feel, lets the wood grain show']],
  [/\bflame[d]?\b|\bquilt(ed)?\b/, () => ['finish', 'figured (flame/quilt) top: striking 3D look']],
  [/\bgloss\b/, () => ['finish', 'gloss finish']],
  [/\bmatte?\b|\bsatin\b/, () => ['finish', 'satin/matte finish: smooth, natural feel']],
  [/\bcutaway\b|\bce\b|\d+ce\b|\bcec?\d/, () => ['body', 'cutaway: easy reach to the high frets']],
  [/\bdreadna?ought\b/, () => ['body', 'dreadnought body: big, bold, loud sound with strong bass']],
  [/\bjumbo\b/, () => ['body', 'jumbo body: very full, powerful sound']],
  [/\bparlou?r\b/, () => ['body', 'parlour body: small, comfortable, focused and vintage-sounding']],
  [/\b(om|auditorium|concert|grand concert)\b/, () => ['body', 'mid-size body: balanced and comfortable']],
  [/\b(travel|mini)\b|\bjr2?\b/, () => ['size', 'compact travel size: easy to carry and great for smaller players']],
  [/\b1\/2\b|half size/, () => ['size', '1/2 size: for younger children (about 5 to 8 years)']],
  [/\b3\/4\b/, () => ['size', '3/4 size: for children about 8 to 12, or smaller adults']],
  [/\b4\/4\b|full size/, () => ['size', 'full size (4/4)']],
  [/\bsoprano\b/, () => ['size', 'soprano: the classic small ukulele sound']],
  [/\bconcert\b.*\buk/, () => ['size', 'concert size: a bit bigger, fuller sound and more room for fingers']],
  [/\btenor\b/, () => ['size', 'tenor size: fuller, deeper sound']],
  [/\bbaritone\b/, () => ['size', 'baritone: deeper, guitar-like tone']],
  [/left[\s-]?hand|\blh\b|\blef hand\b|lefthand/, () => ['play', 'left-handed']],
  [/\b5[\s-]?string|\b5 str\b|\bbass25\b/, () => ['strings', '5 strings: extra low B for a wider range']],
  [/\bfretless\b/, () => ['play', 'fretless: smooth, singing "mwah" tone']],
  [/\bshort scale\b|\bshort\b.*\bbass\b/, () => ['play', 'short scale: easier reach, great for smaller hands']],
  [/\bhumb|\bhh\b|\bhsh\b|\bhss\b/, () => ['electronics', 'humbucker pickup(s): thick, powerful, low-noise tone']],
  [/\bp90\b/, () => ['electronics', 'P-90 pickups: raw, punchy, vintage bite']],
  [/\bfloyd\b/, () => ['electronics', 'Floyd Rose-style locking tremolo: big dive bombs that stay in tune']],
  [/\bsemi\b|\bhollow\b/, () => ['body', 'semi-hollow body: airy, warm, resonant tone']],
  [/\bresonator\b/, () => ['body', 'resonator: louder, brighter projection']],
  [/\bpickup\b|\belectro\b|\b[a-z]*\d+e\b|\bsce\b|\bce\b/, () => ['electronics', 'pickup: plug into an amp or PA']],
  [/\bpreamp\b|\beq\b/, () => ['electronics', 'built-in preamp with EQ']],
  [/\bbag\b|gig ?bag|w\/bag|& bag|\+ bag/, () => ['included', 'gig bag included']],
  [/\bhard ?case\b|\bcase\b/, () => ['included', 'case included']],
  [/\boutfit\b|\bpack\b/, () => ['included', 'starter outfit with accessories']],
];
const COLOURS = ['sunburst', 'violin burst', 'silver burst', 'tobacco', 'cherry', 'natural', 'black', 'white', 'red', 'blue', 'sonic blue', 'metallic blue', 'green', 'pink', 'purple', 'amber', 'gold', 'silver', 'burgundy', 'wine', 'brown', 'chocolate', 'mint', 'rainbow', 'yellow', 'orange', 'blonde'];

export function deriveDetails(p) {
  const t = String(p.title || '').toLowerCase().replace(/\s+/g, ' ');
  const base = TYPE[p.type] || {};
  const d = { sound: base.sound, playability: base.play, strings: base.strings, electronics: base.electronics, suits: base.suits };
  const add = (k, v) => { d[k] = d[k] ? (d[k].includes(v) ? d[k] : d[k] + '; ' + v) : v; };
  for (const [re, fact] of FROM_NAME) if (re.test(t)) { const [k, v] = fact(t); add(k === 'play' ? 'playability' : k, v); }
  const noBrand = p.brand ? t.split(String(p.brand).toLowerCase()).join(' ') : t; // "Gold Tone" is a brand, not a colour
  const colour = COLOURS.filter(c => noBrand.includes(c)).sort((a, b) => b.length - a.length)[0];
  if (colour) add('finish', colour + ' colour');
  if (p.type === 'classical' && /\b(sce|ce|electro|pickup)\b/.test(t)) d.electronics = 'built-in pickup: plug into an amp or PA';
  return Object.fromEntries(Object.entries(d).filter(([, v]) => v));
}

/* Fill in a derived sheet for every product that has none (staff-edited sheets are kept). */
export function seedDetails() {
  const have = new Map(q.detailIds.all().map(r => [r.product_id, r.source]));
  const rows = q.products.all().map(r => JSON.parse(r.data));
  let n = 0;
  db.transaction(() => {
    for (const p of rows) {
      if (have.get(String(p.id)) === 'staff') continue;
      q.saveDetails.run(String(p.id), JSON.stringify(deriveDetails(p)), 'derived', Date.now()); n++;
    }
  })();
  return n;
}

export function getDetails(id) {
  const r = q.details.get(String(id));
  return r ? { ...JSON.parse(r.data), _source: r.source } : null;
}
export function saveStaffDetails(id, data) {
  const clean = Object.fromEntries(Object.entries(data || {})
    .filter(([k, v]) => /^[a-z_]{2,20}$/.test(k) && typeof v === 'string' && v.trim())
    .slice(0, 12).map(([k, v]) => [k, v.trim().slice(0, 300)]));
  q.saveDetails.run(String(id), JSON.stringify(clean), 'staff', Date.now());
  return clean;
}
