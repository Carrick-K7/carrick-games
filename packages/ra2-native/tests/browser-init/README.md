# Native initialization lifecycle — synthetic browser verification

This repairs an observed lifecycle defect, not a new gameplay feature. The original constructor ignored WASM rejection, did not return `continue_init`, and left VmCore destruction waiting forever for ready. The generated binding now owns a rejecting/cancellable complete initialization promise and irreversible destruction. See [modification details](<../../third-party/v86-js/MODIFICATIONS.md>).

## Run

Use the existing source-built CPU; no binary download, package installation, production/DSH server or port 8080 is involved:

```bash
RA2_CPU_WASM=/root/projects/red-homestead-native-reference/v86-build/cpu-847e34d-2AoU5c/cpu.wasm \
  node packages/ra2-native/browser-build/verify-init.mjs
npx vitest run packages/ra2-native/tests/nativeInit.test.ts \
  packages/ra2-native/tests/upstreamInventory.test.ts packages/ra2-native/tests/nativePause.test.ts
node packages/ra2-native/browser-build/generate.mjs --check
```

The [runner](<../../browser-build/verify-init.mjs>) uses existing Vite/Playwright with `127.0.0.1`, port `0`, `hmr:false`, no watcher, no public directory, an explicit filesystem allowlist and external-request blocking. It closes browser/Vite/HTTP in `finally`. Each run writes a separate ignored artifact directory; it never edits an old fixture or evidence file. The deliberately denied external-path request produces an expected Vite warning.

## Recorded result (2026-10-31)

[Evidence](<evidence.json>) records **38/38 real Chromium 147.0.7727.15 cases**:

- **17 lifecycle cases:** WASM reject and synchronous throw; async `continue_init` rejection; real constrained-memory grow failure injected at allocation; invalid state; failed HTTP/invalid WASM/missing BIOS; held and never-settling factories; cancellation during actual resource and timer continuations; VmCore reject/memory/held/never paths; and a genuine ready CPU's overlapping stop/destroy acknowledgements. Synchronous destructor/stop-listener reentry is also checked for one shared teardown promise.
- **6 unchanged CPU checks**, imported from the [existing browser CPU fixture](<../browser-validation/browser-cpu.mjs>).
- **2 unchanged synthetic PE/Win32 paths**, imported from the [existing PE fixture](<../browser-validation/entry.ts>), including its strict firmware-only `fetchBytes` assertion.
- **13 unchanged same-instance pause/audio cases**, imported from the [existing pause fixture](<../browser-pause/entry.ts>). No assertions or timing bounds were relaxed.

There were zero page errors, external requests or stock/fallback WASM requests. Intentionally injected HTTP 503/404 responses are expected browser console messages, not a claim of zero console output. Browser, Vite and HTTP cleanup all succeeded; all test-run listener URLs were independently confirmed unreachable afterward. All 87 transformed source input hashes were rechecked after the run.

Six new initialization unit cases plus four unchanged inventory and four clock/pause unit cases passed (**14/14**). Final owned-source/test-closure strict ES2020 typechecking passed with **3 explicit roots / 98 local closure files, zero diagnostics**; workspace boundaries and generator reproducibility passed. An earlier whole-native check passed at 107 roots. A later whole-native check included concurrently added parent-owned artifact-loading files (110 roots) and reported one `BufferSource` type mismatch in that separate loader; it was handed to the parent rather than changing an unowned file. Whole-integration closure belongs to the parent. An initial unit-test-only Proxy trap incorrectly counted Promise resolution's `then` lookup as CPU access; the fixture now permits only that required lookup and still rejects any late CPU export access. No runtime assertion was weakened.

## Identity and limits

- Driver SHA-256: `3157652f1b8db31bd21273c75757b740893b493ee274345a89b69273ab84aede`.
- CPU SHA-256: `b085b32341a4a0d8df80c60ce678f0d31cf8e224644e486339473dc219fa1fa3`.
- Firmware SHA-256: `2a20018d4657c06c46cf5e2d28fc574678c03a8ca5262606c42a67a2f7ab7387` (65,536 bytes).

All programs are authored **synthetic** fixtures. No original RA2 installation/source program is present. This does not establish original boot/menu/movie/battle/protection, save compatibility, complete Win32/hardware-clock behavior, native Windows Edge or physical-phone performance. Cancellation prevents the binding from consuming a late custom factory result; it cannot stop arbitrary external code inside that factory. Host file flush/audio destruction retain their independent contracts.

The historical [CPU/PE runner](<../../browser-build/verify-browser.mjs>) and [pause runner](<../../browser-build/verify-pause.mjs>) still pin the previous binding digest; their owner must review/update those expected identities before rerunning them directly. This new runner pins the repaired digest and runs their **unchanged fixture implementations** instead. Old evidence remains historical, not overwritten to pretend it tested the new driver.
