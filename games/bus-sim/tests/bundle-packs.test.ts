import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { parseBundleText } from '../src/bundle-format';
import { validateBundles, type BusManifest } from '../src/data';

/**
 * Build-artifact contract for the 0.5.0 M2 bundles. The runtime trusts `manifest.bundles`
 * for routing once validation passes, so the committed packs must satisfy exactly the
 * same contract the loader enforces — checked against the real files, not a fixture.
 */
const PACKS = resolve(import.meta.dirname, '../public/packs');
const MANIFESTS = [
  'manifest.json', 'm288-inbound-manifest.json',
  'm198-manifest.json', 'm198-inbound-manifest.json',
  'm584-manifest.json', 'm584-inbound-manifest.json',
];

const cache = new Map<string, { text: string; value: unknown }>();
function readPack(url: string) {
  const cached = cache.get(url);
  if (cached) return cached;
  const text = readFileSync(resolve(PACKS, url.replace('packs/', '')), 'utf8');
  const entry = { text, value: JSON.parse(text) as unknown };
  cache.set(url, entry);
  return entry;
}

function loadManifest(name: string) {
  return readPack(`packs/${name}`).value as BusManifest;
}

describe('committed chunk bundles', () => {
  it('covers all six line manifests', () => {
    for (const name of MANIFESTS) expect(loadManifest(name).bundles?.length, name).toBeGreaterThan(0);
  });

  for (const name of MANIFESTS) {
    it(`manifest ${name}: every chunk travels in exactly one bundle that matches its file`, () => {
      const manifest = loadManifest(name);
      validateBundles(manifest);
      const chunkUrl = new Map(manifest.chunks.map(chunk => [chunk.key, chunk.url]));
      const covered = new Set<string>();
      for (const bundle of manifest.bundles!) {
        const pack = readPack(bundle.url);
        expect(Buffer.byteLength(pack.text, 'utf8'), `${bundle.key} byte count`).toBe(bundle.bytes);
        expect(createHash('sha256').update(pack.text).digest('hex'), `${bundle.key} sha256`).toBe(bundle.sha256);
        const chunks = parseBundleText(pack.text, bundle.chunks);
        for (const chunk of chunks) {
          covered.add(chunk.key);
          expect(chunk, `${bundle.key} / ${chunk.key} payload`).toEqual(readPack(chunkUrl.get(chunk.key)!).value);
        }
      }
      expect(covered.size).toBe(manifest.chunks.length);
    });
  }

  it('keeps the per-chunk files in place as the fallback path', () => {
    for (const name of MANIFESTS) {
      const manifest = loadManifest(name);
      for (const chunk of manifest.chunks) expect(Buffer.byteLength(readPack(chunk.url).text, 'utf8'), `${name} ${chunk.key}`).toBeGreaterThan(0);
    }
  });
});

/** Synthetic manifests: the loader must refuse a bundle plan that could serve wrong data. */
function manifest(bundles: BusManifest['bundles']): BusManifest {
  return {
    schemaVersion: 1, project: 'Carrick Bus Sim', title: 'Carrick Bus Sim · test', routeUrl: 'packs/r.json', drivingUrl: 'packs/d.json',
    drivingBytes: 1, drivingSha256: 'a'.repeat(64), chunkSize: 500, attribution: 'x',
    chunks: [
      { key: '0,0', x: 0, y: 0, url: 'packs/c-0-0.json', bundle: bundles ? '0,0' : undefined },
      { key: '1,0', x: 1, y: 0, url: 'packs/c-1-0.json', bundle: bundles ? '0,0' : undefined },
    ],
    bundles,
  };
}

describe('validateBundles', () => {
  const good = [{ key: '0,0', url: 'packs/b-0-0.json', chunks: ['0,0', '1,0'], bytes: 1, sha256: 'b'.repeat(64) }];

  it('accepts a complete bundle plan', () => {
    expect(() => validateBundles(manifest(good))).not.toThrow();
  });

  it('accepts a manifest without bundles (pre-M2 packs)', () => {
    expect(() => validateBundles(manifest(undefined))).not.toThrow();
  });

  it('rejects a chunk that no bundle carries', () => {
    const broken = [{ ...good[0], chunks: ['0,0'] }];
    expect(() => validateBundles(manifest(broken))).toThrow('chunk 1,0 is not in any bundle');
  });

  it('rejects a chunk claimed by two bundles', () => {
    const broken = [good[0], { ...good[0] }];
    expect(() => validateBundles(manifest(broken))).toThrow('belongs to two bundles');
  });

  it('rejects a chunk whose bundle field names the wrong group', () => {
    const value = manifest(good);
    value.chunks[0].bundle = '9,9';
    expect(() => validateBundles(value)).toThrow('bundle field');
  });

  it('rejects a chunk placed outside its 2 km group', () => {
    const value = manifest(good);
    value.chunks[1].x = 4; // 2 km group becomes 1,0
    expect(() => validateBundles(value)).toThrow('out-of-group chunk 1,0');
  });

  it('rejects a bundle that lists an unknown chunk', () => {
    const broken = [{ ...good[0], chunks: ['0,0', '7,7'] }];
    expect(() => validateBundles(manifest(broken))).toThrow('unknown chunk 7,7');
  });

  it('rejects an oversized bundle', () => {
    const broken = [{ ...good[0], chunks: Array.from({ length: 17 }, (_, index) => `0,${index}`) }];
    expect(() => validateBundles(manifest(broken))).toThrow('too many chunks');
  });

  it('rejects an invalid bundle URL', () => {
    const broken = [{ ...good[0], url: 'https://elsewhere.example/b.json' }];
    expect(() => validateBundles(manifest(broken))).toThrow('URL');
  });

  it('rejects a missing byte/sha receipt', () => {
    expect(() => validateBundles(manifest([{ ...good[0], bytes: 0 }]))).toThrow('byte count');
    expect(() => validateBundles(manifest([{ ...good[0], sha256: 'nope' }]))).toThrow('sha256');
  });
});
