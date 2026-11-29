import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseAmapLine } from './geo.mjs';

const output = resolve(import.meta.dirname, '../data/snapshots/amap/m288-outbound.raw.json');
if (existsSync(output) && !process.argv.includes('--refresh')) {
  console.log('Frozen M288 response already exists; use --refresh only when intentionally replacing the snapshot');
  process.exit(0);
}
const key = readFileSync('/root/.amap.key', 'utf8').trim();
if (!key) throw new Error('Missing Amap key');
const url = new URL('https://restapi.amap.com/v3/bus/linename');
for (const [key, value] of Object.entries({ key, keywords: 'M288', city: '440300', offset: '5', extensions: 'all' })) url.searchParams.set(key, value);
const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
if (!response.ok) throw new Error(`Amap HTTP ${response.status}`);
const text = await response.text(), data = JSON.parse(text);
if (data.status !== '1') throw new Error(`Amap request failed: ${data.info || 'unknown'}`);
const line = parseAmapLine(data); // Validates the selected direction before replacing the snapshot.
writeFileSync(output, text + '\n');
console.log(`Frozen ${line.stops.length} stops, ${line.polyline.length} polyline points, ${line.distanceMeters}m`);
