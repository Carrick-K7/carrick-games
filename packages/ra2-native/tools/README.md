# Pinned v86 CPU build tools

These tools build the real v86 CPU with the upstream RA2 VM TF/#DB patch. They do not download a game, modify an installation, copy assets into game public directories, or claim Red Alert 2 is running.

## User-space toolchain

The tested host is Ubuntu 24.04.5 amd64. Existing host tools are Node 24.22.1, GNU Make 4.3, Python 3.12.3, Git 2.43.0, curl, tar/xz and dpkg-deb. Shared host libraries remain untouched.

[bootstrap-cpu-toolchain.mjs](<./bootstrap-cpu-toolchain.mjs>) installs only under the dedicated toolchain cache. [cpu-toolchain.lock.json](<./cpu-toolchain.lock.json>) fixes official Rust 1.90.0 component archives and Ubuntu clang 18.1.3 package URLs/SHA-256 hashes. Rust digests were obtained from the official HTTPS release checksum files; Ubuntu package versions, paths, dependencies and hashes were read from actual Noble amd64 package metadata before download.

```sh
node packages/ra2-native/tools/bootstrap-cpu-toolchain.mjs
```

Default prefix: `/root/projects/red-homestead-native-reference/toolchain`. Override with `RA2_CPU_TOOLCHAIN` only for a new dedicated user-space prefix. An existing directory without the exact ownership marker is rejected; incomplete or different installations are not overwritten. Failed staging directories are retained for investigation, not silently removed. The script verifies all archive hashes before running official installers or extracting debs. Rust installers receive `--disable-ldconfig`; dpkg-deb only extracts. No apt install, host configuration, shell/profile modification, Java or NASM is needed. A user-space `lld` link points to the genuine Rust-shipped rust-lld 20.1.8, which the upstream linker wrapper uses without rustup.

The build process alone receives PATH, LD_LIBRARY_PATH, CARGO_HOME, RUSTUP_HOME and other reproducibility environment variables. It does not use caller Rust flags or Cargo home. Cargo networking is disabled; this pinned v86 CPU has no external Cargo dependencies.

## Build and verify

```sh
node packages/ra2-native/tools/build-cpu.mjs
# Use the exact paths printed by the preceding build:
node packages/ra2-native/tools/verify-cpu.mjs \
  /absolute/cache/cpu-847e34d-XXXXXX/build.json \
  /absolute/pinned-npm-v86/build/libv86.mjs
```

[build-cpu.mjs](<./build-cpu.mjs>) uses [source-lock.json](<../third-party/v86/source-lock.json>). It verifies the source commit/tree, Git object integrity, original source hashes and exact patch hash. Every invocation creates a fresh exclusively owned checkout, performs `git apply --check` then applies the patch, checks the reverse patch, and verifies that only the expected source files changed. It runs the actual upstream target:

```sh
make build/v86.wasm STRIP_DEBUG=true
```

It never resets or cleans a user checkout and never substitutes a stock WASM. The default build cache is `/root/projects/red-homestead-native-reference/v86-build`, optionally changed by `RA2_CPU_BUILD_CACHE` to a new dedicated path. The output is retained in that cache, not installed into any package or game. The manifest records compiler versions/binary hashes, inputs, environment, complete WASM exports and output SHA-256.

Upstream Make deliberately ignores two expected statuses: listing the not-yet-existing prior WASM, and the disabled optional `wasm-opt` step. Compiler warnings from unchanged SoftFloat/Zstandard sources were retained. The actual clang, Cargo and final make commands succeeded.

[verify-cpu.mjs](<./verify-cpu.mjs>) requires the original Node driver from npm v86 `0.5.441+g847e34d`, with SHA-256 `408b0969f943dfd4d0350f6196404fc99fe676e853c36dc09a1959a0f9f751c2`. It injects only the newly built WASM via `wasm_fn` (no fallback/stock download), constructs synthetic ring-0 protected-mode guests, and executes real x86 instructions. Six cases cover one-instruction TF/#DB and frame/continuation, a branch target, UD2 fault priority, INT/IRET continuation, default-JIT behavior, and a genuinely compiled hot POPF block. The last case observes and forwards the JIT's actual `update_eflags` import, without emulating instruction completion. Test reports are exclusive files named by the test-script hash.

## Evidence and limitations

[build-evidence.json](<../third-party/v86/build-evidence.json>) records two independent fresh checkouts producing byte-identical CPUs, six passing behavior cases and an unknown-cache refusal test. No stock WASM was used as the deliverable. This proves scoped CPU behavior, not firmware/Win32 compatibility, browser presentation/input/audio, full x86 debug semantics, or original-game execution.

Retain the complete corresponding source and notices described in [PROVENANCE.md](<../third-party/v86/PROVENANCE.md>). The external pinned source checkout is retained locally. Before any binary distribution, prepare and offer a complete corresponding-source archive including the applied modifications and build scripts; a local cache path or an upstream URL alone is not publication closure.
