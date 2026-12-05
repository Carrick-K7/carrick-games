# Private browser MIX format prototype

**Review-only prototype, not integrated, published or advertised as supported native mode.** It demonstrates that a browser can read encrypted classic MIX indexes and specified MAP/INI data directly from locally selected original installation Files. End users do **not** need to run Node extraction first. Native scene generation/gameplay remains the parent's separate work; this prototype does not start a game or prove peaceful behavior, ownership, a pristine retail installation, complete-original compatibility or redistribution rights.

No runtime source, package/lock/manifest, root document, service or other runner was changed by this task. No original EXE/DLL/installer was run. No proprietary bytes were put into the repository/public directory or served over HTTP. Read [NOTICE.md](NOTICE.md) and [COPYING](COPYING) before reuse; GPL source/attribution obligations remain when moving this code.

## Module layout

| Module | Contract |
| --- | --- |
| [blowfish.ts](blowfish.ts), [blowfish-constants.ts](blowfish-constants.ts) | Pure 16-round ECB, no padding, no external crypto/runtime dependency; isolated and disposable schedule, owned outputs. |
| [mix-key.ts](mix-key.ts) | Public format's 80-byte RSA transform using ES2020 BigInt; exactly 56 owned key bytes. Not an entitlement key. |
| [filename-id.ts](filename-id.ts) | Proven classic/CRC32 filename IDs; rejects unsafe/non-ASCII names. No paths or disk access. |
| [reader.ts](reader.ts) | Structural Blob/File adapter and exact bounded range reads; no DOM/Node types or globals. |
| [mix.ts](mix.ts) | Session budgets, old/flags/encrypted/checksum-present layouts, immutable indexes, ID lookup, nested zero-copy windows, abort/dispose. |
| [metadata.ts](metadata.ts) | Optional pure bounded CSF labels and PKT map candidates. Strings are inert data, not HTML. No title/resource fixture copies. |
| [prototype.test.mjs](prototype.test.mjs) | Synthetic tests; Node crypto is only the independent oracle, never a browser dependency. |
| [browser-fixture.mjs](browser-fixture.mjs), [verify-browser.mjs](verify-browser.mjs) | Isolated developer verification only, not runtime entry points. Real local FileList → pure parser. |

All `.ts` files typecheck with **ES2020 + strict + noUncheckedIndexedAccess, lib ES2020, types []**, without DOM/Node ambient libraries. There are no game imports, network requests, filesystem paths, mutable module globals, local storage or fallback/synthetic resource creation in these pure modules. All external state is supplied per instance.

## Reader/API contract

```ts
import { MixSession } from './mix.js';
import { blobSource } from './reader.js';
import { filenameId } from './filename-id.js';

// The owning UI already supplied this selected-file mapping and AbortSignal.
// No path, URL, installer or server-side original file access is involved.
const session = new MixSession({ signal });
try {
  const root = await session.open(blobSource(selectedFiles.get('ra2.mix')!));
  const local = await root.openNested(filenameId('local.mix'));
  const rules = await local.readEntry(filenameId('rules.ini'));
  // `rules` is owned Uint8Array data; hand it to a separately reviewed native
  // rules parser. This prototype deliberately does not create a scene.
} finally {
  session.dispose();
}
```

- Caller-selected Blob/File objects are stable snapshots. Custom `RangeSource` providers must supply stable bytes and exactly the requested length; short/wrong-length reads fail. Provider bytes are copied; returned Uint8Arrays do not alias source or other results.
- Archive/entry metadata is readonly and frozen at runtime. Entry access is by ID from a validated index; callers cannot forge offsets through entry objects. Exact duplicate byte ranges with different IDs are allowed; duplicate IDs and partially overlapping ranges are rejected.
- Nested archives are windows into the same selected root File, **not** copied whole nested bodies. The caller specifies which indexed child to open. There is no blind whole-body scan or guessed-format fallback.
- A session/lifetime signal or per-call signal rejects aborts with `AbortError`. Pending reads reject promptly, handlers are removed, late bytes are discarded, and subsequent slices are not scheduled. Blob `arrayBuffer()` cannot cancel its already-started native read; that read is still bounded. Synchronous bounded crypto/index loops finish their current JS turn before an externally dispatched abort can be observed. A future runtime may choose a worker for UI responsiveness; this prototype makes no worker/performance claim.
- Always call `dispose()` in `finally`: it aborts pending work, invalidates existing handles, and clears the session's explicit source map. Already-returned owned arrays remain the caller's responsibility. No hidden cache or global state is retained.
- Failed/aborted attempts consume monotonic budgets. `stats.requestedBytes`/`readCalls` count reservations, not necessarily successfully completed bytes/calls after an abort. Requests reserve their full allocation before awaiting, preventing concurrent calls from bypassing the session I/O budget.
- `checksum: 'present-unverified'` means only the 20-byte trailer's required presence/length. It is **not** digest verification, signature verification, authentication or an ownership check. No trailer digest is claimed verified.

### Hard budgets (caller may lower, not raise)

| Limit | Value |
| --- | ---: |
| Archive/window length | 512 MiB |
| Returned target entry | 8 MiB |
| Single physical readRange / Blob.slice | 1 MiB |
| Entries per archive | 65,535 |
| Archive attempts per session | 256 |
| Indexed/attempted entries per session | 300,000 |
| Nested depth (root = 0) | 8 |
| Cumulative requested bytes / calls | 64 MiB / 4,096 |

The maximum encrypted header/index is 786,432 bytes (0.75 MiB). Header/index bounds and the exact body/trailer length are checked before entry data access. CSF/PKT have separate bounded text/count/line budgets in their pure module. They do not automatically allocate or resolve game resources.

## Developer reproduction (not an end-user prerequisite)

Run from the checkout root. Use the existing local TypeScript, Vite and Playwright dev tools; install nothing. Compile output and private evidence stay in the owned external directory. The browser runner requires a **new** output directory name and never overwrites evidence.

```sh
P=packages/ra2-native/tools/browser-mix-prototype
E=/root/projects/red-homestead-native-reference/browser-mix-prototype
node "$P/generate-constants.mjs" "$P/upstream/Blowfish.cs" --check
node node_modules/typescript/bin/tsc -p "$P/tsconfig.json" --outDir "$E/compiled"
RA2_BROWSER_MIX_BUILD="$E/compiled" node --openssl-legacy-provider --test "$P/prototype.test.mjs"
node "$P/verify-browser.mjs" --out "$E/browser-run-NEW"
```

OpenSSL's legacy provider is required **only for the independent Node test oracle**. The Chromium runner runs without it; the browser uses only the pure modules.

### Browser safety/evidence contract

- Readonly Node inventory hashes cover all 179 files before and after; no EXE/DLL execution. Source handles use no-follow, canonical regular-file and identity checks. Hashing original bytes does not copy/extract them to output.
- Only Playwright local `setInputFiles` supplies originals to the browser. The parser uses the supplied relative mapping of that FileList. No original File data travels through the HTTP server.
- Vite runs in supported middleware mode, with `configFile:false`, `envFile:false`, `publicDir:false`, `hmr:false`, `ws:false`, no watchers/dependency discovery, strict FS limited to this prototype. An independent **temporary** loopback-only HTTP listener explicitly calls `listen(0, '127.0.0.1')`; it is not an application/service replacement.
- HTTP allows only exact prototype-code paths and GET. Original names, external `/@fs` paths, Vite client and POST probes must return 403. Browser routing, CSP, blocked service workers and websocket interception deny external connections/uploads. No game-data fetch code exists.
- The private report contains metadata, hashes, bounded-read traces and identities only; not original resources or decoded titles. Context, Chromium and both server layers close in `finally`; after-close connection refusal is checked. Background jobs are collected.

## Verified result and boundaries

The scoped test run passed 22 tests, including **58 published Blowfish known answers**, **224 randomized independent OpenSSL cross-checks covering key lengths 1–56**, 128 randomized BigInt comparisons, filename IDs, all five archive layout cases, malformed count/offset/size/flags/overlap, nested limits, owned bytes, short reads, abort/disposal and CSF/PKT synthetic cases. A synthetic 281 MiB archive reads only 18 index bytes plus a 3-byte requested entry.

Chromium 147.0.7727.15 first performed the direct user path **before consulting any Node-reference archive plan**: selected Files → filename IDs → three archive indexes → the two requested MAP/INI bodies, totaling **755,487 bytes / 11 slices**. There was no Node extraction/offset/key prerequisite for this lookup.

It then audited **26 actual archive indexes / 6,529 entries** against the prior independent Node reference index digests, reusing the three already-open indexes. All indexes together required **79,850 bytes / 76 slices**; the two MAP/INI bodies needed only two additional slices. Including optional CSF/PKT metadata, total reads were **1,332,548 bytes / 80 slices**, not a whole 281 MiB archive. The final private report is [browser-run-final/report.json](</root/projects/red-homestead-native-reference/browser-mix-prototype/browser-run-final/report.json>), SHA-256 `1a0f82aa725b26a5a6429e2258f4ac4055d06dfb83c3e646033d3b521ec15c93`. It records an actual ephemeral listener at `127.0.0.1:44955`, 179 unchanged source identities, closed browser/server and after-close connection refusal. All nine tested prototype code hashes were rechecked against the final source.

| Target | Bytes | Browser SHA-256 |
| --- | ---: | --- |
| rules.ini | 541,915 | `fd1e95cea0306ea78049dc81c8cd816e18c28c496872a1ff02edd50bd082062f` |
| mp02t2.map | 204,050 | `9ffad3f52a777452a4803b58011d5bc13f6468069092cb4889139a3b1fd85c9f` |

The optional catalog pass observed 177 PKT entries, 127 indexed map candidates with localized labels, and 4,479 CSF labels/strings. These are **raw catalog/index counts**, not the parent's separately classified 71 classic-standard maps, not validation of every map body and not a supported gameplay map list. Missing catalog candidates are not fabricated.

A first browser attempt passed the parsing/hash tests but audit caught Vite normalizing its configured port 0 to actual port 5173. That attempt was closed and retained as diagnostic evidence; it is **not** ephemeral-listener acceptance evidence. The corrected middleware/explicit-port-zero run and its closure result are recorded in the scoped handoff. No safety assertion was relaxed to conceal this finding.
