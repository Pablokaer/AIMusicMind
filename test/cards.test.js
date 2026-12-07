// The product cards under a reply must be exactly the products the reply names. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickShown } from '../server/ai.js';
import { catalog } from '../server/catalog.js';

const { avail } = catalog();
const id = t => String(avail.find(p => p.title === t).id);
const jets = avail.filter(p => /JS300|JT300/.test(p.title)).map(p => String(p.id));
const titles = ids => ids.map(i => avail.find(p => String(p.id) === i).title);

test('colour variants: only the colours the reply names', () => {
  const reply = 'Temos três a 241 €: - Jet JS300 Sunburst — coluna 2, posição 9. - Jet JS300 Blue — coluna 2, posição 19. - Jet JT300 Blue — coluna 2, posição 41.';
  assert.deepEqual(titles(pickShown(reply, jets)), ['Jet JS300 Electric Guitar - Sunburst', 'Jet JS300 Electric Guitar - Blue', 'Jet JT300 Electric Guitar - Blue']);
});
test('one model named: one card', () => {
  assert.deepEqual(pickShown('A Jet JS300 Sunburst tem um som brilhante.', jets), [id('Jet JS300 Electric Guitar - Sunburst')]);
});
test('names made only of common words match by full title', () => {
  const ids = avail.filter(p => /Stagg 3\/4 Classic|Spruce Top Natural/.test(p.title)).map(p => String(p.id));
  assert.equal(pickShown('Try the Stagg Classical Guitar With Spruce Top Natural (€140) or the Stagg 3/4 Classic Guitar Natural (€120).', ids).length, 2);
});
test('brand alone is not a mention', () => {
  assert.deepEqual(pickShown('A Jet tem ótimas guitarras.', jets), []);
});
