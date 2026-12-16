# AGENTS.md - Carrick Games Development Guide

This is the repository's development authority. `README.md` is for external readers; `DESIGN.md` is the visual and interaction authority. Keep only these three root project documents; do not add deployment, heartbeat, memory or visual-style documents without explicit approval.

**Local publication:** GitHub Actions only verifies and emits a release plan. The host publisher independently checks the exact main push and rebuilds the selected targets from the lockfile. The normal polling interval is 15 minutes. Check the actual timer, CI result and live identity independently. Manual publication and delisting require separate authority. Public SSH deployment is retired.

**Release evidence:** this document records contracts and required closure, not proof of a verified deployment. Use exact-SHA CI results and live component descriptors. A documentation-only delegation does not authorize builds, commits, pushes or production mutation.

## Evidence and outstanding decisions

Use the [live shell manifest](https://games.carrick7.com/manifest.json) and [live catalog](https://games.carrick7.com/games/index.json) for current identities. The [release history through 12 December 2026](https://github.com/Carrick-K7/carrick-games/blob/10c6d48110ea486c9a6c7de0c08de150a1a3ac85/AGENTS.md#L9-L74) preserves exact commits, failed attempts, measurements, acceptance limits and evidence locations. Offline, run `git show 10c6d48:AGENTS.md`.

- Villa awaits owner acceptance of the [master partition, living-room wainscot and cinema wall](docs/villa-1261-design/). The aisle measures 1.97 m and the wardrobe interaction stays on bay four. The wainscot stays on the south wall. The cinema's east opening is closed.
- The [estate](docs/villa-126-structure/) tree ring has gaps. The pavilion belongs to `VILLA_ESTATE_OPEN_STRUCTURES` and is absent from the cockpit minimap. The [exterior sun check](games/villa/tests/villaEstate.test.ts) covers estate additions and the glass walkway. Other scene roots still need coverage for unregistered casters.
- Keep the [optional residents](docs/villa-125-residents/) suspended and retain their source. Enabling them by default needs approval. The owner accepted the measured [airport rendering cost](docs/villa-124-airport/) with visible cabin interiors. Changing distance visibility requires design acceptance.
- Keep [Bus map audit inputs](docs/bus-map-audit/) and game-owned evidence with their tests. Software rendering measurements cannot establish physical-device FPS.

## Workspace Ownership

| Workspace | Owns |
| --- | --- |
| [apps/shell](apps/shell/) | Thin host, discovery, loader, preferences, UI, brand assets, installation manifest and shell tests |
| [games](games/)`/<id>` | Independent package, metadata, entry, mechanics, private diagnostics, assets, tests and audits |
| [Bus Sim](games/bus-sim/README.md) | Local `/bus` preview, frozen Amap/OSM inputs in `data/`, 500 m chunks in `public/packs/`. Never publish keys or raw responses. |
| [game-sdk](packages/game-sdk/src/) | Host, base class, catalog validation, rendering, geometry, effects, score storage and level selection |
| [lifecycle](packages/lifecycle/) | Optional API-1 capabilities and awaitable close, without an SDK copy |
| [weapon-art](packages/weapon-art/) | Pure icons for Gacha and CS Kimi |
| [scripts](scripts/) | Discovery, boundaries, builds, release selection and CI |
| [tests](tests/) | Generic contracts, reusable fixtures in `support/`, Node orchestration tests in `release/` |

`vite.config.ts` configures source discovery and Vitest. `playwright.config.ts` tests a built preview. `dist/` is generated.

Use **Node.js ≥22.18.0** and npm workspaces (`apps/*`, `games/*`, `packages/*`) with one root install/lockfile. Do not add per-game lockfiles or runtime dependencies. The existing external runtime exception is `three`, declared only by `cs`, `cs-kimi`, `villa`, `games/bus-sim`, `games/armory` and `games/snooker`. Bus Sim, Armory and Snooker each have their own renderer and host canvas, use the host's immutable asset resolver and never import another game. **Additional user approval (2026-10-30):** Red Homestead may introduce the RA2 VM/v86 original-EXE runtime for a native-experience validation, with the applicable GPL corresponding source, modification records and retained third-party notices. Limit adoption to execution, native frame/input/audio and resource/save mechanisms; React UI, PostHog, AI upscaling/agents, relay servers and host-service changes are not approved. Keep it isolated to a declared native-runtime library and the owning game, with game-owned immutable assets; do not pull runtime code from remote sites. This approval does not license original EA game files, authorize bypassing their checks, or permit publishing an unverified replacement. Other runtime dependencies require separate explicit user approval and documentation here.

- No game-to-game imports, including disguised helper reuse. Share genuinely reusable ABI/geometry/art in a declared `packages/*` dependency instead.
- Runtime source imports may not escape their workspace, use absolute source paths or fetch network code. Every bare library import must be declared in that workspace's `dependencies`, including internal libraries and transitive library-to-library edges.
- Targeted validation walks the selected workspace and its **transitively declared libraries**, not unrelated game source or `game.json`. A malformed unrelated game cannot block a targeted game build/typecheck. Root workspace, shared toolchain or external lock changes may deliberately cause conservative fan-out; a broken root install is not independent-game isolation. The root `package.json` is compared by structure: its `devDependencies`, `engines`, `workspaces` and any unrecognized field are runtime inputs for every component, so adding one root devDependency makes all 32 games and the shell runtime-affected. Each eligible component that publishes needs a higher SemVer; intentionally delisted games remain verification-only and do not need a publication bump. Version failures stay in their own target cells. A `scripts`-only edit is verification, never runtime, because CI installs with `npm ci` and builds with `node scripts/build.mjs`. Prefer a component-local `devDependencies` entry over a root one.
- `packages/weapon-art` is pure/asset-free. Gacha's inventory photos and URL-aware cache remain in `games/gacha`; CS Kimi must not import them. Preserve CS map/audio licensing and provenance under `games/cs/public/`. CS retains the engine port from the carrick-cs standalone app in `games/cs/src/cs*.js`, with `cs.ts` as its `BaseGame` adapter and `csHud.ts` drawing the HUD; CS Kimi's renderer remains game-owned in `games/cs-kimi/src/counterstrikeScene3d.ts`.
- Renderer-private diagnostics, screenshots and mechanics/UI fixtures belong to their game. Generic tests may use the shared public contract and optional JSON-safe `getDiagnostics()` snapshots, never expose a private Three.js scene or import game implementations into the shell/SDK/generic fixtures.
- Keep narrow changes narrow. This UI migration modernizes shell presentation and the shared result panel, not every game's world, palette or gameplay.

## Release Identity and ABI

| Value | Meaning |
|---|---|
| `schemaVersion: 1` | Descriptor/catalog JSON shape; not behavioral compatibility. |
| `apiVersion: 1` / shell `apiVersions: [1]` | Explicit runtime protocol epoch. Require exact supported membership; never `gameApi <= hostVersion`. |
| Package `version` | Independent component SemVer, taken from its `package.json`. SDK SemVer is not the ABI epoch. |
| `revision` | Full 40-character lowercase source commit SHA. |
| Target `generation` | Activation/CAS fence, advanced by promotions, rollbacks and failure recovery. |
| Catalog `generation` | Aggregate catalog activation fence; not an individual game's target fence. |
| `sequence` | The plan uses `github.run_number * 1000 + github.run_attempt`. The publisher assigns its own monotonic sequence. Never compare the two clocks. |
| `handledRevision` | Last successfully auto-promoted source baseline; not necessarily the active revision after rollback, and never a test-verification watermark. |

The permanent discovery endpoint is **`/games/index.json` API 1**. An incompatible future protocol needs an explicit retained catalog/compatibility migration, not an in-place reinterpretation that breaks old shells.

A game release is `/games/<id>/<SemVer>/<40sha>/entry.js` plus its own CSS, chunks, bundled SDK/libraries, assets, icon and `cover.webp` under the same immutable base. Its generated `game.json` descriptor includes identity, runtime API, release-relative entry/styles, complete SHA-256 `files` inventory and localized `meta`. The source `game.json` is metadata only, not the generated release descriptor.

The independently versioned shell is retained at `/shell/<40sha>/...`; `/` serves its current HTML and `/manifest.json` reports current deployment metadata. Shell manifests inventory all files and declare supported runtime APIs. Generated local `dist/` merely assembles a preview store; production promotion is owned by ops, not by copying the whole local store over the server.

No immutable release may depend at runtime on another game's release or a mutable root asset namespace. Resolve game-owned files with the host's **per-instance** `assetUrl(relativePath)` closure, captured when that instance is created. Pass it into asynchronous loaders and cache by immutable URL. Never set a module-global asset base that a later game/version can overwrite. Module top-level evaluation must be side-effect-free with respect to the active game; `create(host)` is the instance boundary.

## Adding or Updating a Game

1. Create `games/<id>/{package.json,game.json,src/index.ts,src/,public/,tests/}`. Use a lowercase hyphenated ID and package name `@carrick/game-<id>`, with `private: true`, `type: "module"`, an independent SemVer and declared dependencies. Update the root lockfile through npm as needed; do not hand-maintain a second registry.
2. Follow the [Snake entry](games/snake/src/index.ts). Export `id`, `version` from the workspace package, `apiVersion = 1 as const` and `create(host: GameHost)`. The shell validates identity and API before construction. Re-exporting the class for game-owned tests is optional.
   Pass the host to `BaseGame` from `@carrick/game-sdk/game`. Implement `init()`, `update(dt)` in seconds, `draw(ctx)` and `handleInput(event)`. Use `prepare()`, `start()` and `restart()`. Override only `onStart()` for start-specific behavior. Extend inherited `destroy()` for extra resources. Reserve `createDefaultGameHost()` for isolated browser tests.
3. Use [game.json](games/snake/game.json) and the [catalog schema](packages/game-sdk/src/catalog.ts) as references. Supply pure data without loaders, functions, markup or central icon maps. Include `canvasSize`, `icon.svg`, `cover.webp` and bilingual controls.
   `order` controls ordering, not directory or array position. Localize names/descriptions/actions/notes. Use no more than three essential rows for the current device, then titled `controls.sections` with keyboard/touch entries and notes scoped by `audience: all|keyboard|touch`. Keep advanced controls available without a persistent shortcut wall. Known groups are `casual`, `action`, `puzzle`, `tabletop`; unknown valid groups fall back to Other without a shell change. Icon and cover paths are relative to `public/`'s release root, not `/public/...` URLs. Covers are real 640×400 game frames; follow `DESIGN.md`, not generated game illustrations.
4. Put mechanics, UI, renderer audits and browser fixtures in this game's `tests/`. Generic lifecycle/selection/storage/input contracts stay in root `tests/` and reusable support in `tests/support/`; SDK behavior tests stay in `packages/game-sdk/tests/`. Do not add mechanics to a root all-games spec.
5. Use the real targeted checks below. Discovery, loaders and icons are data-driven: **adding a game does not require editing a central game registry, shell loader or icon map**.
6. For a publishable game, a runtime-input change (metadata, assets or a consumed runtime library included) requires a higher game SemVer than that target's handled source version. Update its workspace/lock record. Shell runtime changes require the shell's own version bump. Docs/tests alone do not need a runtime bump. Retrying an unchanged already-seeded bootstrap artifact reuses its original version/revision; never force-bump just to retry.

## Runtime and Input Rules

- Keep the persistent `#gameApp` and shared canvas. All shell/game DOM overlays and native accessibility targets belong inside that root; never reparent the canvas to simulate fullscreen.
- Direct `#id` selection wins, otherwise use the last **successfully loaded** game, then Gacha/first available. Preserve existing hash compatibility, safe browser storage, scores, language/theme and resize behavior. Do not save a failed selection as the last successful game.
- Refresh `/games/index.json` when the library opens; preserve query, category, scroll and focus. Never automatically swap the running release. Its card's Continue action always returns to that same instance; expose a separate explicit **Update … (restart)** action for a newer catalog version.
- Preflight and validate candidate JavaScript **and CSS** while keeping the old paused instance intact. Tear it down only immediately before `create`/`prepare`/`start`. Stale async discovery, imports, actions and intent completions must not overrule newer selection/dismissal intent.
- Before teardown, load/validation failure may offer Resume of the intact old instance, or Return to its existing loading/stopped interface without recreating it or claiming it is running. After teardown, failed create/prepare/start means that old session is gone: offer an honest Restart, not a fictional recovery. Retry, resume-or-restart, choose another game and reload must remain usable. Restart/demo/contextual-action failures also need recoverable error paths rather than dead controls or misleading running state. These in-flight paths require tests before closure.
- The optional [public lifecycle contract](<packages/lifecycle/src/index.ts>) extends API 1 without copying or changing SDK implementations. A host declaring protocol `carrick-game-lifecycle`, version 1 and `awaitsDestroy: true` must actually await each instance's `destroy()` return/thenable once before creating its replacement; even a preceding `stop()` failure must not skip teardown. Revocation and input termination happen immediately, while the promise confirms cleanup. Every pending selection observes the same close outcome, including during asynchronous catalog/JS/CSS preflight; rejection is not success and a destroyed instance is never resumable. Instance-bound `loading/running/stopped/failed` reports cannot mutate a newer instance or overwrite a newer navigation intent. Only legacy synchronous success or an explicit running report updates last-successful preference. An application needing this capability must fail closed before acquiring mutable resources when it is absent. These are source contracts, not evidence that a supporting Shell has been published.
- Games autoplay after successful preparation; no shell start gate. A game's own arena/mode menu remains allowed. `#gameCanvas[data-game-running]` must reflect live state. Pointer lock and audio still require browser gestures; 3D games capture on the first trusted canvas click.
- Browser fullscreen is browser-owned: no Fullscreen API, app fullscreen button, F alias or F11 interception. Ordinary window, visual-viewport, rotation, height-only and DPR changes remain responsive.
- The shell supplies `GameViewport` width/height, DPR and safe area through `setViewport()`. Fixed boards keep their logical dimensions; only opt-in responsive games call protected `resizeLogicalViewport()` after updating cameras/HUDs. Never reinitialize gameplay during resize. Keep `setDisplayScale()` compatibility, including Gacha.
- Use `this.canvasPoint(clientX, clientY)` for mouse and touch. Never derive logical coordinates from `canvas.width / rect.width`: the backing store is HiDPI. Use `this.isDarkTheme()` and `this.isZhLang()` for game branches.
- `setPresentationPaused()` freezes simulation and SDK-managed delays for shell overlays. Use `gameNow()` for gameplay clocks and managed timeouts for delayed gameplay. Opening releases held keys/fire/touches and pointer capture; game-local `onShellOverlayChange(open)` coordinates manual pause ownership. Closing clears only presentation pause and focuses play, preserving a prior manual pause.
- Only a **trusted dismissal of an overlay for the same still-live instance** may restore its prior pointer capture. Escape, internal/programmatic closes, game switches and stale callbacks never recapture. Overlay-to-overlay navigation never stacks panels.
- Report terminal scores once with `this.submitScoreOnce(this.score)`. Use `submitScore()` only for intentionally multiple submissions. Standard results use `drawResultOverlay()` and `isRestartInput()` (Space/Enter/click/tap). CS's retained interactive terminal HUD uses `publishResult()` rather than a duplicate result panel. Gacha/Villa have no terminal overlay.

## UI and Branding Guardrails

`DESIGN.md` owns exact dimensions, tokens and acceptance checks. The essential constraints are:

- No sidebar, hero, start gate, fullscreen toggle, shell style-mode switch, favorites, recommendations or sort controls. The on-demand library uses real 16:10 covers, full wrapping names and one Play/Continue card target; not the old requirement to fit all 31 games on one screen.
- Exactly three permanent **real 44px-high shell targets**: the brand mark at 44×44 (top/left 12px plus safe area for fixed games; right 116px for CS/CS Kimi/Villa/Texas Hold’em/Armory Bench/Snooker), help at right 64px and menu at right 12px. Preserve the exact 22px teal gamepad. **No brand text is persistent**: the full stacked "Carrick Games" wordmark appears only on the `…` menu and the library, while the mark keeps its accessible name. All hide during pointer capture; responsive HUDs reserve the existing top-right utility cluster and 64px content clearance.
- Choose a game leads the menu; contextual actions/restart/demo/level follow. Theme/language keep it open. Help is read-only with ≤3 essentials then disclosures, device-scoped notes and no redundant Return/Controls buttons. Brand/help/menu navigation preserves focus and pause ownership, with `siteBrand` included in help's focus scope/`aria-owns`.
- Gacha keeps progress and Draw plus one native 104×44 Collection target; stats/sound move into the menu. Its top-band/counter accommodation remains game-owned, not a new global header. Villa's HUD utility access is only map/location and terminal; time/weather belong in the terminal, Home/Immersive in the menu. Genuine gameplay actions and feedback remain game-owned.
- Preserve `apps/shell/public/brand/logo.svg`'s exact original path and `#0d9488`. Keep genuine 192/512 PNGs and a separate maskable 512 PNG with the mark inside the central 40%-radius safe circle. No new runtime tooling dependency is needed to generate them.
- `apps/shell/public/app.webmanifest` keeps Carrick Games for both names, `/` for id/start URL/scope, standalone display, teal theme color and the retained icon background `#f6f7f5`. Build rewrites icon URLs to `/shell/<sha>/brand/...`; modern resources must not use legacy `/brand/`. `/manifest.json` stays deployment metadata. No service worker/offline claim; native Windows Edge installation remains untested and existing installs may need a cache refresh/reinstall.

## Verification Commands and Ownership

Run commands from the repository root with Node.js ≥22.18.0. Read `package.json` and scripts before inventing aliases.

```bash
npm ci
npm run typecheck
npm run test:unit
npm run test:release
npm run test:e2e  # builds once, runs test:preview, then takes the browser lock
```

Run the whole list after the final change has landed, before an application release. A docs-only or investigation task ends with its scoped handoff instead: it must not build, run artifact-producing tests, commit, push or deploy. When work is split across subtasks, the parent release owner performs the final verification once every in-flight change has landed.

**Reference ownership** belongs to the component that owns the captured surface. Assert only what it owns or declares. Mask other components' artwork, versions and metadata, checking them semantically as in [control-guide.spec.ts](tests/control-guide.spec.ts). Never let the checked party regenerate its own expectation or require a new shell reference for a game release.

For focused local iteration:

```bash
npm run typecheck -- snake
npm run check:boundaries -- snake
npm run build:game -- snake
npm run build:shell
npm run preview -- --host 127.0.0.1 --port 8080
```

`typecheck` rejects unused locals and parameters. It checks package names, versions and workspace links in the root lockfile for the selected components and their declared library closure. Keep the lockfile synchronized when bumping versions.

Always pass an ID to `build:game`. A shell-only build creates no catalog. `npm run dev` uses source discovery. Playwright tests the existing `dist/`, which may contain stale artifacts, so build first. A local preview alone proves no production pairing. Playwright starts its own server on `http://localhost:8080` and rejects a busy port. Set `CG_PREVIEW_PORT` for separate checkouts. Install browsers with `npx playwright install chromium webkit` (CI adds `--with-deps`). Keep software GL on one worker.

**VPS local browser budget (multi-worktree rule):** on the shared no-GPU VPS, multiple worktrees launching SwiftShader Chromium concurrently cause severe thrashing and timeouts. Follow three rules during local iteration:
1. Run fast non-browser checks first (`npm run typecheck -- <id>`, `npm run test:unit`); do not open a browser until logic and types are green.
2. Serialize all local Chromium / Playwright / custom `.mjs` visual scripts across worktrees through `node tests/with-browser-lock.mjs <cmd>` (or `/usr/local/bin/vps-browser-lock <cmd>`). `npm run test:e2e` and `games/villa/tests/check-browser.mjs` already acquire this lock automatically.
3. Run only the targeted `.spec.ts` locally (4K / DPR=2 software-GL budget checks skip locally unless `CG_FULL_RENDER=1`); leave full-suite multi-game regression to free public GitHub Actions (`ubuntu-24.04`) on PR/push.

**Releases use the actual orchestrator**, never an unconditional all-component gate or a hand-selected test subset. In the workflow environment with exact checkout/event context:

```bash
node scripts/ci.mjs plan
node scripts/ci.mjs verify snake
# Or the selected shell cell:
node scripts/ci.mjs verify shell
# Only when the plan selects the shared full gate:
node scripts/ci.mjs verify all
```

**Browser coverage:** The ordinary Node plan contract runs before target selection without an npm install. The actual candidate store is assembled before Playwright collection. `source` and `shell` run `npm run test:preview` on the exact assembled catalog. The planner sends the same frozen file/case/engine inventory to inline and sharded runs. Keep a single Playwright worker per runner with no test retries. Do not weaken image assertions; `CG_EVIDENCE=1` adds optional captures and `CG_TRACE=1` enables failure traces. The Bus full map audit remains separate; its approved input reports and thresholds are verification inputs even under docs. Recheck published Bus caching with `node games/bus-sim/tests/published-cache.mjs <version> <40sha>`.

**Villa:** only a matching checkout, canonical plan, verified preview, known history and reviewed inputs can select `core` or `outdoor`. Repeated attempts, uncertain history, shared inputs and every fifth target generation take the full suite. `VILLA_FULL_REGRESSION=1` requests more coverage. The two iOS registrations are mutually exclusive: cold for ordinary paired feedback, late for source and designated regressions. A reduced run cannot reuse its old partial shards on retry; rerun all jobs. The game-owned local `check-browser.mjs` tiers never generate a verification receipt.

`plan` writes `.ci/plan.json`. Verification commands require the matching event, full SHA and pinned published artifacts. Game candidates run against the pinned published shell, shell candidates against pinned published games. Workspace and transitive library units run once per matching source context, not once per pairing. A source-only preview is not proof of a published pairing. Only a full set of matching successful receipts closes a sharded context; an assembled store alone is never verified.

## CI Selection and Publication Safety

The existing `.github/workflows/deploy.yml` DAG handles PR verification and main push planning. A reusable, call-only workflow isolates each target's preparation, checks and browser jobs. Preserve component-level concurrency with `cancel-in-progress: false` and `fail-fast: false`. A sibling failure must not hide other results, but the host requires the overall exact-SHA main workflow to be successful before publishing. Never skip main planning, even for documentation.

- Main runtime diffs are computed independently from **each target's `handledRevision`** to the candidate. Test-only selection uses the current push event's `before` or the PR merge-base, never the last verification watermark and never the union of other targets' source baselines.
- A docs/test-only change does not itself publish an artifact. A later docs push can still select previously unhandled runtime changes for non-delisted targets; do not silently lose failed releases. Intentional delists exclude pending auto-publication and publication-only version gates, while relevant current edits remain testable. Old test changes must not keep fanning out forever.
- Shared libraries affect their real declared reverse consumers transitively. Recognized workspace-only lock records can be scoped; root workspace/toolchain/config or uncertain/external lock changes conservatively fan out. Shared verification changes may require a full check without runtime publication.
- Runtime version failures belong to the target cell, not a global version-validation gate. Known older candidates whose descendant is already handled are skipped; unavailable or diverged source history is fenced, not guessed.
- Publish the shell and games in separate main pushes. Switching either side invalidates the other side’s tested counterpart. If shared changes select both, the steady-state plan verifies both and publishes the shell first. Games marked `deferredUntil: "shell"` keep their version and pairing checks. Wait for the shell to go live, then push the second batch to replan from the games' unchanged handled revisions and test against the new shell.
- Verify the original plan's target and counterpart generations. A stale plan cannot acquire fresh fences in a later job. Replan and retest instead. The host rechecks the live target, counterpart and source before switching.
- Download the complete pinned counterpart inventories. The preview and every candidate must match their digests before and after testing. Do not confuse the plan archive digest with a deployed build digest. Verify public bytes separately after an authorized publication.

- The one-time full-suite bootstrap gate has already run and is not a standing dependency on every component succeeding. Its seeding rules return only for a deliberate disaster-recovery re-bootstrap: test every candidate and every reused partial seed, seed games before the modern shell, and publish exactly the tested `(id, version, revision, apiVersion)` identity set — no missing or extra entry, and no force-bump or rebuild substitution for an unchanged seed. Main bootstrap with intentional delists is rejected before builds and requires a separate explicit recovery plan; the source-wide gate must not silently reseed hidden games. Unmarked null-history failed-first seeds remain retryable.

## Deployment and Operational Reference

CI has read-only repository access. Do not restore SSH credentials, CI publisher commands or a manual delist dispatch. The independent host publisher owns promotion, rollback, compensation and delisting. It accepts only a successful `push` on `main` at the current remote SHA, the configured workflow ID/path, the latest run and attempt, and a matching unexpired `release-plan` archive containing only `plan.json`. A plan reused from an earlier attempt must still belong to that same run. An expired or inconsistent plan needs a new full verification, never a bypass.

A game's target generation comes from its catalog entry, then its tombstone, then zero. Its tested counterpart is the shell. A shell's counterpart is the catalog generation. Never restore an older whole catalog over another game. An explicitly delisted target or a legacy tombstone with handled history cannot be auto-promoted. Unmarked null history is a failed first publish and can be retried. Any present delist marker other than literal `true` fails closed. Retain all immutable releases for existing sessions and recovery. Never change host services, secrets, permissions or deployment tooling from this workflow.

## Agent Release Closure

**Standing user authorization (2026-10-24):** After requested Carrick Games development is complete and validated, proceed with the intended commit, push and formal deployment without asking for a separate deployment confirmation each time. Honor any narrower instruction in the current request. This does not authorize unrelated worktree changes, bypassing verification or publication fences, relisting hidden games, rollback, or host/service/credential changes. Docs-only and investigation-only requests retain their scoped handoff unless release is explicitly requested.

Respect the user's action scope: a docs-only or investigation task ends with its scoped handoff, not an unauthorized commit/push/deploy. For an approved application release, do not call it DONE after editing, local tests, a commit or a push alone.

1. Complete all intended source/UI/cover/audit work, then release through the actual affected/pinned-counterpart orchestrator and the own, transitive-declared-library and generic checks it selects — never an unconditional all-component gate or a hand-selected subset. After the final change has landed, pass `npm run typecheck`, `npm run test:unit`, `npm run test:release`, `npm run build` and the E2E set the plan selects.
2. Commit only intended changes; exclude unrelated/pre-existing **`.test-env/`** and other user work. Do not hide or remove it to make status appear clean.
3. Push the intended commit to `main` only within the authorized release scope.
4. Monitor `deploy.yml` for the **exact pushed SHA**:

   ```bash
   sha=$(git rev-parse HEAD)
   gh run list --repo Carrick-K7/carrick-games --workflow deploy.yml --commit "$sha" --limit 3
   gh run watch <run-id> --repo Carrick-K7/carrick-games --exit-status
   ```

5. Publicly verify what this run published: current HTML, `/manifest.json`, `/games/index.json`, and each published component's immutable entry, descriptor, styles, assets and icon. Validate HTTP status, content type, complete identity and inventory digests rather than merely accepting a 200 response. Prove a missing artifact is 404 rather than HTML fallback, and confirm earlier retained releases are still reachable for rollback. Cover the changed targets and their tested counterparts without claiming unrelated components were republished.
6. Report the commit SHA, exact Actions run/result, component identities and smoke/audit outcomes. Explicitly state any remaining blocker or untested platform. Native Windows Edge installation remains untested until actually exercised. No premature DONE or release tag.

Optional annotated tags are **per component**, only from the pushed, verified commit after closure (for example `game-snake-v1.0.1` or `shell-v0.3.0`). Read actual workspace versions first; there is no root monolith version to bump/tag for every game. Never tag an unverified or locally-only revision. Keep source/design descriptions distinct from deployment evidence throughout.
