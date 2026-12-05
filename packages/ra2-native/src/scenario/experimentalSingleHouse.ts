// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Carrick contributors. GPL v3 or later, WITHOUT ANY WARRANTY.
// Experimental data-only recipe graduated from the private M0 tool. No game data,
// executable patches, scene execution, filesystem, DOM, network or save creation.

export interface ScenarioAbortSignal {
  readonly aborted: boolean;
  addEventListener(type: 'abort', listener: () => void, options?: { once?: boolean }): void;
  removeEventListener(type: 'abort', listener: () => void): void;
}
/** Trusted SHA-256 provider. Receives a disposable owned copy, never input/output aliases. */
export type ScenarioSha256 = (bytes: Uint8Array) => Promise<string>;
export type ExperimentalDigestPolicy = 'retain-stale' | 'omit-authored';
export type ExperimentalScenarioVariant = 'mcv' | 'zero-player-objects';
export interface ScenarioLimits {
  readonly sourceBytes: number; readonly outputBytes: number; readonly lineBytes: number;
  readonly lines: number; readonly sections: number; readonly keys: number; readonly sectionKeys: number;
}
export const EXPERIMENTAL_SINGLE_HOUSE_RECIPE = Object.freeze({
  id: 'experimental-ra2-mp02t2-single-house', version: 1,
  status: 'draft-experimental', validatedSourceName: 'mp02t2.map',
  scope: 'One tested ASCII map recipe, not a complete peaceful mode or a general map converter',
} as const);
export function defaultScenarioLimits(): Readonly<ScenarioLimits> {
  return Object.freeze({ sourceBytes: 4 * 1024 ** 2, outputBytes: 4 * 1024 ** 2 + 65536,
    lineBytes: 16384, lines: 65536, sections: 128, keys: 65536, sectionKeys: 32768 });
}
export interface ExperimentalScenarioOptions {
  readonly expectedSource: Readonly<{ bytes: number; sha256: string }>;
  /** Required. No production default silently carries the old map Digest. */
  readonly digestPolicy: ExperimentalDigestPolicy;
  readonly variant: ExperimentalScenarioVariant;
  readonly signal?: ScenarioAbortSignal;
  readonly sha256?: ScenarioSha256;
  /** Only stricter budgets are accepted. */
  readonly limits?: Partial<ScenarioLimits>;
}
export interface ScenarioByteDigest { readonly bytes: number; readonly sha256: string }
export interface ScenarioKeyDiff { readonly key: string; readonly before: string | null; readonly after: string | null }
export interface ScenarioSectionDiff {
  readonly section: string; readonly status: 'added' | 'removed' | 'changed' | 'identical';
  readonly before: ScenarioByteDigest | null; readonly after: ScenarioByteDigest | null;
  readonly changedEntries: readonly ScenarioKeyDiff[];
}
export interface ExperimentalScenarioManifest {
  readonly schemaVersion: 1;
  readonly recipe: typeof EXPERIMENTAL_SINGLE_HOUSE_RECIPE;
  readonly variant: ExperimentalScenarioVariant;
  readonly source: ScenarioByteDigest;
  readonly output: ScenarioByteDigest & { readonly name: 'ALL01T.MAP' };
  readonly digestPolicy: ExperimentalDigestPolicy;
  readonly digestNotice: string;
  readonly placement: Readonly<{ waypoint: 0; x: number; y: number; units: 0 | 1; creditsInHundreds: 100 }>;
  readonly globalAIEntriesDisabled: number;
  readonly sectionDiff: readonly ScenarioSectionDiff[];
}
export interface ExperimentalScenarioResult {
  /** Owned mutable bytes. Mutating them invalidates the immutable output digest. */
  readonly bytes: Uint8Array;
  readonly manifest: ExperimentalScenarioManifest;
}
interface Entry { key: string; value: string; start: number; end: number }
interface Section { name: string; start: number; end: number; entries: Map<string, Entry> }
const HASH = /^[0-9a-f]{64}$/;
const ALLOWED = new Set(['SpecialFlags', 'Ranking', 'Basic', 'Lighting', 'Preview', 'PreviewPack', 'Map',
  'Waypoints', 'IsoMapPack5', 'Terrain', 'Units', 'Structures', 'OverlayPack', 'OverlayDataPack', 'Smudge',
  'AITriggerTypesEnable', 'Triggers', 'Events', 'Actions', 'Tags', 'Digest'].map(s => s.toLowerCase()));
const MODIFIED = new Set(['basic', 'units', 'aitriggertypesenable', 'digest', 'houses', 'americans', 'neutral', 'special']);
function check(ok: unknown, message: string): asserts ok { if (!ok) throw new Error(`scenario-${message}`); }
function abortError(): Error { const error = new Error('Experimental scenario conversion aborted'); error.name = 'AbortError'; return error; }
function checkAbort(signal?: ScenarioAbortSignal): void { if (signal?.aborted) throw abortError(); }
async function abortable<T>(start: () => Promise<T>, signal?: ScenarioAbortSignal): Promise<T> {
  checkAbort(signal); let listener: () => void = () => {};
  try {
    return await new Promise<T>((yes, no) => {
      listener = () => no(abortError());
      signal?.addEventListener('abort', listener, { once: true });
      try { checkAbort(signal); start().then(yes, no); } catch (error) { no(error); }
    });
  } finally { signal?.removeEventListener('abort', listener); }
}
/** Structural WebCrypto dependency, so this module typechecks with ES2020 alone. */
async function platformSha256(bytes: Uint8Array): Promise<string> {
  const subtle = (globalThis as unknown as { crypto?: { subtle?: {
    digest(algorithm: string, bytes: Uint8Array): Promise<ArrayBuffer>;
  } } }).crypto?.subtle;
  check(subtle, 'sha256-unavailable');
  const digest = new Uint8Array(await subtle.digest('SHA-256', bytes));
  return Array.from(digest, b => b.toString(16).padStart(2, '0')).join('');
}
function limitsFor(overrides?: Partial<ScenarioLimits>): Readonly<ScenarioLimits> {
  const hard = defaultScenarioLimits(), limits = { ...hard, ...overrides };
  for (const key of Object.keys(limits) as (keyof ScenarioLimits)[]) {
    check(key in hard && Number.isSafeInteger(limits[key]) && limits[key] >= 1 && limits[key] <= hard[key], `limit:${key}`);
  }
  return Object.freeze(limits);
}
function ascii(bytes: Uint8Array, signal?: ScenarioAbortSignal): string {
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += 8192) {
    checkAbort(signal); const part = bytes.subarray(i, Math.min(i + 8192, bytes.length));
    for (const b of part) check(b === 9 || b === 10 || b === 13 || (b >= 32 && b < 127), 'ASCII-only');
    chunks.push(String.fromCharCode(...part));
  }
  return chunks.join('');
}
function encodeAscii(text: string, limit: number): Uint8Array {
  check(text.length <= limit, 'output-byte-budget');
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) { const n = text.charCodeAt(i); check(n < 128, 'ASCII-only'); bytes[i] = n; }
  return bytes;
}
function parse(text: string, limits: Readonly<ScenarioLimits>, signal?: ScenarioAbortSignal): Map<string, Section> {
  const sections = new Map<string, Section>(); let current: Section | undefined, offset = 0, lines = 0, keys = 0;
  while (offset < text.length) {
    checkAbort(signal); const newline = text.indexOf('\n', offset), end = newline < 0 ? text.length : newline + 1;
    check(++lines <= limits.lines, 'line-count-budget'); check(end - offset <= limits.lineBytes, 'line-byte-budget');
    const raw = text.slice(offset, end), trimmed = raw.trim(), header = /^\[([A-Za-z0-9_]+)\]$/.exec(trimmed);
    if (header) {
      const name = header[1]!.toLowerCase(); check(!sections.has(name), 'duplicate-section');
      check(sections.size < limits.sections, 'section-budget');
      if (current) current.end = offset;
      current = { name: header[1]!, start: offset, end: text.length, entries: new Map() }; sections.set(name, current);
    } else if (trimmed && !trimmed.startsWith(';')) {
      check(current, 'value-before-section'); const match = /^([^=\s]+)\s*=(.*)$/.exec(trimmed);
      check(match, 'malformed-line'); const key = match[1]!.toLowerCase(); check(!current.entries.has(key), 'duplicate-key');
      check(++keys <= limits.keys && current.entries.size < limits.sectionKeys, 'key-budget');
      current.entries.set(key, { key: match[1]!, value: match[2]!.trim(), start: offset, end });
    }
    offset = end;
  }
  check(sections.size, 'no-sections'); return sections;
}
function required(sections: Map<string, Section>, name: string): Section {
  const section = sections.get(name.toLowerCase()); check(section, `missing-section:${name}`); return section;
}
function integer(text: string, maximum: number, name: string): number {
  check(/^(0|[1-9]\d*)$/.test(text), `integer:${name}`); const n = Number(text);
  check(Number.isSafeInteger(n) && n <= maximum, `integer:${name}`); return n;
}
function validate(sections: Map<string, Section>): { x: number; y: number } {
  for (const name of ['Basic', 'Map', 'Waypoints', 'IsoMapPack5', 'Preview', 'PreviewPack', 'Lighting', 'Terrain',
    'OverlayPack', 'OverlayDataPack', 'Smudge', 'Units', 'Structures', 'AITriggerTypesEnable']) required(sections, name);
  for (const name of sections.keys()) check(ALLOWED.has(name), `unexpected-section:${name}`);
  check(required(sections, 'Basic').entries.get('multiplayeronly')?.value === '1', 'multiplayer-source-required');
  const waypoint = required(sections, 'Waypoints').entries.get('0')?.value;
  check(waypoint !== undefined, 'waypoint-zero'); const encoded = integer(waypoint, 999999, 'waypoint-zero');
  const x = encoded % 1000, y = Math.floor(encoded / 1000); check(x > 0 && x < 512 && y > 0 && y < 512, 'waypoint-bounds');
  for (const [name, width] of [['Units', 14], ['Structures', 17]] as const) {
    const section = required(sections, name); check(section.entries.size <= 4096, 'object-count-budget');
    for (const entry of section.entries.values()) {
      integer(entry.key, 0x7ffffffe, 'object-key'); const fields = entry.value.split(','); check(fields.length === width, 'object-field-count');
      check(fields[0] === 'Neutral', 'non-neutral-owner'); check(/^[A-Za-z0-9_]{1,32}$/.test(fields[1]!), 'object-type');
      integer(fields[2]!, 256, 'object-health'); integer(fields[3]!, 511, 'object-x'); integer(fields[4]!, 511, 'object-y');
      check(name === 'Units' ? fields[6] === 'Guard' && fields[7] === 'None' : fields[6] === 'None', 'object-mission-or-tag');
    }
  }
  const ai = required(sections, 'AITriggerTypesEnable'); check(ai.entries.size <= 256, 'AI-count-budget');
  for (const entry of ai.entries.values()) check(/^(yes|no)$/i.test(entry.value), 'AI-enable-value');
  const ambientNames = ['Triggers', 'Events', 'Actions', 'Tags'], present = ambientNames.filter(n => sections.has(n.toLowerCase()));
  check(present.length === 0 || present.length === ambientNames.length, 'incomplete-ambient-sections');
  if (present.length) {
    const triggers = required(sections, 'Triggers').entries, actions = required(sections, 'Actions').entries;
    const events = required(sections, 'Events').entries, tags = required(sections, 'Tags').entries;
    check(triggers.size <= 64 && actions.size === triggers.size && events.size === triggers.size && tags.size === triggers.size, 'ambient-count');
    const tagged = new Set<string>();
    for (const [id, trigger] of triggers) {
      const t = trigger.value.split(','); check(t.length === 8 && t[0] === 'Americans' && t[1] === '<none>' && !!t[2]
        && t.slice(3).join(',') === '0,1,1,1,0', 'non-ambient-trigger');
      check(events.get(id)?.value === '1,8,0,0', 'non-ambient-event'); const action = actions.get(id); check(action, 'ambient-action-link');
      const values = action.value.split(','), count = integer(values[0]!, 64, 'action-count');
      check(count > 0 && values.length === 1 + count * 8, 'action-size');
      for (let i = 1; i < values.length; i += 8) {
        check(values[i] === '99' && values[i + 1] === '7' && /^[A-Za-z0-9_]{1,80}$/.test(values[i + 2]!)
          && values.slice(i + 3, i + 7).join(',') === '0,0,0,0', 'non-ambient-action');
        const letters = values[i + 7]!; check(/^[A-Z]{1,3}$/.test(letters), 'ambient-waypoint');
        let index = 0; for (const letter of letters) index = index * 26 + letter.charCodeAt(0) - 64;
        check(required(sections, 'Waypoints').entries.has(String(index - 1)), 'ambient-waypoint-link');
      }
    }
    for (const entry of tags.values()) {
      const fields = entry.value.split(','), id = fields[2]?.toLowerCase();
      check(fields.length === 3 && fields[0] === '0' && !!fields[1] && id && triggers.has(id) && !tagged.has(id), 'non-ambient-tag'); tagged.add(id);
    }
  }
  return { x, y };
}
function replacement(text: string, section: Section, changes: Readonly<Record<string, string>>, eol: string): string {
  // Address actual line spans, not replace(string): a comment containing the same
  // key/value must not steal the edit. One linear join avoids quadratic AI edits.
  const edits: { entry: Entry; value: string }[] = [], missing: [string, string][] = [];
  for (const [key, value] of Object.entries(changes)) {
    const entry = section.entries.get(key.toLowerCase()); if (entry) edits.push({ entry, value }); else missing.push([key, value]);
  }
  const chunks: string[] = []; let offset = section.start;
  for (const { entry, value } of edits.sort((a, b) => a.entry.start - b.entry.start)) {
    chunks.push(text.slice(offset, entry.start), `${entry.key}=${value}${eol}`); offset = entry.end;
  }
  chunks.push(text.slice(offset, section.end)); let result = chunks.join('');
  for (const [key, value] of missing) result = result.trimEnd() + eol + `${key}=${value}${eol}${eol}`;
  return result;
}
/** Callers explicitly bind the expected source identity. Only the stated mp02t2
 * recipe has native evidence; successful parsing of synthetic bytes is NOT a
 * compatibility or authenticity claim for another map. No default Digest policy. */
export async function deriveExperimentalSingleHouseScenario(input: Uint8Array, options: ExperimentalScenarioOptions): Promise<ExperimentalScenarioResult> {
  check(options && typeof options === 'object', 'options-required');
  const signal = options.signal, limits = limitsFor(options.limits); checkAbort(signal);
  const expected = { bytes: options.expectedSource?.bytes, sha256: options.expectedSource?.sha256 };
  const variant = options.variant, digestPolicy = options.digestPolicy, provider = options.sha256 ?? platformSha256;
  check(variant === 'mcv' || variant === 'zero-player-objects', 'variant-required');
  check(digestPolicy === 'retain-stale' || digestPolicy === 'omit-authored', 'digest-policy-required');
  check(typeof provider === 'function', 'sha256-provider');
  check(Number.isSafeInteger(expected.bytes) && expected.bytes > 0 && expected.bytes <= limits.sourceBytes, 'source-byte-budget');
  check(typeof expected.sha256 === 'string' && HASH.test(expected.sha256), 'expected-source-sha256');
  check(input instanceof Uint8Array && input.byteLength === expected.bytes, 'source-size-mismatch');
  check(input.buffer instanceof ArrayBuffer, 'shared-input-unsupported');
  const source = new Uint8Array(input); // snapshot everything before the first await
  const hash = async (bytes: Uint8Array): Promise<string> => {
    checkAbort(signal); const owned = new Uint8Array(bytes);
    const digest = await abortable(() => provider(owned), signal); checkAbort(signal);
    check(typeof digest === 'string' && HASH.test(digest), 'sha256-result'); return digest;
  };
  const sourceHash = await hash(source); check(sourceHash === expected.sha256, 'source-sha256-mismatch');
  const text = ascii(source, signal), sections = parse(text, limits, signal), { x, y } = validate(sections);
  const eol = text.includes('\r\n') ? '\r\n' : '\n', replacements = new Map<string, string>();
  const change = (name: string, values: Readonly<Record<string, string>>) => replacements.set(name.toLowerCase(), replacement(text, required(sections, name), values, eol));
  change('Basic', { Player: 'Americans', MultiplayerOnly: '0', IgnoreGlobalAITriggers: 'yes', HomeCell: '0' });
  const ai = required(sections, 'AITriggerTypesEnable'); change('AITriggerTypesEnable', Object.fromEntries([...ai.entries.values()].map(e => [e.key, 'no'])));
  if (variant === 'mcv') {
    const units = required(sections, 'Units'); let largest = -1; for (const entry of units.entries.values()) largest = Math.max(largest, Number(entry.key));
    change('Units', { [String(largest + 1)]: `Americans,AMCV,256,${x},${y},64,Guard,None,0,-1,0,-1,1,0` });
  }
  if (digestPolicy === 'omit-authored') replacements.set('digest', '');
  const houses: readonly [string, Readonly<Record<string, string | number>>][] = [
    ['Houses', { 0: 'Americans', 1: 'Neutral', 2: 'Special' }],
    ['Americans', { Country: 'Americans', PlayerControl: 'yes', IQ: 0, TechLevel: 10, Credits: 100, NodeCount: 0 }],
    ['Neutral', { Country: 'Neutral', PlayerControl: 'no', IQ: 0, TechLevel: 0, Credits: 0, NodeCount: 0 }],
    ['Special', { Country: 'Special', PlayerControl: 'no', IQ: 0, TechLevel: 0, Credits: 0, NodeCount: 0 }],
  ];
  const base = text.slice(0, sections.values().next().value!.start) + [...sections].map(([name, s]) => replacements.get(name) ?? text.slice(s.start, s.end)).join('');
  check(base.endsWith('\n'), 'trailing-newline-required');
  const outputText = base + houses.map(([name, values]) => `[${name}]${eol}` + Object.entries(values).map(([k, v]) => `${k}=${v}${eol}`).join('') + eol).join('');
  const bytes = encodeAscii(outputText, limits.outputBytes); checkAbort(signal);
  const after = parse(outputText, limits, signal), sectionDiff: ScenarioSectionDiff[] = [];
  for (const name of new Set([...sections.keys(), ...after.keys()])) {
    checkAbort(signal); const a = sections.get(name), b = after.get(name);
    const before = a ? Object.freeze({ bytes: a.end - a.start, sha256: await hash(source.subarray(a.start, a.end)) }) : null;
    const next = b ? Object.freeze({ bytes: b.end - b.start, sha256: await hash(bytes.subarray(b.start, b.end)) }) : null;
    const changed = before?.sha256 !== next?.sha256; check(!changed || MODIFIED.has(name), `unexpected-change:${name}`);
    const changedEntries: ScenarioKeyDiff[] = [];
    if (changed) for (const key of new Set([...(a?.entries.keys() ?? []), ...(b?.entries.keys() ?? [])])) {
      const old = a?.entries.get(key), value = b?.entries.get(key);
      if (old?.value !== value?.value) changedEntries.push(Object.freeze({ key: value?.key ?? old!.key, before: old?.value ?? null, after: value?.value ?? null }));
    }
    sectionDiff.push(Object.freeze({ section: b?.name ?? a!.name, status: !a ? 'added' : !b ? 'removed' : changed ? 'changed' : 'identical', before, after: next, changedEntries: Object.freeze(changedEntries) }));
  }
  const outputHash = await hash(bytes); checkAbort(signal);
  const manifest: ExperimentalScenarioManifest = Object.freeze({ schemaVersion: 1, recipe: EXPERIMENTAL_SINGLE_HOUSE_RECIPE,
    variant, source: Object.freeze({ bytes: source.length, sha256: sourceHash }),
    output: Object.freeze({ name: 'ALL01T.MAP', bytes: bytes.length, sha256: outputHash }), digestPolicy,
    digestNotice: digestPolicy === 'retain-stale'
      ? 'Experimental observation only: original Digest retained, STALE and NOT integrity evidence for derived map'
      : 'Authored draft: old Digest omitted, engine unchanged; native execution of this policy not yet validated',
    placement: Object.freeze({ waypoint: 0, x, y, units: variant === 'mcv' ? 1 : 0, creditsInHundreds: 100 }),
    globalAIEntriesDisabled: ai.entries.size, sectionDiff: Object.freeze(sectionDiff),
  });
  return Object.freeze({ bytes, manifest });
}
