// SQLite storage: products, stock (INSTORE / INSTORAGE), store maps, settings.
import Database from 'better-sqlite3';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { loadCore } from './core.js';

const DB_PATH = resolve(process.env.DB_PATH || 'data/store.db');
mkdirSync(dirname(DB_PATH), { recursive: true });
export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('busy_timeout = 5000');

db.exec(`
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  sort INTEGER NOT NULL,
  data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS stock (
  product_id TEXT PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
  instore INTEGER NOT NULL DEFAULT 0,
  instorage INTEGER NOT NULL DEFAULT 0,
  updated INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS maps (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  updated INTEGER NOT NULL,
  layout TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
-- Daily counters: tokens, messages, fixed replies by reason, voice sessions, searched keywords.
CREATE TABLE IF NOT EXISTS usage (
  day TEXT NOT NULL,
  key TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, key)
);
-- Product sheet the assistant reads (sound, woods, finish, size, electronics...). Source: derived | staff.
CREATE TABLE IF NOT EXISTS product_details (
  product_id TEXT PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  source TEXT NOT NULL,
  updated INTEGER NOT NULL
);
-- What web research found about a product, kept for 30 days.
CREATE TABLE IF NOT EXISTS research (
  product_id TEXT PRIMARY KEY,
  notes TEXT NOT NULL,
  updated INTEGER NOT NULL
);
-- Customers asking for a member of staff.
CREATE TABLE IF NOT EXISTS help_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created INTEGER NOT NULL,
  product_id TEXT,
  note TEXT,
  done INTEGER NOT NULL DEFAULT 0
);
`);

/* First run: load the catalog and a demo stock split. */
function seed() {
  const n = db.prepare('SELECT COUNT(*) AS n FROM products').get().n;
  if (n) return;
  const cat = JSON.parse(readFileSync(resolve('data/catalog.json'), 'utf8'));
  const insP = db.prepare('INSERT INTO products (id, sort, data) VALUES (?, ?, ?)');
  const insS = db.prepare('INSERT INTO stock (product_id, instore, instorage, updated) VALUES (?, ?, ?, ?)');
  const now = Date.now();
  db.transaction(() => {
    cat.items.forEach((it, i) => {
      const id = String(it.id);
      insP.run(id, i, JSON.stringify({ ...it, id }));
      // Demo split: the first 162 items are on display, the rest wait in the stockroom.
      if (i < 162) insS.run(id, 1, i % 4 === 0 ? 1 : 0, now);
      else insS.run(id, 0, 1 + (i % 3), now);
    });
    const SM = loadCore();
    db.prepare('INSERT INTO maps (id, name, updated, layout) VALUES (?, ?, ?, ?)')
      .run('current-store', 'Current store', now, JSON.stringify(SM.defaultLayout()));
    db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('liveMap', 'current-store');
  })();
  console.log(`Seeded ${cat.items.length} products with demo stock.`);
}
seed();

export const q = {
  products: db.prepare('SELECT p.data, s.instore, s.instorage FROM products p LEFT JOIN stock s ON s.product_id = p.id ORDER BY p.sort'),
  product: db.prepare('SELECT p.data, s.instore, s.instorage FROM products p LEFT JOIN stock s ON s.product_id = p.id WHERE p.id = ?'),
  setStock: db.prepare(`INSERT INTO stock (product_id, instore, instorage, updated) VALUES (@id, @instore, @instorage, @now)
    ON CONFLICT(product_id) DO UPDATE SET instore = @instore, instorage = @instorage, updated = @now`),
  maps: db.prepare('SELECT id, name, updated, layout FROM maps ORDER BY updated DESC'),
  map: db.prepare('SELECT id, name, updated, layout FROM maps WHERE id = ?'),
  saveMap: db.prepare(`INSERT INTO maps (id, name, updated, layout) VALUES (@id, @name, @updated, @layout)
    ON CONFLICT(id) DO UPDATE SET name = @name, updated = @updated, layout = @layout`),
  delMap: db.prepare('DELETE FROM maps WHERE id = ?'),
  getSetting: db.prepare('SELECT value FROM settings WHERE key = ?'),
  setSetting: db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)'),
  bump: db.prepare('INSERT INTO usage (day, key, n) VALUES (?, ?, ?) ON CONFLICT(day, key) DO UPDATE SET n = n + excluded.n'),
  usage: db.prepare('SELECT n FROM usage WHERE day = ? AND key = ?'),
  usageDays: db.prepare("SELECT day, key, n FROM usage WHERE day >= ? AND key NOT LIKE '%:c:%' ORDER BY day"),
  pruneUsage: db.prepare('DELETE FROM usage WHERE day < ?'),
  research: db.prepare('SELECT notes, updated FROM research WHERE product_id = ?'),
  details: db.prepare('SELECT data, source, updated FROM product_details WHERE product_id = ?'),
  saveDetails: db.prepare('INSERT OR REPLACE INTO product_details (product_id, data, source, updated) VALUES (?, ?, ?, ?)'),
  detailIds: db.prepare('SELECT product_id, source FROM product_details'),
  saveResearch: db.prepare('INSERT OR REPLACE INTO research (product_id, notes, updated) VALUES (?, ?, ?)'),
  addHelp: db.prepare('INSERT INTO help_requests (created, product_id, note) VALUES (?, ?, ?)'),
  openHelp: db.prepare('SELECT id, created, product_id, note FROM help_requests WHERE done = 0 ORDER BY created DESC LIMIT 50'),
  doneHelp: db.prepare('UPDATE help_requests SET done = 1 WHERE id = ?'),
};
// Keep 60 days of counters.
q.pruneUsage.run(new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10));
