// Spending caps, cool-downs and daily counters for the assistant.
// Counters live in SQLite (table usage), one row per day and key. Keys with ":c:" are
// per customer device and stay out of the staff dashboard.
import { createHash } from 'node:crypto';
import { q } from './db.js';

const num = (v, d) => Number.isFinite(+v) && +v > 0 ? +v : d;
export const LIMITS = {
  dailyTokens: num(process.env.DAILY_TOKEN_BUDGET, 2_000_000),       // whole shop, per day
  clientDailyTokens: num(process.env.CLIENT_DAILY_TOKENS, 150_000),  // one conversation
  clientDailyMessages: num(process.env.CLIENT_DAILY_MESSAGES, 40),   // AI messages in one conversation
  maxMessageChars: num(process.env.MAX_MESSAGE_CHARS, 300),
  strikes: num(process.env.STRIKES_BEFORE_PAUSE, 3),                 // fixed replies in a row
  pauseMin: num(process.env.PAUSE_MINUTES, 10),
  dailyVoice: num(process.env.DAILY_VOICE_SESSIONS, 100),
  clientDailyVoice: num(process.env.CLIENT_DAILY_VOICE_SESSIONS, 5),
};

const today = () => new Date().toISOString().slice(0, 10);
/* Device ids are hashed so the counters never hold what the browser sent. */
const cid = id => createHash('sha256').update('cid:' + String(id || 'anon')).digest('hex').slice(0, 16);

export const bump = (key, n = 1) => { if (n > 0) q.bump.run(today(), key, Math.round(n)); };
export const get = key => q.usage.get(today(), key)?.n || 0;
export const bumpClient = (key, id, n = 1) => bump(`${key}:c:${cid(id)}`, n);
export const getClient = (key, id) => get(`${key}:c:${cid(id)}`);

/* ---------- token budget ---------- */
export function addTokens(id, usage) {
  const n = usage?.total_tokens || ((usage?.input_tokens || 0) + (usage?.output_tokens || 0));
  bump('tokens', n); if (id) bumpClient('tokens', id, n);
}
/* null when the AI may answer, else why not. */
export function overBudget(id) {
  if (get('tokens') >= LIMITS.dailyTokens) return 'shop';
  if (getClient('tokens', id) >= LIMITS.clientDailyTokens) return 'client';
  if (getClient('msgs', id) >= LIMITS.clientDailyMessages) return 'client';
  return null;
}

/* ---------- cool-down after repeated fixed replies ---------- */
const strikes = new Map(); // device -> { n, until }
export function paused(id) {
  const s = strikes.get(cid(id));
  return !!(s && s.until > Date.now());
}
export function strike(id) {
  const k = cid(id), s = strikes.get(k) || { n: 0, until: 0 };
  s.n++;
  if (s.n >= LIMITS.strikes) { s.until = Date.now() + LIMITS.pauseMin * 60000; s.n = 0; bump('paused'); }
  strikes.set(k, s);
}
export const clearStrikes = id => strikes.delete(cid(id));
setInterval(() => { const now = Date.now(); for (const [k, s] of strikes) if (s.until < now && !s.n) strikes.delete(k); }, 10 * 60000).unref();

/* ---------- voice ---------- */
export function voiceAllowed(id) {
  if (get('voice') >= LIMITS.dailyVoice) return false;
  return getClient('voice', id) < LIMITS.clientDailyVoice;
}
export function countVoice(id) { bump('voice'); bumpClient('voice', id); }

/* ---------- kill switch ---------- */
export function aiEnabled() {
  if (process.env.AI_ENABLED === '0') return false;
  return q.getSetting.get('aiEnabled')?.value !== '0';
}
export const setAiEnabled = on => q.setSetting.run('aiEnabled', on ? '1' : '0');

/* ---------- staff dashboard ---------- */
export function stats(days = 7) {
  const from = new Date(Date.now() - (days - 1) * 864e5).toISOString().slice(0, 10);
  const rows = q.usageDays.all(from);
  const byDay = {};
  const queries = {};
  for (const r of rows) {
    if (r.key.startsWith('q:')) { queries[r.key.slice(2)] = (queries[r.key.slice(2)] || 0) + r.n; continue; }
    (byDay[r.day] = byDay[r.day] || {})[r.key] = r.n;
  }
  const top = Object.entries(queries).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([query, n]) => ({ query, n }));
  return { today: byDay[today()] || {}, days: byDay, topSearches: top, limits: LIMITS, aiEnabled: aiEnabled() };
}
