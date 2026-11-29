import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { scanOsmPbf } from '../scripts/osm-pbf.mjs';

function varint(value: number | bigint) {
  let remaining = BigInt(value); const bytes: number[] = [];
  do { const byte = Number(remaining & 127n); remaining >>= 7n; bytes.push(remaining ? byte | 128 : byte); } while (remaining);
  return Buffer.from(bytes);
}
function field(number: number, value: Buffer | number) {
  const wire = typeof value === 'number' ? 0 : 2;
  return Buffer.concat([varint(number * 8 + wire), ...(wire === 2 ? [varint((value as Buffer).length), value as Buffer] : [varint(value as number)])]);
}
function packed(values: number[]) { return Buffer.concat(values.map(value => varint(value < 0 ? -value * 2 - 1 : value * 2))); }
function unsigned(values: number[]) { return Buffer.concat(values.map(varint)); }

describe('self-contained OSM PBF reader', () => {
  it('decodes dense nodes and a tagged way with delta references', async () => {
    const strings = ['highway', 'primary', 'name', 'Test Road'];
    const table = Buffer.concat(strings.map(value => field(1, Buffer.from(value))));
    const dense = Buffer.concat([
      field(1, packed([100, 1])), field(8, packed([226260000, 0])), field(9, packed([1140660000, 0])), field(10, unsigned([0, 0])),
    ]);
    const way = Buffer.concat([field(1, 500), field(2, unsigned([0, 2])), field(3, unsigned([1, 3])), field(8, packed([100, 1]))]);
    const group = Buffer.concat([field(2, dense), field(3, way)]);
    const block = Buffer.concat([field(1, table), field(2, group)]);
    const blob = field(1, block);
    const header = Buffer.concat([field(1, Buffer.from('OSMData')), field(3, blob.length)]);
    const prefix = Buffer.alloc(4); prefix.writeUInt32BE(header.length);
    const file = resolve('test-results/osm-pbf-fixture.pbf'); mkdirSync(resolve(file, '..'), { recursive: true }); writeFileSync(file, Buffer.concat([prefix, header, blob]));
    const items: any[] = [];
    await scanOsmPbf(file, batch => items.push(...batch));
    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({ type: 'node', id: 100 });
    expect(items[0].lat).toBeCloseTo(22.626, 8); expect(items[0].lon).toBeCloseTo(114.066, 8);
    expect(items[1].id).toBe(101);
    expect(items[2]).toMatchObject({ type: 'way', id: 500, refs: [100, 101], tags: { highway: 'primary', name: 'Test Road' } });
  });
});
