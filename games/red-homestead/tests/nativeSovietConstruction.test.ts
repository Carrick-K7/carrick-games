import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { type NativeModManifest } from '@carrick/ra2-native';
import { NATIVE_SOVIET as s, NATIVE_EXPERIMENT as m0, NATIVE_CONSTRUCTION as gi, requireApprovedNativeConfiguration, requireApprovedNativeManifest } from '../src/nativeResources.js';
import { encodeNativeHomeConfiguration, decodeNativeHomeConfiguration } from '../src/nativeHomeConfiguration.js';
import { deriveSovietConstruction } from '../src/nativeSovietConstruction.js';
import { config, manifest, sovietManifest, installation, sha } from './nativeConstructionMetadata.fixture.js';

// Invented CRLF sections only: exercise the transformation, not acceptance of this file as an original map.
const synthetic = ['[Basic]', 'Player=Americans', '[Units]', '5=Americans,AMCV,unchanged', '9=Neutral,TRUCK,original',
  '[Houses]', '0=Americans', '1=Neutral', '[Americans]', 'Country=Americans', '[Triggers]', ...['A', 'B', 'C', 'D'].map(k => `${k}=Americans,<none>,${k},leave-action`),
  '[Other]', 'Player=Americans', 'Fake=Americans,<none>,do-not-rewrite', '', ''].join('\r\n');
const encode = (s: string) => new TextEncoder().encode(s);
describe('Soviet construction: pinned campaign slot, no VM or original data', () => {
  it('changes only the named actor, house and four ambient owners; preserves other bytes, IDs and actions', () => {
    const input = encode(synthetic), original = input.slice(); const out = new TextDecoder().decode(deriveSovietConstruction(input));
    expect(input).toEqual(original); expect(out).toContain('[Basic]\r\nPlayer=Russians'); expect(out).toContain('5=Russians,SMCV,unchanged');
    expect(out).toContain('9=Neutral,TRUCK,original'); expect(out).toContain('[Houses]\r\n0=Russians\r\n1=Neutral');
    expect(out).toContain('[Russians]\r\nCountry=Russians'); for (const k of ['A','B','C','D']) expect(out).toContain(`${k}=Russians,<none>,${k},leave-action`);
    expect(out).toContain('[Other]\r\nPlayer=Americans\r\nFake=Americans,<none>,do-not-rewrite');
    const suffix = '[E2]\r\nPrimary=none\r\nElitePrimary=none\r\n\r\n[HTNK]\r\nPrimary=none\r\nElitePrimary=none\r\n\r\n';
    expect(out.endsWith(suffix)).toBe(true); expect(encode(suffix).length).toBe(84); expect(out).not.toContain('Damage=');
    for (const invalid of [synthetic.replace('D=Americans', 'D=Other'), synthetic.replace('5=Americans,AMCV', '5=Americans,SMCV'), synthetic+'[HTNK]\r\n']) {
      expect(() => deriveSovietConstruction(encode(invalid))).toThrow('map-shape');
    }
  });
  it('binds the source implementation, distinct recipes and the original API’s sorted source references', async () => {
    const base = await readFile(new URL('../../../packages/ra2-native/src/scenario/experimentalSingleHouse.ts', import.meta.url));
    const step = await readFile(new URL('../src/nativeSovietConstruction.ts', import.meta.url));
    expect(sha(`${sha(base)}\n${sha(step)}\n`)).toBe(s.implementationSha256);
    expect(config(manifest(false)).identity.mod.sha256).toBe('0baac23b6487a75fbfd87f25163a2933ff5111b76798ee49fa6960122ab6abff');
    expect(config().identity.mod.sha256).toBe('48daa07914bf16118ad5d10c84d6e797be6603776ecf44efcbe7cee1cbd4de4a');
    const m = sovietManifest(), c = config(m);
    // Recorded separately by the offline real 179-file createNativeModPlan run.
    expect(c.manifestSha256).toBe('bb8535c71e8609a90b412d15e24cbf2eefbe35e0000a0ac7bd7f6cc5a7c21656');
    expect(c.identity.mod.sha256).toBe('5150cde78dc8fda736d8c02b36612e1fc66edfaa66cf9742e2296a0958225fc3');
    expect(m.sourceDigests.map(f => [f.kind,f.id])).toEqual([['rules','battle.ini'],['map','mp02t2.map'],['rules','rules.ini']]);
    expect(requireApprovedNativeConfiguration(await decodeNativeHomeConfiguration(await encodeNativeHomeConfiguration(c)))).toBe(s.profile);
    for (const old of [gi.profile,m0.profile,'original'] as const) expect(() => requireApprovedNativeManifest(m,installation,old)).toThrow('not-approved');
    expect(() => requireApprovedNativeManifest(manifest(),installation,s.profile)).toThrow('not-approved');
    expect(() => requireApprovedNativeManifest(m)).toThrow('not-approved');
    const altered: NativeModManifest[] = [
      {...m,recipe:{...m.recipe,id:gi.id}}, {...m,recipe:{...m.recipe,implementationSha256:gi.implementationSha256}},
      {...m,recipe:{...m.recipe,options:{...m.recipe.options,campaignCD:-1}}},
      {...m,sourceDigests:m.sourceDigests.slice(1)}, {...m,sourceDigests:[{...s.battle,sha256:'0'.repeat(64)},...m.sourceDigests.slice(1)]},
      {...m,overlays:[{...m.overlays[0]!,path:'all01t.map'}]}, {...m,overlays:[...m.overlays,{...m.overlays[0]!,path:'all01t.map'}]},
      {...m,overlays:[{...m.overlays[0]!,sha256:'438d90312cad5f399440e11cd589ca5021c5316bcf20e7353280484b2e3d5ba7'}]},
    ];
    for (const changed of altered) expect(() => requireApprovedNativeManifest(changed,installation)).toThrow('not-approved');
    expect(() => requireApprovedNativeManifest(m,{...installation,sha256:'0'.repeat(64)})).toThrow('not-approved');
    expect(() => requireApprovedNativeManifest({...m,sourceDigests:[...m.sourceDigests].reverse()},installation)).toThrow('not-approved');
  });
});
