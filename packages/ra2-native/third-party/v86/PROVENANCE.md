# v86 CPU source, modifications and notices

## Exact inputs

- CPU upstream: [copy/v86](<https://github.com/copy/v86/tree/847e34d5499b17b90d2783d5342ddd243c753497>), commit `847e34d5499b17b90d2783d5342ddd243c753497`, tree `454ccc72fc85fe4766c7e1b28cb127a35023ecb8`; matching driver package version `0.5.441+g847e34d`.
- Patch upstream: [RA2 VM](<https://github.com/ra2-games/ra2/tree/fc4dd415628216e21e09e80d233ba228692b12dc>), commit `fc4dd415628216e21e09e80d233ba228692b12dc`, original path `scripts/vm/patches/v86-single-step.patch`.
- The retained [patch](<./v86-single-step.patch>) is byte-for-byte upstream, SHA-256 `98df7202c0fc17e746289b0058d0482bad00866a0924aa8e0def0312fbe43f08`; no additional CPU implementation edits were made. [source-lock.json](<./source-lock.json>) fixes commit, tree, original source-file hashes, patch and build target.
- The patch retains EFLAGS.TF, executes one real instruction through v86's decoder/interpreter, invokes the actual #DB interrupt, preserves faults/software-interrupt priority, exits interpreted/compiled POPF blocks when TF becomes set, and exports `ra2vm_cpu_single_step()` returning 1. That export alone is not treated as behavioral proof.
- Locally authored [build tools](<../../tools/README.md>) install pinned user-space tools, perform a fresh guarded source build and verify real CPU behavior. They are GPL-3.0-or-later. They do not repackage React, telemetry, relays, AI functionality or any game files.

## Licenses retained

- [v86 BSD-2-Clause](<./LICENSE.BSD-2-Clause>) is copied verbatim from the pinned CPU source. Retain it in source and binary distributions.
- [GPL version 3](<./GPL-3.0.txt>) is copied verbatim from the pinned RA2 VM repository; RA2 VM original code and the adopted patch are GPL-3.0-or-later. Do not label the patched combined CPU as merely BSD.
- [SoftFloat notices](<./SoftFloat.LICENSE.txt>) preserve the BSD-3-Clause notices in the pinned amalgamated SoftFloat source, including the Regents' non-endorsement clause. The full original comments and source remain in both pinned checkouts.
- [Zstandard BSD-3-Clause](<./Zstandard.LICENSE.txt>) is the BSD choice of Zstandard's dual license. The bundled decompressor identifies version 1.4.5. The notice was retrieved from the [official v1.4.5 commit](<https://raw.githubusercontent.com/facebook/zstd/b706286adbba780006a47ef92df0ad7a785666b6/LICENSE>), SHA-256 `2c1a7fa704df8f3a606f6fc010b8b5aaebf403f3aeec339a12048f1ba7331a0b`.
- [Upstream MIT notice](<./LICENSE.MIT>) is retained verbatim for QEMU-derived floppy code. It belongs to the wider v86 source/driver, not a claim that floppy JavaScript is part of the CPU WASM.
- Original EA game assets/executables are not included, downloaded or licensed by any of these notices.

## Actual local evidence, 2026-10-31

[build-evidence.json](<./build-evidence.json>) records the input/output hashes and external artifact/report paths. Rust was `rustc 1.90.0 (1159e78c4 2025-09-14)`, Cargo 1.90.0, Ubuntu clang 18.1.3 (1ubuntu1), Rust-shipped LLD 20.1.8. No host packages/services/configuration or shell profiles were modified.

Two fresh, independently fetched/checksummed/patched checkouts ran `make build/v86.wasm STRIP_DEBUG=true`. Their 1,887,751-byte outputs are byte-identical:

```text
SHA-256 b085b32341a4a0d8df80c60ce678f0d31cf8e224644e486339473dc219fa1fa3
```

All six synthetic protected-mode CPU behavior checks passed, including a genuinely compiled hot POPF block. The unknown-cache refusal check returned nonzero without changing the foreign sentinel. The scripts also passed Node syntax checks. CPU build/behavior success is **not original Red Alert 2 running**. No legal game installation was available. Exhaustive debug-register/REP/interrupt-shadow/paging behavior, firmware/Win32 integration, browsers, native frames/input/audio and gameplay remain outside these tests.

## Corresponding source is retained, not yet publication-ready

The complete pinned upstream Git source plus applied patch is retained externally at each artifact's `source` directory, including Rust/C sources, generators, Cargo/Make inputs, original notices and generated build inputs. The build manifests record the exact paths and hashes. The separate read-only RA2 VM reference checkout remains unchanged at its approved commit.

**Before distributing this CPU or a combined GPL runtime:** prepare a complete, versioned corresponding-source archive with the applied modifications, all required generated/source/build inputs, these tools/locks and notices; make it available with the binary under the applicable GPL terms. Include the owning runtime's full corresponding source as applicable. Record the source archive's SHA-256 in the release inventory. An external local checkout, this provenance summary or an upstream URL is not a complete published-source delivery. No source archive, binary publication, commit, push or deployment was performed by this CPU subtask.
