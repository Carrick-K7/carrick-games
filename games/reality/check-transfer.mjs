import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const saved = JSON.stringify({ car: { x: 5, z: 2 } });
const values = new Map([
  ['carrick.city.journey.v1', saved],
  ['carrick.reality.last', '0'],
  ['cg-theme', 'dark'],
  ['carrick.reality.sz.1.active', 'session'],
]);
let quota = false;
const sandbox = {
  localStorage: {
    getItem: (key) => values.get(key) ?? null,
    setItem(key, value) {
      if (quota && key === 'carrick.city.journey.v1') throw Error('quota');
      values.set(key, value);
    },
    removeItem: (key) => values.delete(key),
  },
};
runInNewContext(readFileSync(new URL('./tools/transfer.js', import.meta.url), 'utf8'), sandbox);
const { backup, restore } = sandbox.realityTransfer;
const json = backup();
assert.deepEqual(JSON.parse(json).data, { 'carrick.city.journey.v1': saved, 'carrick.reality.last': '0' });
assert.throws(() => restore(json), /already/);
values.delete('carrick.city.journey.v1');
values.delete('carrick.reality.last');
for (const patch of [{ 'cg-lang': '1' }, { 'carrick.reality.sg.1': '{}' }, { 'carrick.reality.last': '2' }]) {
  assert.throws(() => restore(JSON.stringify({ format: 'Carrick-Reality-1', data: patch })));
}
quota = true;
assert.throws(() => restore(json), /quota/);
assert.equal(values.size, 2);
quota = false;
restore(json);
assert.equal(values.get('cg-theme'), 'dark');
assert.equal(backup(), json);
console.log('PASS Reality portable saves, unrelated keys, invalid data, overwrite refusal and quota recovery');
