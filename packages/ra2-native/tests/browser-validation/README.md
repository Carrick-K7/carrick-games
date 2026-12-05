# Synthetic browser CPU / PE / Win32 verification

This suite is **not Red Alert 2 gameplay**. It runs the real source-built patched v86 CPU and the adopted browser-only binding inside actual Chromium. It separately verifies synthetic x86 TF/#DB behavior and a generated, asset-free PE32 through the vendored `VmCore` and real firmware.

## Run

From the repository root, with the existing Vite and Playwright dev dependencies and installed Chromium:

```sh
RA2_CPU_WASM=/absolute/path/to/source-built/cpu.wasm \
  node packages/ra2-native/browser-build/verify-browser.mjs
```

The [runner](<../../browser-build/verify-browser.mjs>) accepts only the reviewed CPU SHA-256. It also checks the exact browser-binding and firmware hashes before serving anything. It creates a Vite middleware server with no project configuration, no public asset directory and no HMR, behind a Node HTTP listener bound only to `127.0.0.1` on an ephemeral port. The exact URL and Chromium version are reported. This does not touch DSH, production servers or port 8080.

The external CPU is exposed only at the exact `/__cpu.wasm` URL, never via an external filesystem root. `/__firmware.bin` supplies the reviewed firmware. Transport assertions check both hashes/MIME types, reject a CPU query alias with 404, and reject direct external `@fs` access with 403. Vite file access is restricted to this fixture and the native library source. Chromium external-network requests are blocked and make the suite fail. All browser instances, Vite resources and the HTTP listener are closed in `finally`, including failure paths. Per-run reports under the ignored artifacts directory record cleanup outcomes, requests, console errors, exact loaded-source hashes and test results; source changes during a run fail validation.

## Eight browser cases

[The browser CPU module](<./browser-cpu.mjs>) executes six genuine x86 cases with the browser-only binding, not the Node driver:

1. POPF retains TF; one INC executes, real #DB frame is delivered, and clearing TF allows continuation.
2. A stepped branch reports its actual target without executing skipped instructions.
3. UD2/#UD takes priority over #DB and retains the faulting EIP/TF.
4. INT/IRET restores TF before the resumed guest instruction.
5. Default JIT-enabled execution preserves the POPF/TF boundary.
6. A genuinely hot-compiled POPF block exits JIT before the TF instruction. A forwarding-only `update_eflags` observer proves the compiled import ran; it does not emulate flags or instruction completion.

[The typed PE harness](<./entry.ts>) runs the full synthetic program twice: slow host file reads and fast guest stubs. Each run must reach a real `ExitProcess(0)` hypercall and matching exited status; blocked, error, timeout, firmware-only return or a nonzero exit code fails. Expected IAT/hypercall counts distinguish the two actual paths. The 28 fixture imports exercise GetVersion/command line, heap zeroing, VirtualAlloc, recursive critical sections, HELLO file reads/seeks/close, missing-file error 2, synchronous WndProc callbacks, the message queue/DispatchMessage callbacks, Sleep wake-up and ExitProcess. Message counts must be exactly four GetMessage, three DispatchMessage, three PostMessage and two SendMessage calls.

The fixture uses a `MemoryGameFileProvider` containing only `HELLO`, its own explicit stdcall ABI, `runtimeHooks: undefined`, an empty shim profile and 32MiB guest memory. The typed `ra2` discriminator selects the adopted composition contract only; it does not make the generated executable a game. RA2 defaults, 640MiB memory and game hooks are not under test. Raw upstream status wording may say “original fixture.exe”; the fixture is generated test code and that wording is not evidence of an original game installation. Unexpected audio or native frames fail this CPU/Win32-only fixture.

## Fixture provenance and licensing

[peBuilder.ts](<./fixture/peBuilder.ts>) and [fixtureProgram.ts](<./fixture/fixtureProgram.ts>) are byte-for-byte copies of the GPL-3.0-or-later upstream test files from [RA2 VM commit fc4dd415628216e21e09e80d233ba228692b12dc](<https://github.com/ra2-games/ra2/tree/fc4dd415628216e21e09e80d233ba228692b12dc/tests/fixture>). Their original paths, exact SHA-256 values and unchanged status are recorded in [fixture provenance](<./fixture/provenance.json>). The GPL text is retained in [the library license](<../../LICENSE>). New harness code is also GPL-3.0-or-later. No EA executable, game resource or BIOS from a proprietary installation is included or downloaded.

## Observed local result

[The evidence summary](<./evidence.json>) records Chromium `147.0.7727.15` at `http://127.0.0.1:46397/`: **8/8 browser cases and 4/4 transport assertions passed**, with 39 slow-path and 31 fast-path hypercalls and `ExitProcess(0)` in both PE runs. All 83 loaded source inputs were hashed and unchanged through verification. There were no page errors or external requests. The browser, Vite resources and listener were closed; a subsequent TCP check confirmed the test port was no longer accepting connections. This URL is historical evidence, not a running service. Strict fixture TypeScript no-emit and Node syntax checks passed.

## Boundaries

The suite does not validate game compatibility, original menus/maps/gameplay, native frame presentation, user input, audible audio, physical devices, Windows Edge, complete Windows API behavior, or exhaustive CPU debug-register/REP/interrupt-shadow/paging semantics. It is not deployment or GPL corresponding-source publication closure.
