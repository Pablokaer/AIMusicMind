// Usage: node scripts/import-stock.js stock.csv   (columns: id,instore,instorage)
import { readFileSync } from 'node:fs';
import { importStockCsv } from '../server/stock.js';
const file = process.argv[2];
if (!file) { console.error('Usage: npm run import-stock -- stock.csv'); process.exit(1); }
console.log(importStockCsv(readFileSync(file, 'utf8')));
