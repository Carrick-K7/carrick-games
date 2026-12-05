# Browser v86 modification record

Date: **2026-10-31**. Input remains npm `v86@0.5.441`, revision `847e34d5499b17b90d2783d5342ddd243c753497`.

The retained [original ESM](<libv86.original.mjs>), [original declarations](<v86.original.d.ts>) and [license](<LICENSE>) are unchanged. Original ESM SHA-256 is `408b0969f943dfd4d0350f6196404fc99fe676e853c36dc09a1959a0f9f751c2`. This record does not substitute the compiled npm ESM for the preferred source of the CPU or claim a different preferred-input digest.

## Reproducible transformation

- [Generator](<../../browser-build/generate.mjs>) still validates all three original input digests and selects exactly the four reviewed browser branches (crypto, file loading, scheduling, clock). No Node fallback/polyfill or new dependency is added.
- Fourteen named, unique-anchor assertions now apply the initialization lifecycle repair to that pinned browser-selected source. The generated [driver](<../../src/vendor/v86-browser.mjs>), [declarations](<../../src/vendor/v86-browser.d.mts>) and [provenance](<provenance.json>) are reproduced by `node packages/ra2-native/browser-build/generate.mjs`; append `--check` to compare without writing. Provenance records generator/output/declaration digests and every patch name.
- The ESM export remains `V86`; the nonexistent runtime `LogLevel` export is still not advertised. The added declarations describe implemented lifecycle members, not a fabricated game/public capability marker.

## Initialization repair

1. `initPromise` now covers table allocation, the WASM factory, Rust initialization, G/CPU construction, resource loading, memory/device initialization and the full asynchronous `continue_init`. Synchronous exceptions and asynchronous rejections reach the same terminal `failed` state, retain `initError`, reject the promise and emit exactly one `emulator-init-error`. A private rejection observer accommodates event-only clients without converting failure to success.
2. `emulator-ready` is emitted only after actual resource/device/state initialization completes. It is not emitted to unblock a failed or cancelled startup. No guest CPU, Win32 API, executable/launcher validation or binary is replaced.
3. Pending `destroy()` synchronously installs terminal cancellation, rejects `initPromise` with `AbortError`, aborts owned fetches, clears/rejects the owned initialization timer, and disposes already-created adapters, scheduler and decompression worker. It never waits for WASM readiness or invokes the original uninitialized `stop()/this.v86.destroy()` sequence. Repeated destruction, including synchronous stop-listener or destructor reentry, returns the same acknowledgement promise published before cleanup starts.
4. Every continuation checks cancellation, including immediately after a custom WASM factory resolves and **before** `rust_init` or `new G`. Late factory results cannot create a CPU, emit ready or autostart. In-flight resource callbacks and the initialization task boundary are also fenced. `run()` and `restart()` cannot revive a destroyed instance.
5. Scheduler disposal sets the real running state false, invalidates queued ticks and terminates its worker. A stop waiter already installed before destruction is acknowledged after real disposal; this is not a synthetic readiness event. Queued callbacks cannot tick disposed CPU state.
6. The default loader requires the explicit `wasm_path`, fetches only that path, rejects HTTP failures, fully buffers/compiles it, and instantiates only that module. There is **no stock/fallback WASM retry**. URL-based initialization resource loads use the same abort/error discipline. This replaces the old callback loader's progress path for initialization; it does not add a download UI. Already-existing lazy runtime disk/network APIs are outside this scoped repair.

## Core integration and compatibility

[VmCore](<../../src/upstream/adapter/vmCore.ts>) awaits the generated binding's complete promise, with error/abort-aware event-only compatibility for injected legacy factories. Destruction cancels its startup wait and calls the binding destructor immediately instead of awaiting readiness. Platform file/audio cleanup still runs if a destructor rejects. The existing `fetchBytes` contract remains firmware-only, so old fixtures and host factories need no extra WASM support. The binding owns strict WASM fetch/compile; hosts may still supply an existing compiled-module factory. Host presentation-pause logic is unchanged.

An arbitrary third-party factory may continue its own asynchronous work after cancellation; JavaScript cannot cancel that external promise. The owned binding observes its rejection and prevents a late result from entering Rust/G/CPU. Native file-provider flush and audio destruction retain their own contracts; this is not a general timeout policy for all host IO.

## Verification scope

See [browser lifecycle fixtures](<../../tests/browser-init/entry.ts>), [isolated runner](<../../browser-build/verify-init.mjs>), [recorded evidence](<../../tests/browser-init/evidence.json>) and [unit tests](<../../tests/nativeInit.test.ts>). The runner checks exact CPU/firmware/driver digests, blocks external requests, checks no fallback request, and closes Chromium, Vite and the ephemeral `127.0.0.1` listener in `finally`.

All execution evidence is **synthetic**. Memory-failure coverage injects a genuinely failing, constrained `WebAssembly.Memory.grow` at the allocation boundary without exhausting the host. The original six CPU checks, two authored PE/Win32 paths and thirteen same-instance pause/audio cases are imported unchanged, not rewritten or relaxed. No original RA2 source program/installation is present; original menus, movies, battle, protection/launcher behavior, native Windows Edge and physical-device performance remain unverified. CPU source/artifact, firmware, old fixtures and root lock/docs are not changed by this repair. No commit, push or deployment is performed.
