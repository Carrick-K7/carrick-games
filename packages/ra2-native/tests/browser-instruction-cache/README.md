# Synthetic instruction-cache evidence

This suite executes an authored 3,072-byte PE in real Chromium, through VmCore, the pinned source-built CPU, firmware, IAT import stub and actual Win32Shim. It is **not original RA2 execution or gameplay evidence**. No proprietary file is read, served, modified or executed.

Run from the repository root:

```sh
RA2_CPU_WASM=/absolute/path/to/source-built/cpu.wasm \
  node packages/ra2-native/browser-build/verify-instruction-cache.mjs
npx vitest run packages/ra2-native/tests/nativeInstructionCache.test.ts
```

## Contract and implementation boundary

[Microsoft's contract](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-flushinstructioncache) takes a process HANDLE, an optional base and a size ignored when the base is NULL. Failure returns zero and exposes GetLastError; this implementation leaves LastError unchanged on success.

- Only the actual `GetCurrentProcess()` pseudo-handle `0xffffffff` is supported. PIDs, NULL, thread and foreign-process handles fail with `ERROR_INVALID_HANDLE` (6).
- An explicit optional synchronous callback is required. Missing capability fails with `ERROR_CALL_NOT_IMPLEMENTED` (120); false/non-true/throw fails with `ERROR_GEN_FAILURE` (31).
- Non-NULL ranges must be integer u32 addresses/sizes within the actual RAM limit, without overflow. Invalid ranges fail with `ERROR_INVALID_PARAMETER` (87). NULL ignores size and performs a real whole-cache clear.
- The pinned Rust `jit_dirty_cache(start,end)` uses **[start,end)**, invalidates all intersecting pages, requires `start < end`, and returns void. `jit_clear_cache_js()` also returns void. Non-NULL zero-size requests use the stronger real full-clear operation after validating the base, not a fake successful no-op.
- VmCore discovers both pinned internal CPU functions only after `emulator-ready`, following `rust_init`; every call rechecks CPU identity, method capability, ready state and live core ownership. Retained callbacks fail after terminal exit or destruction.
- The unchanged firmware supplies flat, unpaged guest RAM. This adds no general paged-memory translation or foreign-process support.
- Invalidation reads/writes no guest program bytes, changes no VirtualMemory allocation/protection state and does not grant write rights to reserved/readonly memory. Failure may update only the existing LastError control word.

## Why the browser test proves real invalidation

Each test warms an actual JIT loop until the CPU's compile-completion hook has fired and at least 500,000 iterations have executed. A **test-only** raw write then changes exactly four bytes of the synthetic `mov eax, immediate` instruction from `0x11223344` to `0x55667788`, deliberately bypassing host `write_memory` (which already invalidates JIT).

The fixture must still execute `0x11223344` for at least 500,000 further iterations. This stale-code negative control prevents an interpreter-only or automatically-invalidated test from passing. Only then does the guest leave the loop and invoke its real IAT `FlushInstructionCache` import. The guest loops again, records the result, BOOL and LastError, and exits through `ExitProcess(0)`. CPU-method observation forwards the real native methods unchanged; call counts alone cannot pass the test.

Nine scenarios:

| Scenario | Actual invalidation | Post-call instruction | BOOL / LastError |
| --- | --- | --- | --- |
| Bounded four-byte immediate | `jit_dirty_cache(0x402001,0x402005)` | `0x55667788` | 1 / preserved `0x1234` |
| NULL base, zero size | Full clear | `0x55667788` | 1 / preserved |
| NULL base, `0xffffffff` size | Full clear (size ignored) | `0x55667788` | 1 / preserved |
| Non-NULL base, zero size | Stronger full clear | `0x55667788` | 1 / preserved |
| Missing real CPU clear capability during discovery | None | stale `0x11223344` | 0 / 120 |
| GetCurrentProcessId used as HANDLE | None | stale `0x11223344` | 0 / 6 |
| Foreign/unknown HANDLE | None | stale `0x11223344` | 0 / 6 |
| Range past RAM | None | stale `0x11223344` | 0 / 87 |
| Overflowing u32 range | None | stale `0x11223344` | 0 / 87 |

## Verified identities and local result

Final local run: **9/9** in Chromium **147.0.7727.15**, Node **v24.22.1**, 2026-11-01 Asia/Shanghai. The ignored [full report](<artifacts/run-Lvp6vu/report.json>) retains fixture hashes, iteration counts, guest call arguments/results, native invalidation observations and every served source hash. Browser, Vite and loopback server cleanup all completed; page errors and external requests were empty. The runner binds only `127.0.0.1:0`, disables HMR/watch/public assets, uses a strict FS allowlist, and verifies denied access to external CPU paths and original-validation source.

| Input | SHA-256 |
| --- | --- |
| Source-built CPU | `b085b32341a4a0d8df80c60ce678f0d31cf8e224644e486339473dc219fa1fa3` |
| Pinned generated browser driver | `3157652f1b8db31bd21273c75757b740893b493ee274345a89b69273ab84aede` |
| Unchanged firmware | `2a20018d4657c06c46cf5e2d28fc574678c03a8ca5262606c42a67a2f7ab7387` |
| VmCore scoped implementation | `40b1f8bd9a45bc029906cef430e62114bb31b47f8f6096d4e6b4eb6edd456c12` |
| Kernel32 scoped implementation | `0afafa24b6edba7edf2cee30e19429fd83c7ab8276c93d5e5cfe664b1120ef00` |
| Win32 options callback type | `d320d9f1fdd6d51b576ab90f5700b8a336da39f016c28958587120c23eeb6e6d` |

The **42** new shim unit cases pass; native source plus new tests pass strict **ES2020** typechecking. Scoped native regression: **414 passed, 1 private-input skip** across 26 suites, explicitly excluding the parent-owned manifest inventory until its three source hashes are merged. An earlier full run failed only that expected stale inventory hash. Parent owns the final manifest/full-suite closure and subsequent original-package rerun. No vendor, declarations, generator, CPU, firmware, original bytes, MF/MOD, other source, commit or deployment was changed by this subtask.
