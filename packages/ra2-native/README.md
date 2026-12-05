> EA has not endorsed and does not support this product.

# Original-program runtime integration — experimental

This is the isolated, experimental original-program runtime for the approved Red Homestead native-first rewrite. Private Chromium testing of a hash-matched historical XWIS RA2 client has reached its real menus and Isle of War battlefield, with native MCV selection/movement/deployment, same-world pause/resume and native Save followed by cold Load in a new session. This is a bounded one-map baseline, **not complete-game or peaceful-mode acceptance**. The published game does not consume this package, and no original game installation is included.

## Current code

- The [RA2-only execution closure](<src/upstream/games/ra2/composition.ts>) composes the actual PE loader, v86, firmware and Win32/DirectDraw/DirectSound compatibility code. It preserves the native launcher checks and disables network transport, AI control, optional movie/menu skips and the upstream ShortGame defeat patch. The retained CPU-calibration compatibility patch is documented, not described as an unchanged executable image.
- The [frame transport](<src/frame.ts>) copies supplied RGBA / RGB565 / DirectDraw palette pixels and returns exclusive frame leases. The [presenter](<src/presenter.ts>) blits these pixels into Carrick's existing shared 2D canvas without a replacement city renderer.
- The [file provider](<src/files.ts>) reads selected Blob/File resources sparsely and never writes through to the original installation. The [IndexedDB store](<src/saves.ts>) commits opaque native save/settings bytes transactionally, fences stale writers, retains an explicit previous snapshot and supports bounded checksummed backups. It does not generate a native game Save command or reconstruct a city.
- The [session host](<src/session.ts>) preflights runtime/installation identity before write adoption, presents original frames, routes [Win32 input](<src/input.ts>), and stops actual program execution on fatal errors rather than hiding a live simulation behind an error screen. [The local validation entry](<validation/README.md>) accepts an actual directory through the browser; incomplete resources fail without substitute scenery.
- Supported native structured storage is now [standard CFB](<src/compoundStorage.ts>) plus [MS-OLEPS](<src/propertyStorage.ts>), with bounded legacy reads and explicit unsupported gates. [Windows code-page conversion](<src/windowsEncoding.ts>) uses verified Microsoft mappings rather than byte-lifting or lossy success stubs. These mechanisms have now supported a real same-runtime RA2 Save/cold-Load baseline; they do not establish Windows save interoperability or cross-version compatibility.
- The [browser binding generator](<browser-build/generate.mjs>) selects the pinned v86 browser branches, removes Node filesystem/crypto/scheduler fallbacks, preserves its BSD notice and checks exact source/output digests. It adds no external npm dependency or root toolchain change.

## Verified technical scope — not game acceptance

On 2026-10-31 the [CPU build and behavior evidence](<third-party/v86/build-evidence.json>) recorded two fresh byte-identical builds and six real TF/#DB/JIT instruction cases. The 1,887,751-byte CPU has SHA-256 `b085b32341a4a0d8df80c60ce678f0d31cf8e224644e486339473dc219fa1fa3`. The isolated Rust/clang tools do not modify host services, system packages or shell profiles.

The [Chromium execution evidence](<tests/browser-validation/evidence.json>) records eight browser cases: the six CPU checks plus real firmware/PE/IAT/Win32/guest-callback execution on slow and fast file paths, with 39/31 hypercalls and actual `ExitProcess(0)`. Four HTTP isolation assertions passed; the local validation server was closed. The fixture is a clearly labeled, authored 3,584-byte PE, **not a Red Alert executable**. No game installation, battlefield, native audio, real saved game, original UI fidelity or long-term play is proven by these checks.

### Current integration checks

The source-frozen integration check on 2026-11-01 passed strict package boundaries/typechecking, reproducible browser-driver checks, **642 unit cases with one opt-in private-input skip**, and 13 local-server configuration/listener contracts. The resulting local validation runtime identity was `71a9cdeb26c465ad5a697f8ab6b7e9e0000ee1ef72d57ab036225c56fd3dd1da`.

The [native write-receipt runner](<tests/browser-write-receipt/run.mjs>) separately passed 40 actual CPU/Chromium cases, including held commit responses, typed failures, pause/destroy fences and clean COM commits. The [save runner](<browser-build/verify-saves.mjs>) passed 20 actual IndexedDB cases, including real quota failure and two-tab fencing. Earlier pinned runs recorded 38 [initialization/CPU/pause cases](<browser-build/verify-init.mjs>), 11 [encoding cases](<browser-build/verify-encoding.mjs>) plus mapping comparisons, and eight [independent container-format checks](<browser-build/verify-cfb.mjs>). Each historical report retains its own input hashes; these are not a claim that every earlier browser suite was rerun on the latest integrated identity. Infrastructure checks do not establish complete peaceful gameplay or original-game persistent-save acknowledgement; that original-program test is separate.

### Actual client investigation — 2026-11-01, still not accepted

A private historical XWIS RA2 multiplayer installer was matched against the original-site archive digest (206,530,229 bytes, SHA-1 `693b6f7dc9902481a84abe976aec5116af7af634`, SHA-256 `5388c54d7d7b73060083563ff1926bca0d2663a76678b807e23e9a8d491441ce`). The untouched main program is 4,497,680 bytes, SHA-256 `06f994965ebde56116d5d53b2e8ffb0c999124166ad99032566cc33d7f83ccdb`. This is a traceable XWIS variant, **not pristine/full retail or entitlement certification**; its original campaign/map movie placeholders are empty. No original data is committed or served by HTTP.

The original main initially executed 169 host-dispatched calls and exited before a frame because the host had not initialized its actual statically imported XWIS DLL. Its real launcher check was left intact. The loader now runs supplied native dependencies, relocations, initial-thread TLS callbacks and their actual DllMain, rather than manufacturing a mutex or copying a hook. Real offline WinINet/WinSock lifecycle and serialized interlocked operations were subsequently required by the original DLL and implemented with scoped checks.

The original startup now uses genuine v86 JIT invalidation, firmware-backed per-thread static TLS and actual guest DLL initialization/notifications, including supported pre-thread dynamic non-TLS libraries. Provider-proven immutable original resources are mounted once; mutable saves/settings and guest working cache remain current. Real full-menu startup was reduced from about 175 seconds to about 16 seconds in the observed Chromium runs, without skipping native initialization. Real one-map play and Save/cold Load subsequently passed. Native single-player construction scenarios are being investigated separately; no peaceful-mode release is claimed.

A validation-tool finding is retained: `hmr:false` alone did not disable Vite's auxiliary WebSocket server. Current hosts explicitly set `ws:false` and loopback binding, with [listener-attempt verification](<browser-build/verify-listeners.mjs>) and [runner configuration regressions](<tests/browser-server-config.test.mjs>). Historical browser no-external-request results are not retroactively treated as proof that no auxiliary listener existed.

## Pinned candidate and approval

- Upstream candidate: [RA2 VM](https://github.com/ra2-games/ra2/tree/fc4dd415628216e21e09e80d233ba228692b12dc), GPL-3.0-or-later. Frame contract reference: [VmFrame](https://github.com/ra2-games/ra2/blob/fc4dd415628216e21e09e80d233ba228692b12dc/src/vm86/win32.ts#L73-L95).
- v86 source: `847e34d5499b17b90d2783d5342ddd243c753497`, BSD; the candidate requires its real single-step patch, not an unmodified npm WASM or a fake capability export.
- The user approved this execution/frame/input/audio/resource integration and GPL corresponding-source obligations on 2026-10-30. React UI, PostHog, AI upscaling/agents, relay servers and host-service changes are excluded. See [the repository authority](<../../AGENTS.md>).
- Actual RA2 candidate configuration is 640 MiB guest RAM, plus launcher and host resource/frame/audio costs. The generic core's 128 MiB fallback is not the RA2 setting.

## Not yet implemented or verified here

The one-map baseline does not cover the remaining classic maps, long-term operation, complete peaceful rules, broad building/technology behavior, subjective audio fidelity, physical-device performance or Windows reading of the produced SAV. Same-instance pause and native Save/cold Load have been observed in the actual 640 MiB RA2 configuration, but neither is a promise of complete compatibility. Terminal stop is never reused as resume, and no host-authored city state replaces native saves. No vendor screenshot or upstream CI result is claimed as our own game run.

Before any distribution, the modified CPU and runtime need the complete GPL corresponding-source archive and immutable binary/source inventory. [Runtime modifications](<third-party/ra2vm/MODIFICATIONS.md>) and [CPU provenance](<third-party/v86/PROVENANCE.md>) are retained now; external build-source checkouts are not a published source deliverable.

A complete, legitimately supplied installation is required for real acceptance. It must include the native executable, MIX resources, required DLLs and any original installation/launcher data the program requires. Do not fabricate authentication data, fetch replacement executables or publish source game resources. The historical XWIS download has traceable provenance and supplied the private multiplayer baseline, but that does not certify ownership, redistribution permission or complete retail campaign resources.
