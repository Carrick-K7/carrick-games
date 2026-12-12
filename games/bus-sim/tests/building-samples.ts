import assert from 'node:assert/strict';

export interface Landmark { name: string; nameZh: string | null; mileage: number }
interface Box { left: number; right: number; top: number; bottom: number }
export interface BuildingSample {
  stable: boolean;
  candidates: string[];
  labels: { text: string; font: number; rect: Box }[];
  hud: Box[];
}

export const overlaps = (a: Box, b: Box) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

export function checkBuildingSample(where: string, sample: BuildingSample) {
  const { candidates, labels, hud } = sample;
  const detail = `${where}: ${JSON.stringify(sample)}`;
  assert(sample.stable, `unstable building label window at ${detail}`);
  assert(labels.length <= 4, `building label cap at ${detail}`);
  for (const { text, font, rect } of labels) {
    assert(Array.from(text).length >= 2 && !/^[…\.·]+$/.test(text), `unreadable building label at ${detail}`);
    const truncated = text.endsWith('…');
    assert(candidates.some(name => name === text || (truncated && name.startsWith(text.slice(0, -1)))),
      `label "${text}" must be a chunk OSM building name at ${detail}`);
    assert(font >= 12, `building label font < 12px at ${detail}`);
    assert(rect.right > rect.left && rect.bottom > rect.top, `empty building label rect at ${detail}`);
    assert(!hud.some(block => overlaps(rect, block)), `building labels must not cover HUD or controls at ${detail}`);
  }
  return labels.map(label => label.text);
}

// Keep all three independent searches and their original stopping rules. A hit on
// the route grid is not evidence of a hit near an OSM landmark (or vice versa).
export async function sampleBuildings(line: string, landmarks: Landmark[], first: number, last: number,
  read: (distance: number, gap?: number) => Promise<BuildingSample>) {
  const named = landmarks.filter(item => (item.nameZh ?? item.name ?? '').trim());
  const runtime = landmarks.filter(item => (item.nameZh || item.name || '').trim());
  assert(named.length >= 3, `${line} needs at least 3 named OSM landmarks`);
  assert(runtime.length >= 3, `${line} needs at least 3 named landmarks in runtime`);

  // One frame per distinct playable mileage, scoped to this line. Empty, stable
  // views are legitimate around bends; they never count towards a required hit.
  const samples = new Map<number, string[]>();
  const probe = async (distance: number, gap?: number) => {
    const key = Math.max(first, Math.min(last, distance));
    if (!samples.has(key)) {
      const frame = await read(distance, gap);
      samples.set(key, checkBuildingSample(`${line} @${distance} m`, frame));
    }
    return samples.get(key)!;
  };

  // Capture these first so an overlapping A8 position can reuse the same frame.
  if (line === 'm198-inbound') {
    const views = new Set<number>();
    const gaps = new Set<number>();
    for (const item of landmarks.filter(item => item.mileage > 300)) {
      for (const gap of [240, 160, 80]) {
        const distance = item.mileage - gap;
        const key = Math.max(first, Math.min(last, distance));
        if (!gaps.has(gap) && !views.has(key) && (await probe(distance, gap)).length) {
          views.add(key);
          gaps.add(gap);
        }
        if (views.size >= 2) break;
      }
      if (views.size >= 2) break;
    }
    assert(views.size >= 2 && gaps.size >= 2, `${line} near/far views should each show a landmark label`);
  }

  const near: string[] = [];
  for (const landmark of named.slice(0, 4)) {
    for (const gap of [140, 60, 240, 20]) {
      const labels = await probe(Math.max(0, landmark.mileage - gap));
      if (labels.length) { near.push(...labels); break; }
    }
  }
  assert(near.length, `${line} should show a building label near a named OSM building`);

  let sized: string[] = [];
  for (const landmark of runtime.slice(0, 6)) {
    for (const gap of [120, 60, 200, 300]) {
      sized = await probe(Math.max(5, landmark.mileage - gap));
      if (sized.length) break;
    }
    if (sized.length) break;
  }
  assert(sized.length, `${line} no visible building label on the 12px landmark sample`);

  let route: string[] = [];
  for (let step = 0; step < 12 && !route.length; step++) {
    route = await probe(first + 200 + (last - first - 400) * step / 12);
  }
  assert(route.length, `${line} must show at least one building plate on the route grid`);
  return { near, sized, route, positions: samples.size };
}
