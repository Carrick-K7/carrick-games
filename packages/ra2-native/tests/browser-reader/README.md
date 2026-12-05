# Graduated pure MIX reader verification

This directory verifies the real library closure in [src/mix/index.ts](../../src/mix/index.ts), **not** a prototype copy, VM, game integration or published native-mode feature. The historical [browser prototype](../../tools/browser-mix-prototype/README.md) is unchanged. Parent-owned package root exports, scene/ModPlan/storage/UI/session/files/saves code and receipt-related upstream sources are outside this change.

## Proposed parent-owned root exports

The local barrel has six runtime exports and nine type exports. The parent can explicitly forward them from its own package entry after review:

```ts
export {
  MixSession, defaultMixLimits, mixBlobSource, mixFilenameId,
  readCsfMetadata, readPktMetadata,
} from './mix/index.js';
export type {
  MixLimits, MixEntry, MixArchive, MixAbortSignal, MixBlob, MixRangeSource,
  MixCsfLabel, MixCsfMetadata, MixPktMap,
} from './mix/index.js';
```

Low-level Blowfish, RSA-format key decoding and abort/range internals are deliberately not exposed as a public cryptographic/security API. Runtime modules only import their local pure closure; they have no Node, DOM, network, dynamic-download, storage or game dependency and no module-level mutable state.

## API/ownership/lifecycle contract

```ts
const session = new MixSession({ signal }); // optional lower hard limits
try {
  const root = await session.open(mixBlobSource(selectedFiles.get('ra2.mix')!));
  const local = await root.openNested(mixFilenameId('local.mix'));
  const rules = await local.readEntry(mixFilenameId('rules.ini'));
  // Owned Uint8Array, not a view into provider storage or another returned result.
  // Parent supplies any future rules/map -> native scene implementation.
} finally {
  session.dispose();
}
```

- Files come from the caller's existing selected-file map. The reader accepts Blob-like data or a bounded stable range provider, not paths or URLs. A custom provider must return exactly the requested bytes; source buffers are copied before use.
- `MixArchive` and entry metadata are frozen/readonly. Entry methods accept a validated index ID; no caller-supplied offsets can fabricate resources. Missing IDs, malformed lengths/offsets/counts, duplicate IDs, partial overlaps, short reads and exhausted budgets reject. Exact aliases under different IDs are permitted.
- Old, flags/plain, encrypted and checksum-present MIX variants are supported. Nested archives are bounded windows into the original root File, never copied whole. No automatic blind body scan is performed.
- Defaults/hard caps: 512MiB/archive, 8MiB/returned entry, 1MiB/physical slice, 65,535 entries/archive, 256 archive attempts/300,000 indexed entries/depth 8 per session, 64MiB/4,096 I/O reservations. Caller limits can only decrease. Maximum encrypted header/index is 786,432B. Allocation is reserved before awaiting, so concurrent reads cannot bypass the cumulative limit. Failed/aborted attempts still consume budgets; stats represent reservations.
- Session-level and per-call aborts reject with `AbortError`, remove listeners and discard late results. Already-started native Blob reads cannot be physically cancelled but remain slice-bounded; no later slice is scheduled. Synchronous crypto/index work observes externally dispatched abort only after its bounded JS turn. Always `dispose()` in `finally`; old handles become unusable and the explicit source map is cleared. Already-returned owned arrays remain the caller's responsibility.
- `checksum: 'present-unverified'` asserts only trailer length/presence, **not** digest checking, signature verification, ownership or entitlement. CSF/PKT values are inert owned strings/readonly records, not HTML or resource creation.

## License and reproducibility

[Third-party NOTICE](../../third-party/mix-reader/NOTICE.md), full [COPYING](../../third-party/mix-reader/COPYING), retained source and [manifest](../../third-party/mix-reader/manifest.json) pin OpenRA revision `9636b63eaee62fcb60ef2e896e7985bdf2f1ee68`, GPL-3.0-or-later. The deterministic generator validates the full upstream Blowfish SHA before extracting exactly 1042 P/S words. Original OpenRA copyright headers are retained. Original game resources/titles/PII are not test fixtures.

From checkout root, with existing tools only:

```sh
node packages/ra2-native/third-party/mix-reader/generate-constants.mjs --check
node node_modules/typescript/bin/tsc -p packages/ra2-native/tests/browser-reader/tsconfig.pure.json
node node_modules/typescript/bin/tsc -p packages/ra2-native/tests/browser-reader/tsconfig.tests.json
node node_modules/vitest/vitest.mjs run --config packages/ra2-native/tests/browser-reader/vitest.config.ts
node packages/ra2-native/tests/browser-reader/verify-browser.mjs --out /root/projects/red-homestead-native-reference/browser-mix-prototype/graduation/NEW-RUN
```

The scoped local Vitest config writes its cache to the owned external evidence directory. The two `nativeMix*.test.ts` suites also match the repository's normal Vitest discovery pattern; this scoped task uses the isolated configuration. OpenSSL is invoked in a test-only Node child with `--openssl-legacy-provider`; neither the parent Vitest invocation nor the browser/runtime needs a legacy-provider setting or an added package. The browser verifier requires the already-present private reference installation/inventory and a new exclusive output directory. Node inventory/reference checks are developer evidence, not an end-user extraction prerequisite.

Package boundary checking uses the existing `checkBoundaries` export in the repository checker with the explicit `@carrick/ra2-native` package descriptor; the CLI's game-ID resolver is not falsely treated as a library-ID command. It is a point-in-time package check, not evidence that concurrently edited upstream/runtime source remained stable.

## Verified evidence — 2026-11-01

- **27/27 Vitest cases**: all original 22 cases retained, plus five public API, standard Blob/AbortSignal type compatibility, isolated lifetime, provenance/generation and pure-closure contracts. Includes 58 published known answers, 224 independently randomized OpenSSL comparisons across key lengths 1–56, 128 RSA comparisons, all archive modes, malformed/bounded/nested/short-read/abort/disposal/owned-byte cases and authored CSF/PKT fixtures. No skip or weakened assertion.
- Both the **pure ES2020 strict/noUncheckedIndexedAccess/lib ES2020/types[]** compiler and strict test compiler passed. Package-scoped boundaries passed. No external dependency was introduced.
- Chromium `147.0.7727.15` imported `/src/mix/index.ts` and its graduated closure directly. 179 original Files entered only via Playwright FileList. Before any Node-reference archive-plan audit, direct filename-ID lookup read the requested rules/map through **3 indexes / 768 entries / 755,487B / 11 slices**. No Node-produced offsets, keys or extracted target bytes were used to load them.
- Independent metadata audit then matched all **26 indexes / 6,529 entries**, with 79,850B/76 slices for all indexes. Including both targets plus optional PKT/CSF: **1,332,548B / 80 slices**. No whole 281MiB archive read.
- Target digests: rules.ini 541,915B → `fd1e95cea0306ea78049dc81c8cd816e18c28c496872a1ff02edd50bd082062f`; mp02t2.map 204,050B → `9ffad3f52a777452a4803b58011d5bc13f6468069092cb4889139a3b1fd85c9f`.
- 179 input identities/hashes unchanged before/after. The source snapshot covers **only eight reader modules plus this verifier/fixture**, not receipt/upstream or all runtime. That closure also remained unchanged.
- Real temporary `listen(0, '127.0.0.1')` assigned port **37135**. Vite middleware mode, strict FS limited to reader/test directories, `hmr:false`, `ws:false`, exact GET allowlist, external-network/CSP/WS/service-worker denial. Original resources, `/@fs`, parent entry/session/upstream paths and POST probes returned 403. Only own code/HTML were served. Browser and both server layers closed in `finally`; after-close `ECONNREFUSED` confirmed. All background jobs were collected.

[Private browser report](</root/projects/red-homestead-native-reference/browser-mix-prototype/graduation/browser-run-01/report.json>) SHA-256: `c7630ee4a5af0d8030637fda9a685aeae67c405b3dc2be12218bd25e3021b521`.

Eight-file reader closure digest: `636925b05418d3ac182ee09c3c830221b55332ebb58775c7de527f93953d8e7d` (SHA-256 of JSON serialization of the report's reader-only `{path,sha256}` list in its recorded order). Individual hashes are in the report.

The optional catalog produced 177 raw PKT entries, 127 indexed/localized candidates and 4,479 CSF labels/strings. These are not the parent's separately classified 71 standard maps, not validation of every map body, and not a supported gameplay catalog. No original titles/content are output. This evidence proves only local format reading; it does not prove peaceful behavior, ownership, full original compatibility, scene generation, VM operation, production support or physical-device performance. No VM/game was started and nothing was published.
