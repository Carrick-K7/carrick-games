# Synthetic native DLL loader verification

These are authored PE32/i386 fixtures, **not original Red Alert 2 gameplay**. The tests execute real x86 DLL code with the pinned, source-built v86 CPU in Chromium; no CPU or loader is mocked.

```sh
RA2_CPU_WASM=/absolute/path/to/source-built/cpu.wasm node packages/ra2-native/browser-build/verify-dll.mjs
```

The runner verifies the CPU, browser driver and firmware digests, uses only a temporary `127.0.0.1` port, disables HMR/external network, records tested source hashes, and closes browser/server in `finally`. Reports are kept in ignored `artifacts/run-*/report.json`.

## Covered behavior

- Main static imports identify native modules independently of host ABI keys; unrelated DLLs are not read.
- A imports B; B's original initializer executes first. A/B sharing the same preferred address relocates B without overwriting A.
- Shared dependencies execute once. Explicit `linkBeforeEntry` remains compatible.
- TLS template, zero-fill, index, 16-byte alignment and FS:[0x2c] current-thread vector are read by actual guest instructions. The original TLS callback writes the template before DllMain reads it.
- Static TLS and dynamic TlsAlloc/TlsSetValue/TlsGetValue slots remain separate.
- Missing DLLs, absent ordinal exports, zero export holes, dependency cycles, missing required relocations and malformed TLS fail explicitly. DllMain FALSE executes a real CPU fault before dependents/main run.
- A zero AddressOfEntryPoint is not called, but its TLS callback still runs.
- Main-EXE TLS remains explicitly unsupported. The thread negative case now invalidates the firmware's TLS ABI marker and proves rejection before thread creation or callbacks; it does not execute an uninitialized routine.

## Current boundary

This suite focuses on initial DLL initialization. [The separate thread lifecycle suite](<../browser-thread-tls/fixture.ts>) exercises independent thread TLS, real guest attach/detach, reuse and pre-thread dynamic non-TLS DLL notifications. Forwarded native exports, delay imports, managed DLLs, loader cycles and new dynamic DLLs with native dependencies/TLS still fail explicitly. Native module loading after the first created thread remains unsupported. System shims are an explicit module list, not an inference from ABI declarations; an ABI declaration alone does not establish implementation of a Win32 function.

The 32 MiB synthetic configuration does not establish original RA2's 640 MiB startup, menu, frames, audio, authorization or campaign completeness. No original installer, EXE, DLL or resource is copied into these fixtures.
