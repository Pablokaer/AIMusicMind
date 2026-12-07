// Stock import: CSV with columns  id,instore,instorage  (header row optional).
// INSTORE = units on the shop floor, INSTORAGE = units in the stockroom.
import { db, q } from './db.js';

export function importStockCsv(text) {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  let updated = 0; const skipped = [];
  const tx = db.transaction(() => {
    for (const line of lines) {
      const [id, a, b] = line.split(/[,;\t]/).map(s => s.trim().replace(/^"|"$/g, ''));
      if (!id || /^id$/i.test(id)) continue;
      const instore = parseInt(a, 10), instorage = parseInt(b, 10);
      if (!q.product.get(id) || !Number.isFinite(instore) || !Number.isFinite(instorage)) { skipped.push(id); continue; }
      q.setStock.run({ id, instore: Math.max(0, instore), instorage: Math.max(0, instorage), now: Date.now() });
      updated++;
    }
  });
  tx();
  return { updated, skipped: skipped.slice(0, 50), skippedCount: skipped.length };
}
