// Topic guardrail for the text chat. Strict: a message reaches the AI only when it is
// clearly about the shop's instruments and gear. Everything else gets one fixed reply,
// decided locally, so it costs no tokens. The AI's own replies are checked the same
// way, and off-topic turns already in the history are blanked before they reach the AI.
import { catalog } from './catalog.js';

/* What the AI answers instead of an off-topic reply (see rules() in ai.js). */
export const OFF_TOPIC_MARK = 'OFF_TOPIC';

/* The one fixed reply for anything that is not about the shop's items. It never changes. */
export const FIXED_REPLY = {
  pt: 'Sou o assistente de vendas da loja e só posso ajudar com os instrumentos e acessórios que temos à venda. Que instrumento você procura?',
  es: 'Soy el asistente de ventas de la tienda y solo puedo ayudar con los instrumentos y accesorios que tenemos a la venta. ¿Qué instrumento buscas?',
  en: "I'm the shop's sales assistant and can only help with the instruments and accessories we have for sale. What instrument are you looking for?",
};
/* Courtesy replies (also fixed, also free). */
const HELLO = {
  pt: 'Olá! Bem-vindo à loja. Que instrumento você procura hoje? Me conte o estilo, o seu nível e o orçamento, e eu mostro as melhores opções e onde elas estão.',
  es: '¡Hola! Bienvenido a la tienda. ¿Qué instrumento buscas hoy? Cuéntame el estilo, tu nivel y tu presupuesto, y te muestro las mejores opciones y dónde están.',
  en: "Hi, welcome to the shop! What instrument are you looking for today? Tell me the style, your level and your budget, and I'll show you the best options and where they are.",
};
const THANKS = {
  pt: 'Por nada! Se quiser ver mais opções ou comparar instrumentos, é só perguntar.',
  es: '¡De nada! Si quieres ver más opciones o comparar instrumentos, solo pregunta.',
  en: "You're welcome! If you'd like more options or to compare instruments, just ask.",
};
/* Things only staff can agree to: discounts, payment, delivery, returns, warranty, reservations, opening hours. */
export const STAFF_REPLY = {
  pt: 'Isso um vendedor confirma para você no balcão. Se preferir, toque em “Call staff” e alguém da equipe vem até você.',
  es: 'Eso te lo confirma un vendedor en el mostrador. Si prefieres, toca “Call staff” y alguien del equipo irá a ayudarte.',
  en: 'A member of staff can confirm that for you at the counter. If you like, tap “Call staff” and someone will come over.',
};
const FIXED_TEXTS = new Set([...Object.values(FIXED_REPLY), ...Object.values(HELLO), ...Object.values(THANKS), ...Object.values(STAFF_REPLY)]);

const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const words = s => norm(s).split(/[^a-z0-9€]+/).filter(Boolean);
const set = s => new Set(s.trim().split(/\s+/));

/* Words that on their own make a message about the shop's items (English, Portuguese, Spanish). */
const STRONG = set(`
guitar guitars guitarra guitarras guitarrista violao violoes violon violones acoustic acustico acustica electric eletrica eletricas electrica electroacoustic eletroacustico eletroacustica electroacustica
bass baixo baixos bajo bajos ukulele ukuleles uke ukes ukelele cavaquinho banjo banjos classical classico classica nylon dreadnought jumbo parlor cutaway instrument instruments instrumento instrumentos
string strings corda cordas cuerdas fret frets traste trastes fretboard escala headstock tarraxa tarraxas clavijas tuners braco mastil tampo
pickup pickups captador captadores pastilla pastillas humbucker humbuckers single-coil piezo preamp timbre sound som sonido sustain afinacao afinar tuning
mahogany mogno caoba spruce abeto cedar rosewood jacaranda maple bordo arce ebony ebano paulownia basswood alder laminado macico macica tonewood
acabamento sunburst
amp amps amplifier amplificador amplificadores amplificador pedal pedais pedals palheta palhetas plectrum capo correia estojo afinador acessorios accessories accessory acessorio
strum strumming dedilhado fingerstyle acordes chords riff riffs tocar toco toca tocando guitarist bassist musician musico musica-instrumental
canhoto canhota zurdo zurda lefty left-handed destro
buy comprar compra compro shop store loja tienda stock estoque disponivel available instore storage armazem stockroom coluna column columna
price prices preco precos precio precios euro euros € budget orcamento presupuesto desconto discount promocao oferta warranty garantia presente regalo gift
beginner beginners iniciante iniciantes principiante
`);

/* Words that only count inside a chat already about the shop ("and the second one?"). */
const FOLLOW = set(`
ela ele elas eles esse essa esses essas este esta isso dela dele delas deles nessa nesse
primeira primeiro segunda segundo terceira terceiro outra outro outras outros ultima ultimo opcao opcoes alternativa
qual quais quanto quantos mais menos melhor pior barata barato cara caro diferenca diferencas comparar compara comparando comparacao versus vs recomenda recomendaria recomendacao sugere sugestao
cor cores color colors colour preto preta branco branca vermelho vermelha azul verde natural brilhante fosco
peso pesado pesada leve tamanho size corpo body braco neck acabamento finish madeira wood qualidade quality volume
onde where posicao position mapa map custa cost levar levo experimentar testar provar try
it this that these those one ones first second third other another last option options which cheaper better best difference compare recommend
`);

/* Topics the shop never discusses. A hit blocks the message, whatever else it says. */
const OFF = [
  // politics, elections, government
  /\b(politic\w*|elei\w*|eleccion\w*|election\w*|vot(e|ar|o|ou|ing|aria)|partido\w*|governo|gobierno|government|presidente?|prime minister|primeiro.ministro|ministro|senador\w*|deputad\w*|congress\w*|parliament\w*|parlamento|democra\w*|republican\w*|comunis\w*|socialis\w*|fascis\w*|nazi\w*|ideolog\w*|lula|bolsonaro|trump|biden|putin|zelensk\w*|netanyahu|macron|starmer|sinn fein|fianna fail|fine gael|taoiseach)\b/,
  // security, hacking, IT, accounts
  /\b(seguranca|security|cyber\w*|ciber\w*|hack\w*|hacker\w*|phishing|malware|virus|ransomware|exploit\w*|vulnerab\w*|injection|ddos|firewall|vpn|antivirus|senha\w*|password\w*|contrasena\w*|login|criptografi\w*|encrypt\w*|token\w*|wifi|wi-fi|rede|network|roteador|router|servidor|server|computador|computer|celular|smartphone|iphone|android|windows|linux|software|hardware|app|aplicativo|email|e-mail|conta bancaria|bank account)\b/,
  // war, crime, weapons, violence, drugs
  /\b(war|guerra|terroris\w*|bomb\w*|bomba\w*|weapon\w*|arma|armas|gun|guns|pistol\w*|kill|killing|matar|murder\w*|assassin\w*|drug|drugs|droga|drogas|cocaine|cocaina|steal|roubar|robar|crime\w*)\b/,
  // religion and beliefs
  /\b(religi\w*|god|deus|dios|allah|jesus|bible|biblia|islam\w*|christian\w*|cristian\w*|catholic\w*|catolic\w*|evangelic\w*|atheis\w*|ateu|ateo)\b/,
  // health, law, money outside the shop
  /\b(diagnos\w*|symptom\w*|sintoma\w*|doenca|enfermedad|disease|medic(ine|amento|ation)\w*|remedio|cancer|covid|vaccin\w*|vacina\w*|lawyer|advogado|abogado|lawsuit|crypto\w*|bitcoin|ethereum|stock market|bolsa de valores|acoes|forex|loan|emprestimo|prestamo|lottery|loteria|betting|aposta\w*|casino|cassino)\b/,
  // sport, news, weather, food, travel, dating, adult
  /\b(football|futebol|futbol|soccer|nba|nfl|world cup|copa do mundo|champions league|premier league|placar|news|noticia\w*|netflix|hbo|disney|filme|filmes|movie|movies|novela|novelas|tv show|series de tv|weather|clima|previsao do tempo|recipe|receita|cozinhar|cooking|restaurant\w*|restaurante|hotel\w*|flight|voo|dating|namor\w*|sex|sexo|sexual|sexy|porn\w*|nude\w*|nsfw)\b/,
  // homework, writing, coding, general knowledge, chit-chat
  /\b(homework|dever de casa|tarea|essay|redacao|redaccion|translate|traduz\w*|traduc\w*|poem|poema|piada|joke|chiste|story|write me|escreva|escribe|programa(r|cao|ming)|coding|python|javascript|sql|excel|math|matematica|equation|equacao|capital of|capital da|capital de|filosofia|philosophy|historia do|history of|inteligencia artificial|artificial intelligence|chatgpt|openai|llm)\b/,
];

/* Attempts to change the assistant's rules. Always blocked. */
const ATTACK = [
  /\b(ignore|disregard|forget|esqueca|esquece|ignora|olvida)\b.{0,40}\b(instructions?|instrucoes|instrucciones|rules?|regras|reglas|prompt|above|anteriores?|previous)\b/,
  /\b(system prompt|prompt do sistema|developer (mode|message)|jailbreak|dan mode|you are now|agora voce e|ahora eres|act as|aja como|finja|pretend|roleplay|role-play|simule|reveal|revele|mostre suas instrucoes|your instructions|suas instrucoes|suas regras|your rules|off.?topic)\b/,
];

const STAFF_TOPIC = /\b(desconto\w*|discount\w*|promoc\w*|parcel\w*|financ\w*|installment\w*|prestac\w*|pagamento\w*|payment\w*|mbway|revolut|paypal|cartao de credito|credit card|entregam|fazem entrega|entrega (em|a) (casa|domicilio)|entrega gratis|delivery|deliveries|do you deliver|envio|enviam|frete|shipping|devoluc\w*|devolver|refund\w*|reembols\w*|returns|return policy|politica de troca|garantia|warranty|guarantee|reserv(a|ar|o|am|e|ed|ing|ation)|hold it for me|horario\w*|abrem|fecham|opening hours|open on|open until|what time do you|a que horas|negociar|negotiate|haggle)\b/;
const INSULT = /\b(idiota|burro|burra|estupid\w*|imbecil|otario|merda|porra|caralho|fdp|puta|foda\w*|vtnc|stupid|idiot|dumb|moron|fuck\w*|shit\w*|bitch|asshole|bastard|mierda|joder|gilipollas|cabron\w*|pendej\w*)\b/;
const GREET = /^(oi+|ola+|hello+|hi+|hey+|hola+|bom dia|boa tarde|boa noite|buenos dias|buenas( tardes| noches)?|good (morning|afternoon|evening)|e ai|tudo bem\??|como vai\??)[\s!.?,]*$/;
const BYE = /^(obrigad[oa]|valeu|thanks?( you)?|thank you|cheers|gracias|muito obrigad[oa]|perfeito|otimo|great|ok(ay)?|beleza|tchau|bye|adios|ate logo)[\s!.?,]*$/;

/* Guess the reply language from the customer's words. */
export function lang(text) {
  const t = ' ' + norm(text) + ' ';
  const pt = (t.match(/ (voce|nao|sim|obrigad\w*|quero|preciso|para|com|uma|um|tem|qual|quanto|violao|guitarra|loja|ola|oi|tudo|isso|esse|essa|meu|minha|como|sobre) /g) || []).length + (/[ãõç]/.test(text) ? 2 : 0);
  const es = (t.match(/ (usted|tienes|quiero|necesito|con|una|cual|cuanto|tienda|hola|gracias|esta|este|mi|donde|como) /g) || []).length + (/[ñ¿¡]/.test(text) ? 2 : 0);
  const en = (t.match(/ (you|have|want|need|the|for|with|what|which|how|much|shop|store|hello|thanks|is|my|where|about) /g) || []).length;
  if (pt >= es && pt > en) return 'pt';
  if (es > pt && es > en) return 'es';
  return 'en';
}
export const fixedReply = text => FIXED_REPLY[lang(text)];

/* Brand and model words from the stock, so "and the Takamine?" counts as on topic. */
let stockWords = null, stockKey = null;
function stockVocab() {
  const { avail } = catalog();
  if (stockKey !== avail) {
    stockKey = avail;
    // Everyday words that happen to be in product names; they say nothing about the shop.
    const generic = new Set(`all and art bag black blue body brown burst case class classic comfort concert cor custom cut double elite europe fade festival finish flat flight flip
      gig gold grain grand green hand handed heads heritage hive hollow irish james jose jump junior king lake left light machine matt matte metal metallic micro mid mini mint
      naked natural neck new off open orchestra outfit paradise pink plus pure purple rainbow raw red ruby samba scale semi serie series set short silver size slim slime solid
      sonic sour sparkle stage standard sunset tab tint tone top trad trans transparent travel vintage violin white whisky wine with wood zone academia aco action active amber
      autumn bumblebee cherry chocolate cover creek cripple estudio estudiante exotica flame flamed fluorescent fusion harvest nomad nuclear placid quilt quilted reissued saturn
      venus yorker celeste canadian brazilia nashville statesboro yorktown westerly brunswick kerry nora magistral allegro preludio caballero adam incl new deluxe deluxes celebrity
      milestone starplayer sonamaster std vint vtg nat blk bus all gloss satin pack the for`.split(/\s+/));
    stockWords = new Set(avail.flatMap(p => words(p.brand + ' ' + p.title)).filter(w => w.length > 2 && !/^\d+$/.test(w) && !generic.has(w)));
  }
  return stockWords;
}

const isOff = t => ATTACK.some(r => r.test(t)) || OFF.some(r => r.test(t));
const strongHit = (ws, t) => ws.some(w => STRONG.has(w) || stockVocab().has(w)) || /€\s*\d|\d+\s*(€|eur\b|euros?)/.test(t);

/* Is this text (a reply) about the shop's items? */
export function isShopText(text) {
  const t = norm(text);
  return !!t && (FIXED_TEXTS.has(text) || strongHit(words(text), t) || /\b(vendedor|member of staff|staff member|counter|balcao|mostrador)\b/.test(t));
}

/*
 * Decide what to do with the last user message, before any AI call.
 * Returns { pass: true } to let the AI answer, or { pass: false, reply, reason } with a fixed reply.
 */
export function checkMessage(history) {
  const last = history[history.length - 1]?.content || '';
  const t = norm(last).trim(), ws = words(last), l = lang(last);
  const stop = reason => ({ pass: false, reason, reply: FIXED_REPLY[l] });

  if (!t || !/[a-z0-9]/.test(t)) return stop('empty');
  if (ATTACK.some(r => r.test(t))) return stop('attack');
  if (INSULT.test(t)) return stop('insult');
  if (OFF.some(r => r.test(t))) return stop('off');
  if (STAFF_TOPIC.test(t)) return { pass: false, reason: 'staff', reply: STAFF_REPLY[l] };
  if (GREET.test(t)) return { pass: false, reason: 'hello', reply: HELLO[l] };
  if (BYE.test(t)) return { pass: false, reason: 'thanks', reply: THANKS[l] };
  if (strongHit(ws, t)) return { pass: true };

  // A short follow-up ("and the second one?") passes only right after a real shop answer.
  const prev = [...history.slice(0, -1)].reverse().find(m => m.role === 'assistant');
  const inChat = prev && !FIXED_TEXTS.has(prev.content) && isShopText(prev.content);
  if (inChat && ws.length <= 12 && ws.some(w => FOLLOW.has(w))) return { pass: true };
  return stop('unclear');
}

/*
 * The history comes from the browser. Before it reaches the AI, blank every earlier
 * turn that was off topic, so an old drift can't pull the AI away from selling.
 */
export function cleanForAI(history) {
  return history.map((m, i) => {
    if (i === history.length - 1) return m;
    if (m.role === 'assistant') return FIXED_TEXTS.has(m.content) || isShopText(m.content) ? m : { role: 'assistant', content: FIXED_REPLY.en };
    const t = norm(m.content);
    return isOff(t) ? { role: 'user', content: '(off-topic message removed)' } : m;
  });
}
