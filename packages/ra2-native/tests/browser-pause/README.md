# Host presentation pause verification — not original RA2

This fixture executes an authored, asset-free PE32 ticker through the real browser v86 binding, pinned patched CPU, firmware and Win32 shim. It is **not Red Alert 2 gameplay, a peaceful-mode implementation, or evidence that an original installation has booted**. No original game files are present.

## Reproduce

From the repository root, using the existing dependencies (no install or replacement server):

```sh
RA2_CPU_WASM=/root/projects/red-homestead-native-reference/v86-build/cpu-847e34d-2AoU5c/cpu.wasm \
  node packages/ra2-native/browser-build/verify-pause.mjs
npx vitest run packages/ra2-native/tests/nativePause.test.ts \
  packages/ra2-native/tests/nativePauseAudio.test.ts \
  packages/ra2-native/tests/upstreamInventory.test.ts
```

The [runner](<../../browser-build/verify-pause.mjs>) checks CPU SHA-256 `b085b32341a4a0d8df80c60ce678f0d31cf8e224644e486339473dc219fa1fa3`, browser driver SHA-256 `bc817d2bc804ea4137a246c8f8351f57aed7ec100de3fdc5aea4ebb8590c6c4a` and firmware SHA-256 `2a20018d4657c06c46cf5e2d28fc574678c03a8ca5262606c42a67a2f7ab7387`. It serves only a temporary loopback HTTP endpoint, blocks external browser requests, and closes browser/Vite/HTTP in `finally`. A deliberate out-of-allowlist request must return HTTP 403; its Vite warning is expected. No production or DSH server is modified.

## Recorded result

[Evidence](<evidence.json>): **13/13 browser cases passed**, Chromium 147.0.7727.15, Node 24.22.1. Zero page errors and external requests; all three cleanup flags are true. Every loaded source input is hashed and checked again after execution. The ignored raw report path and its SHA-256 are retained in the evidence.

- Actual PE `GetTickCount`/`Sleep`/counter loops, both fast-file-stub modes: pause across 450ms real walltime leaves CPU instruction count, guest counter, last tick and current Win32 clock identical. Resume preserves CPU/shim identity, retains the remaining Sleep interval and advances without paused-time catch-up. Released keys reach the paused shim.
- Busy PE crosses the 128-call host-yield boundary: queued MessageChannel yields and interval polls cannot bypass a hold or terminal destroy.
- Provider IO remains unresolved when pause acknowledges. Late bytes do not mount or return to the guest until resume; destroy followed by late completion cannot revive it.
- Pause and destroy during held source preparation and held **real WASM initialization**, plus destroy during delayed audio resume acknowledgement.
- Real WebAudio static PCM, ScriptProcessor ring and AudioWorklet ring: context render time and both DirectSound cursors freeze; the guest playing state survives, then playback continues on resume. Duplicate/overlapping transitions and unlock-after-destroy are checked. These tests use silent PCM, not perceptual audio-quality assessment.

The [clock/Sleep/timer tests](<../nativePause.test.ts>) and [strict audio control-state tests](<../nativePauseAudio.test.ts>) add **7 unit cases**, including an unlock already awaiting resume, delayed suspend acknowledgement and suspension rejection. The 4 [inventory checks](<../upstreamInventory.test.ts>) also passed. Strict ES2020 typechecking covered all native sources and these three new TypeScript test roots with zero diagnostics (108 roots at verification).

## Contract and limits

`VmCore.setPresentationPaused(boolean): Promise<void>` is separate from one-shot `start()` and terminal `stop()`/`destroy()`. The host should release held input, await pause acknowledgement for its overlay, then clear only its own presentation hold. The method never sends Escape, changes speed/rules, resets the game world or changes a game-owned manual pause flag. Composition requires an actual instance method rather than treating stop/start or a no-op as support. Audio sinks without the pause capability reject the request.

The instance Win32 `ScaledClock` excludes held walltime. **Hardware RTC/PIT/TSC are separate upstream timing domains and are not claimed frozen.** Finite debugger-wait timing, full multithreaded original-game timing, RA2 manual-pause/menu/movie/battle behavior, save reload and physical-device audio/performance remain unverified. The current v86 binding cannot cancel pending WASM initialization: destroy fences execution immediately but waits for that same initialization before safely destroying it, so a permanently unresolved load can delay its acknowledgement. WebAudio contexts must be sink-owned, not shared with unrelated audio.

The [upstream modification record](<../../third-party/ra2vm/MODIFICATIONS.md>) and [source manifest](<../../third-party/ra2vm/SOURCE_MANIFEST.json>) describe and hash the seven owned source changes. Vendor JavaScript, CPU, firmware, game rules and protection checks are unchanged. No commit, push or deployment was performed.
