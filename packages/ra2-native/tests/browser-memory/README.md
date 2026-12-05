# Synthetic finite-memory validation — not RA2 acceptance

The [runner](<../../browser-build/verify-memory.mjs>) starts only a temporary `127.0.0.1:0` server, with Vite HMR disabled, no public directory and a source/tests allow-list. It pins the existing CPU, browser driver and firmware digests, denies external browser requests, records exact source inputs and closes all resources in `finally`. No original installation is served, copied or executed by this runner.

```sh
RA2_CPU_WASM=/absolute/path/to/source-built/cpu.wasm node packages/ra2-native/browser-build/verify-memory.mjs
```

The [authored PE](<fixture.ts>) performs assertions in actual x86 instructions through real PE imports. It checks 28-byte queries, main-image section attributes, runtime-owned pages, fixed/NULL allocation, reserve/commit boundaries, old protection, rejected changes, decommit/recommit zeroing, release/reuse and heap isolation. The guest writes and executes its own tiny function after VirtualProtect; the host does not install a DLL hook. Both ordinary and fast import stubs run; GetLastError executes directly in the fast guest stub, so it must not appear as a host hypercall there.

## Deliberately finite profile

- [The metadata model](<../../src/guestVirtualMemory.ts>) tracks 4KiB pages and 64KiB reservation bases. Only unowned pages within the configured allocator arena are `MEM_FREE`; v86 physical RAM is **not** the Windows application address space.
- The real main image and actually mapped/relocated native DLLs are `MEM_IMAGE`; page protection is derived from PE headers/section flags. This loader uses private flat backing, not Windows copy-on-write image sections. Its allocation-level initial access ceiling is RWX; individual `Protect` fields are not all RWX.
- Firmware, TEB, import/data pools, callback/scheduler scratch and the existing fixed 1MiB main stack are owned spans. The persistent file-mirror pool is reserved private backing; only its actually used high-water pages are committed. It is not falsely labeled a MapViewOfFile view. Other physical-RAM holes and margins remain host-reserved.
- Heap objects retain 16-byte allocation/free-list behavior; their backing pages remain heap-owned after HeapFree. Virtual reservations block heap growth, and heap-owned pages block VirtualAlloc. OOM does not advance the heap bump or change maps.
- Supported API protection requests are READONLY, READWRITE, EXECUTE, EXECUTE_READ and EXECUTE_READWRITE. NOACCESS/GUARD/COW/cache modifiers, reset/write-watch/large-page/physical allocations and placeholder free operations fail explicitly. Internal image padding may describe NOACCESS, but this is not a promise of fault enforcement.
- This is logical metadata on a single halted CPU, **not hardware paging**. There is no guard fault, access-violation enforcement, automatic stack growth, physical decommit or address-space expansion. Recommitting an already committed page preserves bytes and protection; newly committed pages are zeroed.
- The existing two-argument process-allocation helper retains its internal defaults. The existing `VirtualAllocEx → process target → allocateProcessMemory` facade drops flags/protection before that helper. This work does not change that facade or claim complete cross-process allocation semantics. Real guest VirtualAlloc dispatch passes all four arguments and applies strict validation.

Microsoft contracts consulted: [VirtualAlloc](https://learn.microsoft.com/en-us/windows/win32/api/memoryapi/nf-memoryapi-virtualalloc), [VirtualFree](https://learn.microsoft.com/en-us/windows/win32/api/memoryapi/nf-memoryapi-virtualfree), [VirtualProtect](https://learn.microsoft.com/en-us/windows/win32/api/memoryapi/nf-memoryapi-virtualprotect), [VirtualQuery](https://learn.microsoft.com/en-us/windows/win32/api/memoryapi/nf-memoryapi-virtualquery), and the explicit [MEMORY_BASIC_INFORMATION32](https://learn.microsoft.com/en-us/windows/win32/api/winnt/ns-winnt-memory_basic_information) layout.

These checks prove only the stated synthetic APIs/CPU behavior. They do not prove original RA2 startup completion, native UI/audio, saving or peaceful gameplay.
