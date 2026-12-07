// Checks an AI reply before the customer sees it: prices, places on the map, promises
// only staff can make, and absolute claims. Returns a list of problems (empty when fine).
import { catalog } from './catalog.js';

/* What the assistant says when a customer asks about something only staff can agree to. */
export const STAFF_LINE = {
  pt: 'Isso um vendedor confirma para você no balcão.',
  es: 'Eso te lo confirma un vendedor en el mostrador.',
  en: 'A member of staff can confirm that for you at the counter.',
};

const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/* Euro amounts: "€227", "227 €", "227 euros", "€ 1.299,00", "1,299.50 euro". */
export function amounts(text) {
  const out = [];
  const re = /€\s*(\d{1,3}(?:[.,\s]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)|(\d{1,3}(?:[.,\s]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(?:€|euros?\b|eur\b)/gi;
  let m;
  while ((m = re.exec(text))) {
    const s = (m[1] || m[2]).replace(/\s/g, '');
    const d = s.match(/^(.*?)[.,](\d{1,2})$/); // decimal part: 1 or 2 digits after the last separator
    const v = d ? parseFloat(d[1].replace(/[.,]/g, '') + '.' + d[2]) : parseFloat(s.replace(/[.,]/g, ''));
    if (Number.isFinite(v)) out.push(v);
  }
  return out;
}

/* "Column 2, position 13" / "coluna 2, posição 13" / "columna 2, posición 13". */
function places(text) {
  const out = [];
  const re = /\b(?:column|coluna|columna)\s*(\d+)\D{0,30}?\b(?:position|posicao|posicion)\s*(\d+)/g;
  let m; const t = norm(text);
  while ((m = re.exec(t))) out.push(`${+m[1]}:${+m[2]}`);
  return out;
}

const PROMISES = /\b(desconto|descontos|discount\w*|promocao|promocoes|parcel\w*|financ\w*|installment\w*|prestac\w*|reserv(a|ar|amos|o|e|ed|ing|ation)|frete|envio|enviamos|shipping|ship it|deliver(y|ies)|entregamos|entrega (em casa|gratis|a domicilio|no mesmo dia)|devoluc\w*|refund\w*|reembols\w*|return policy|politica de troca|garantia|warranty|guarantee)\b/;
const ABSOLUTE = /\b(o melhor do mercado|a melhor do mercado|melhor (guitarra|violao|baixo|ukulele|instrumento) do mundo|the best on the market|best (guitar|bass|instrument) in the world|el mejor del mercado|garantid[oa]s?|guaranteed|garantizad[oa]|som perfeito|perfect sound|sonido perfecto|afinacao perfeita|100\s?%|imbativel|unbeatable|insuperavel|nunca (falha|desafina)|never (fails|goes out of tune))\b/;

/*
 * reply: the AI's text. ctx: { userText, toolIds } — what the customer wrote in this chat
 * and the ids of products the tools returned in this request.
 */
export function checkReply(reply, ctx = {}) {
  const problems = [];
  const { avail, byId } = catalog();
  const t = norm(reply);

  // Prices: every amount must be a stock price, a number the customer gave, or a
  // difference/sum of two prices of products the tools returned.
  const ok = new Set(avail.map(p => Math.round(Number(p.price) * 100)));
  amounts(ctx.userText || '').forEach(v => ok.add(Math.round(v * 100)));
  (String(ctx.userText || '').match(/\d+(?:[.,]\d+)?/g) || []).forEach(v => ok.add(Math.round(parseFloat(v.replace(',', '.')) * 100)));
  const tp = [...new Set(ctx.toolIds || [])].map(id => byId.get(id)).filter(Boolean).map(p => Number(p.price));
  for (let i = 0; i < tp.length; i++) for (let j = 0; j < tp.length; j++) if (i !== j) {
    ok.add(Math.round(Math.abs(tp[i] - tp[j]) * 100)); ok.add(Math.round((tp[i] + tp[j]) * 100));
  }
  const badPrices = amounts(reply).filter(v => ![-1, 0, 1].some(d => ok.has(Math.round(v * 100) + d)));
  if (badPrices.length) problems.push(`these amounts are not prices from the shop's stock: ${badPrices.map(v => '€' + v).join(', ')}. Use only prices exactly as the tools give them.`);

  // Places on the map must exist.
  const real = new Set(avail.filter(p => p.location).map(p => `${p.location.column}:${p.location.position}`));
  const badPlaces = places(reply).filter(k => !real.has(k));
  if (badPlaces.length) problems.push(`these column/position pairs do not exist: ${badPlaces.join(', ')}. Use the "where" text from the tools exactly.`);

  // Promises only staff can make.
  if (PROMISES.test(t) && !Object.values(STAFF_LINE).some(l => reply.includes(l)) && !/\b(vendedor|member of staff|staff member|equipe|equipo)\b.{0,50}\bconfirm/.test(t)) {
    problems.push(`it talks about discounts, payment plans, reservations, delivery, returns or warranty. You cannot promise or explain any of these: say only "${STAFF_LINE.en}" (in the customer's language, exactly) about that part.`);
  }

  // Absolute or guaranteed claims.
  const abs = t.match(ABSOLUTE);
  if (abs) problems.push(`it makes an absolute claim ("${abs[0]}"). Be enthusiastic but truthful: no "best on the market", "guaranteed", "perfect" or "100%".`);

  return problems;
}
