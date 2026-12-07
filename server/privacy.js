// Removes personal data from customer messages before they are sent to OpenAI.
const MARK = '[removed]';

/* Luhn check, so model numbers and prices are not mistaken for card numbers. */
function luhn(d) {
  let s = 0, alt = false;
  for (let i = d.length - 1; i >= 0; i--) { let n = +d[i]; if (alt) { n *= 2; if (n > 9) n -= 9; } s += n; alt = !alt; }
  return s % 10 === 0;
}

export function redact(text) {
  return String(text || '')
    // e-mail addresses
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, MARK)
    // IBAN (IE29 AIBK 9311 5212 3456 78 and the like)
    .replace(/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){2,7}(?:\s?[A-Z0-9]{1,3})?\b/gi, m => /\d{6,}/.test(m.replace(/\s/g, '')) ? MARK : m)
    // card numbers: 13 to 19 digits that pass the Luhn check
    .replace(/\b(?:\d[ -]?){12,18}\d\b/g, m => { const d = m.replace(/\D/g, ''); return d.length >= 13 && luhn(d) ? MARK : m; })
    // phone numbers: 8 or more digits, with optional +, spaces, dots, dashes or brackets
    .replace(/(?<![\w€])\+?\(?\d[\d\s().-]{6,}\d(?![\w€])/g, m => m.replace(/\D/g, '').length >= 8 ? MARK : m);
}
