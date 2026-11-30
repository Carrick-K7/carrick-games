import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { LINES } from './lines.mjs';

const APP = resolve(import.meta.dirname, '..');
const read = path => JSON.parse(readFileSync(resolve(APP, path), 'utf8'));

/**
 * Runtime line registry. `packs/lines.json` is the only discovery document the game
 * fetches; each line then points at its own manifest (chunk set + route + driving).
 */
export function buildLineRegistry() {
  const lines = Object.values(LINES).map(line => {
    const route = read(`public/${line.routeUrl}`);
    return {
      id: line.id,
      lineId: line.lineId,
      name: line.name,
      title: line.title,
      subtitle: line.subtitle,
      direction: line.directionZh,
      directionKey: line.direction,
      stops: route.stops.length,
      sourceDistanceMeters: route.sourceDistanceMeters,
      manifestUrl: line.manifestUrl,
    };
  });
  const registry = {
    schemaVersion: 1,
    project: 'Carrick Bus Sim',
    defaultLine: 'm288',
    lines,
  };
  const text = `${JSON.stringify(registry, null, 2)}\n`;
  writeFileSync(resolve(APP, 'public/packs/lines.json'), text);
  console.log(JSON.stringify({ registry: 'public/packs/lines.json', bytes: Buffer.byteLength(text), lines: lines.map(line => line.id) }, null, 2));
  return registry;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) buildLineRegistry();
