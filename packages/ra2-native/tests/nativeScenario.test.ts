// SPDX-License-Identifier: GPL-3.0-or-later
// Invented fixtures only. Node crypto is a test oracle, never a runtime dependency.
import { it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { deriveSingleHouse } from '../tools/create-single-house-scenario.mjs';
import { deriveExperimentalSingleHouseScenario as derive, defaultScenarioLimits, EXPERIMENTAL_SINGLE_HOUSE_RECIPE } from '../src/scenario/index.js';
import type { ExperimentalScenarioOptions, ScenarioAbortSignal, ScenarioLimits } from '../src/scenario/index.js';
const digest = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const sha256 = async (bytes: Uint8Array) => digest(bytes);
const data: Record<string, string> = {
  Basic: 'MultiplayerOnly=1\nIgnoreGlobalAITriggers=no', Map: 'Theater=SYNTHETIC\nSize=0,0,100,100',
  Waypoints: '0=80135\n1=120050\n26=80135', IsoMapPack5: '1=SYNTHETICPACK', Preview: 'Size=0,0,1,1',
  PreviewPack: '1=INVENTED', Lighting: 'Ambient=1', Terrain: '80050=TESTTREE', OverlayPack: '1=TESTOVERLAY',
  OverlayDataPack: '1=TESTDATA', Smudge: '0=TESTSMUDGE,1,2,0',
  Units: '0=Neutral,TESTCAR,256,1,2,0,Guard,None,0,-1,0,-1,1,0',
  Structures: '0=Neutral,TESTHOUSE,256,1,2,0,None,0,0,1,0,0,None,None,None,0,0',
  AITriggerTypesEnable: 'SYNTHETIC-A=yes\nSYNTHETIC-B=yes',
  Triggers: 'SOUND=Americans,<none>,Synthetic,0,1,1,1,0', Events: 'SOUND=1,8,0,0',
  Actions: 'SOUND=1,99,7,TESTSOUND,0,0,0,0,AA', Tags: 'TAG=0,Synthetic,SOUND', Digest: '1=STALE_SYNTHETIC',
};
function fixture(changes: Record<string, string> = {}, eol = '\r\n'): Uint8Array {
  return new TextEncoder().encode(Object.entries({ ...data, ...changes }).map(([name, value]) => `[${name}]\n${value}\n\n`).join('').replaceAll('\n', eol));
}
function options(input: Uint8Array, overrides: Partial<ExperimentalScenarioOptions> = {}): ExperimentalScenarioOptions {
  return { expectedSource: { bytes: input.length, sha256: digest(input) }, digestPolicy: 'retain-stale', variant: 'mcv', sha256, ...overrides };
}
const convert = (bytes: Uint8Array, opts: Partial<ExperimentalScenarioOptions> = {}) => derive(bytes, options(bytes, opts));
const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes); // synthetic ASCII oracle only
function sections(bytes: Uint8Array): Map<string, string> {
  const value = text(bytes), headers = [...value.matchAll(/^\[([^\]]+)\]\r?$/gm)], out = new Map<string, string>();
  headers.forEach((h, i) => out.set(h[1]!.toLowerCase(), value.slice(h.index, headers[i + 1]?.index ?? value.length))); return out;
}
class Signal implements ScenarioAbortSignal {
  aborted = false; readonly listeners = new Set<() => void>(); abortOnListen = false;
  addEventListener(_type: 'abort', fn: () => void) { this.listeners.add(fn); if (this.abortOnListen) this.abort(); }
  removeEventListener(_type: 'abort', fn: () => void) { this.listeners.delete(fn); }
  abort() { this.aborted = true; for (const fn of [...this.listeners]) fn(); }
}
const unchanged = ['map', 'waypoints', 'isomappack5', 'preview', 'previewpack', 'terrain', 'overlaypack', 'overlaydatapack', 'smudge', 'lighting', 'actions', 'events', 'triggers', 'tags', 'structures', 'digest'];

it('graduates the original byte-preserving M0 recipe and standard 14-field AMCV', async () => {
  const source = fixture(), before = new Uint8Array(source), result = await convert(source), parsed = sections(result.bytes);
  expect(source).toEqual(before); expect(result.bytes).toEqual(new Uint8Array(deriveSingleHouse(Buffer.from(source)).bytes));
  for (const name of unchanged) expect(parsed.get(name)).toBe(sections(source).get(name));
  expect(parsed.get('basic')).toContain('HomeCell=0\r\n');
  expect(parsed.get('units')).toContain('1=Americans,AMCV,256,135,80,64,Guard,None,0,-1,0,-1,1,0\r\n');
  expect(parsed.get('houses')).toContain('0=Americans\r\n1=Neutral\r\n2=Special');
  expect(parsed.get('americans')).toContain('Credits=100'); expect(result.manifest.globalAIEntriesDisabled).toBe(2);
  expect(result.manifest.source.sha256).toBe(digest(source)); expect(result.manifest.output.sha256).toBe(digest(result.bytes));
  expect(result.manifest.recipe).toEqual(EXPERIMENTAL_SINGLE_HOUSE_RECIPE); expect(result.manifest.digestNotice).toMatch(/STALE.*NOT integrity/);
});
it('graduates zero-player-objects without removing cash or Neutral scenery', async () => {
  const source = fixture(), result = await convert(source, { variant: 'zero-player-objects' });
  expect(sections(result.bytes).get('units')).toBe(sections(source).get('units')); expect(text(result.bytes)).not.toContain('AMCV');
  expect(result.manifest.placement).toEqual({ waypoint: 0, x: 135, y: 80, units: 0, creditsInHundreds: 100 });
  expect(result.bytes).toEqual(new Uint8Array(deriveSingleHouse(Buffer.from(source), { zeroAssets: true }).bytes));
});
it('explicit authored Digest omission preserves Tags and is not a native-validation claim', async () => {
  const source = fixture(), result = await convert(source, { digestPolicy: 'omit-authored' });
  expect(sections(result.bytes).has('digest')).toBe(false); expect(sections(result.bytes).get('tags')).toBe(sections(source).get('tags'));
  expect(result.manifest.digestNotice).toMatch(/not yet validated/); expect(result.manifest.sectionDiff.find(d => d.section === 'Digest')?.status).toBe('removed');
});
it('graduates LF and authored preamble preservation', async () => {
  const source = new TextEncoder().encode('; Invented preamble\n\n' + text(fixture({}, '\n'))), result = await convert(source);
  expect(text(result.bytes).startsWith('; Invented preamble\n\n')).toBe(true);
  for (const name of unchanged) expect(sections(result.bytes).get(name)).toBe(sections(source).get(name));
});
it.each([
  ['duplicate-section', '[Basic]\nx=1\n[basic]\ny=2\n'], ['duplicate-key', '[Basic]\nx=1\nX=2\n'],
  ['value-before-section', 'x=1\n'], ['malformed-line', '[Basic]\nwrong\n'],
])('rejects %s', async (message, raw) => { await expect(convert(new TextEncoder().encode(raw))).rejects.toThrow(message); });
it.each([0, 1, 7, 11, 127, 128, 255])('rejects unsupported byte %s without Latin-1 reinterpretation', async byte => {
  const source = fixture(); source[10] = byte; await expect(convert(source)).rejects.toThrow('ASCII-only');
});
it('rejects empty and oversized input before invoking an async provider', async () => {
  let calls = 0; const hash = async (b: Uint8Array) => { calls++; return digest(b); };
  for (const size of [0, defaultScenarioLimits().sourceBytes + 1]) {
    const source = new Uint8Array(size); await expect(convert(source, { sha256: hash })).rejects.toThrow('source-byte-budget');
  }
  expect(calls).toBe(0);
});
it.each(['Houses', 'Countries', 'Scripts', 'Infantry', 'Victory', 'Reinforcements', 'AMCV'])('rejects unsupported %s section', async name => {
  await expect(convert(fixture({ [name]: '0=unexpected' }))).rejects.toThrow('unexpected-section');
});
it('rejects missing packs and non-neutral owners', async () => {
  await expect(convert(new TextEncoder().encode('[Basic]\nMultiplayerOnly=1\n'))).rejects.toThrow('missing-section');
  await expect(convert(fixture({ Units: data.Units!.replace('Neutral', 'Enemy') }))).rejects.toThrow('non-neutral-owner');
});
it.each([1, 2, 3, 7, 80])('rejects non-ambient action type %s', async type => {
  await expect(convert(fixture({ Actions: `SOUND=1,${type},7,TEST,0,0,0,0,AA` }))).rejects.toThrow('non-ambient-action');
});
it.each([
  ['Actions', 'SOUND=2,99,7,TEST,0,0,0,0,AA', 'action-size'], ['Events', 'SOUND=1,1,0,0', 'non-ambient-event'],
  ['Triggers', 'SOUND=Enemy,<none>,Synthetic,0,1,1,1,0', 'non-ambient-trigger'],
  ['Tags', 'TAG=0,Synthetic,UNKNOWN', 'non-ambient-tag'],
  ['Actions', 'OTHER=1,99,7,TEST,0,0,0,0,AA', 'ambient-action-link'],
  ['Actions', 'SOUND=1,99,7,TEST,1,0,0,0,AA', 'non-ambient-action'],
  ['Actions', 'SOUND=1,99,7,TEST,0,0,0,0,AZ', 'ambient-waypoint-link'],
])('rejects unsafe ambient row in %s', async (section, value, error) => { await expect(convert(fixture({ [section]: value }))).rejects.toThrow(error); });
it('rejects incomplete or dangling ambient graphs', async () => {
  const source = text(fixture()).replace(/\[Tags\][\s\S]*?\[Digest\]/, '[Digest]');
  await expect(convert(new TextEncoder().encode(source))).rejects.toThrow('incomplete-ambient-sections');
  await expect(convert(fixture({ Tags: 'A=0,One,SOUND\nB=0,Two,SOUND' }))).rejects.toThrow('ambient-count');
});
it.each([
  ['Waypoints', '0=999999', 'waypoint-bounds'], ['Waypoints', '0=-1', 'integer'],
  ['Units', '0=Neutral,TEST', 'object-field-count'], ['Units', data.Units!.replace(',Guard,', ',Attack,'), 'object-mission-or-tag'],
  ['Units', data.Units!.replace('0=', '00='), 'integer:object-key'], ['Units', data.Units!.replace(',256,', ',999,'), 'integer:object-health'],
  ['AITriggerTypesEnable', 'A=maybe', 'AI-enable-value'], ['Basic', 'MultiplayerOnly=0', 'multiplayer-source-required'],
])('rejects invalid %s values', async (section, value, error) => { await expect(convert(fixture({ [section]: value }))).rejects.toThrow(error); });
it('rejects source identity mismatches and keeps outputs independent across calls', async () => {
  const source = fixture(); await expect(convert(source, { expectedSource: { bytes: source.length, sha256: '0'.repeat(64) } })).rejects.toThrow('source-sha256-mismatch');
  await expect(convert(source, { expectedSource: { bytes: source.length - 1, sha256: digest(source) } })).rejects.toThrow('source-size-mismatch');
  const a = await convert(source), b = await convert(source); a.bytes.fill(0); expect(digest(b.bytes)).toBe(b.manifest.output.sha256); expect(source).toEqual(fixture());
});
it('accepts bytes only, never a path/URL/Blob API or implicit policy fallback', async () => {
  const source = fixture(), opt = options(source);
  for (const value of ['https://example.invalid/map', '/tmp/map', new Blob([source]), new ArrayBuffer(source.length)]) {
    await expect(derive(value as unknown as Uint8Array, opt)).rejects.toThrow('source-size-mismatch');
  }
  for (const key of ['variant', 'digestPolicy'] as const) await expect(derive(source, { ...opt, [key]: undefined } as unknown as ExperimentalScenarioOptions)).rejects.toThrow('required');
  await expect(convert(source, { digestPolicy: 'bogus' as never })).rejects.toThrow('digest-policy-required');
});
it('deep-freezes all metadata but returns caller-owned mutable bytes', async () => {
  const result = await convert(fixture()); const walk = (value: unknown) => {
    if (value && typeof value === 'object') { expect(Object.isFrozen(value)).toBe(true); for (const child of Object.values(value)) walk(child); }
  }; walk(result.manifest); expect(Object.isFrozen(result)).toBe(true);
  expect(() => { (result.manifest.output as { sha256: string }).sha256 = 'bad'; }).toThrow();
  result.bytes[0] = 0; expect(digest(result.bytes)).not.toBe(result.manifest.output.sha256);
});
it('snapshots a subarray and options before the first await', async () => {
  const original = fixture(), storage = new Uint8Array(original.length + 10); storage.set(original, 5); const input = storage.subarray(5, -5);
  let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; }); let calls = 0;
  const opt = options(input, { sha256: async bytes => { if (++calls === 1) await gate; return digest(bytes); } });
  const pending = derive(input, opt); storage.fill(0); (opt.expectedSource as { sha256: string }).sha256 = '0'.repeat(64);
  (opt as { variant: string }).variant = 'zero-player-objects'; release(); const result = await pending;
  expect(result.manifest.source.sha256).toBe(digest(original)); expect(result.manifest.variant).toBe('mcv');
});
it('hash provider receives copies and cannot mutate returned bytes through retained aliases', async () => {
  const retained: Uint8Array[] = [], source = fixture(); const result = await convert(source, { sha256: async bytes => {
    const hash = digest(bytes); retained.push(bytes); bytes.fill(0); return hash;
  } }); retained.forEach(b => b.fill(255)); expect(source).toEqual(fixture()); expect(digest(result.bytes)).toBe(result.manifest.output.sha256);
});
it('rejects shared-memory input instead of claiming an atomic snapshot', async () => {
  const source = fixture(), shared = new Uint8Array(new SharedArrayBuffer(source.length)); shared.set(source);
  await expect(convert(shared)).rejects.toThrow('shared-input-unsupported');
  Object.defineProperty(shared.buffer, Symbol.toStringTag, { value: 'ArrayBuffer' });
  await expect(convert(shared)).rejects.toThrow('shared-input-unsupported');
});
it('rejects pre-aborted signals before hashing', async () => {
  const signal = new Signal(); signal.abort(); let calls = 0;
  await expect(convert(fixture(), { signal, sha256: async b => { calls++; return digest(b); } })).rejects.toMatchObject({ name: 'AbortError' });
  expect(calls).toBe(0); expect(signal.listeners.size).toBe(0);
});
it('aborts a pending hash promptly, discards late results and removes listeners', async () => {
  const signal = new Signal(); let release!: (value: string) => void, calls = 0;
  const pending = convert(fixture(), { signal, sha256: () => { calls++; return new Promise(resolve => { release = resolve; }); } });
  expect(signal.listeners.size).toBe(1); signal.abort(); await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  expect(signal.listeners.size).toBe(0); release('f'.repeat(64)); await Promise.resolve(); expect(calls).toBe(1);
});
it('handles abort between subscription and provider call', async () => {
  const signal = new Signal(); signal.abortOnListen = true; let calls = 0;
  await expect(convert(fixture(), { signal, sha256: async bytes => { calls++; return digest(bytes); } })).rejects.toMatchObject({ name: 'AbortError' });
  expect(calls).toBe(0); expect(signal.listeners.size).toBe(0);
});
it.each([1, 3, 15])('aborts at hash call %s without returning partial output', async stop => {
  const signal = new Signal(); let calls = 0;
  await expect(convert(fixture(), { signal, sha256: async b => { if (++calls === stop) signal.abort(); return digest(b); } })).rejects.toMatchObject({ name: 'AbortError' });
  expect(calls).toBe(stop); expect(signal.listeners.size).toBe(0);
});
it('checks abort after the final output digest', async () => {
  let total = 0; await convert(fixture(), { sha256: async b => { total++; return digest(b); } });
  const signal = new Signal(); let count = 0;
  await expect(convert(fixture(), { signal, sha256: async b => { if (++count === total) signal.abort(); return digest(b); } })).rejects.toMatchObject({ name: 'AbortError' });
  expect(count).toBe(total); expect(signal.listeners.size).toBe(0);
});
it.each(['bad', 'A'.repeat(64), '0'.repeat(63)])('rejects malformed hash-provider result %s', async hash => {
  const signal = new Signal(); await expect(convert(fixture(), { signal, sha256: async () => hash })).rejects.toThrow('sha256-result'); expect(signal.listeners.size).toBe(0);
});
it('cleans abort subscriptions after async rejection or synchronous hash failure', async () => {
  for (const fn of [() => Promise.reject(new Error('oracle fail')), () => { throw new Error('oracle fail'); }]) {
    const signal = new Signal(); await expect(convert(fixture(), { signal, sha256: fn })).rejects.toThrow('oracle fail'); expect(signal.listeners.size).toBe(0);
  }
});
it.each([
  ['sourceBytes', 1, 'source-byte-budget'], ['outputBytes', 1, 'output-byte-budget'], ['lineBytes', 5, 'line-byte-budget'],
  ['lines', 2, 'line-count-budget'], ['sections', 2, 'section-budget'], ['keys', 2, 'key-budget'], ['sectionKeys', 1, 'key-budget'],
] as const)('enforces the %s budget', async (key, n, error) => { await expect(convert(fixture(), { limits: { [key]: n } })).rejects.toThrow(error); });
it('rejects raised, unknown, noninteger, NaN and zero budgets', async () => {
  for (const limits of [{ sections: 129 }, { lines: 0 }, { keys: 1.5 }, { outputBytes: NaN }, { unknown: 1 }]) {
    await expect(convert(fixture(), { limits: limits as Partial<ScenarioLimits> })).rejects.toThrow('limit:');
  }
});
it('targets actual key spans even when an earlier comment contains identical text', async () => {
  const source = fixture({ Basic: ';MultiplayerOnly=1\nMultiplayerOnly=1\nIgnoreGlobalAITriggers=no' });
  const result = await convert(source), basic = sections(result.bytes).get('basic')!;
  expect(basic).toContain(';MultiplayerOnly=1\r\nMultiplayerOnly=0\r\n');
});
it('bounds AI and object row counts before making replacements', async () => {
  await expect(convert(fixture({ AITriggerTypesEnable: Array.from({ length: 257 }, (_, i) => `A${i}=yes`).join('\n') }))).rejects.toThrow('AI-count-budget');
  await expect(convert(fixture({ Units: Array.from({ length: 4097 }, (_, i) => `${i}=${data.Units!.slice(2)}`).join('\n') }))).rejects.toThrow('object-count-budget');
});
it('rejects a final non-newline map rather than silently changing a preserved section boundary', async () => {
  const input = fixture(); await expect(convert(input.subarray(0, input.length - 4))).rejects.toThrow('trailing-newline-required');
});
