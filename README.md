# Carrick Games

A collection of browser games in a quiet, modern interface, with independently versioned static releases and an operator-managed live selection.

Live site: https://games.carrick7.com/

**Release identities:** each component has its own version. Live deployment identities are reported by `/manifest.json` and `/games/index.json`; repository documentation is not a deployment receipt. The former monolith's `0.1.x` version is historical, not a shared version for all games.

## Games

The repository contains these 32 playable games. The [live catalog](https://games.carrick7.com/games/index.json) lists the games currently available. Delisted workspaces and historical releases are retained.

| Game | Chinese | Type |
|------|---------|------|
| Carrick Bus Sim | 深圳公交 3D 模拟 | Casual |
| Carrick Fortune | Carrick Fortune | Casual |
| Parking | 停车 | Casual |
| Warm Villa | 暖居别墅 | Casual |
| Red Homestead — Early Access | 红色家园 · 先行版 | Casual |
| Snake | 贪吃蛇 | Casual |
| Flappy Bird | 像素鸟 | Casual |
| Doodle Jump | 涂鸦跳跃 | Casual |
| Breakout | 打砖块 | Casual |
| Pong | 乒乓 | Casual |
| Stacker | 堆叠方块 | Casual |
| CS | 反恐精英 | Action |
| CS Kimi | 反恐精英 Kimi 版 | Action |
| I Wanna | I Wanna | Action |
| Space Shooter | 太空射击 | Action |
| Galaga | 大战役 | Action |
| Asteroids | 小行星 | Action |
| Aim Lab | AimLab | Action |
| Armory Bench | 枪械展示台 | Action |
| Bubble Shooter | 泡泡龙 | Puzzle |
| Tetris | 俄罗斯方块 | Puzzle |
| 2048 | 2048 | Puzzle |
| Simon Says | 西蒙记忆 | Puzzle |
| Minesweeper | 扫雷 | Puzzle |
| Wordle | 猜单词 | Puzzle |
| Sudoku | 数独 | Puzzle |
| Checkers | 跳棋 | Board & Card |
| Chess | 国际象棋 | Board & Card |
| Connect Four | 四子连珠 | Board & Card |
| Solitaire | 纸牌 | Board & Card |
| Texas Hold'em | 德州扑克 | Board & Card |
| Snooker | 斯诺克 | Board & Card |

[Snooker / 斯诺克](https://games.carrick7.com/#/snooker) supports matches against the computer and free practice. Aim with the pointer, pull back along the cue and release, or set power and press Space. Switch between overhead (2), full table (3) and smart camera (C). Open the menu for practice layouts, opponent difficulty, venue and sound.

For Shenzhen routes, driving controls and offline map data, see the [Carrick Bus Sim guide](games/bus-sim/README.md).

## Peaceful City Building: Red Homestead

[Play Red Homestead / 红色家园](https://games.carrick7.com/#/red-homestead): an early-access, no-combat isometric city builder. Deploy a construction vehicle, mine finite ore, build housing and public services, and watch a small population use the city. A session stops when ended; a homestead persists in the current browser and does not run while away. Export backups regularly.

- The three bundled maps and their default art are **authored practice content**, not replicas of original Red Alert 2 maps.
- **Worlds → Classic materials & maps** imports local source resources into actual gameplay, not merely an image viewer. A map requires its MAP/MPR, matching theater INI, ISO palette and referenced TMP tiles; ore needs its overlay data and matching rules declarations. Selected peaceful building SHP and unarmed vehicle VXL/HVA pairs use the matching UNIT palette. Extracted files and unencrypted MIX are supported within the displayed budgets; encrypted MIX is not.
- Images remain in a separate local browser cache. Portable world backups contain state and material fingerprints, not source artwork. If the cache is cleared or a backup moves to another device, re-import the same materials before restoring that world. Failed imports keep the existing city intact.
- This is **not a complete RA2 recreation**: full bridges, scenery, original art offsets/animation and VPL lighting remain incomplete. Missing ground tiles produce explicit errors instead of fabricated replacements. Only movement, collection, transport and construction rules run; original war triggers and weapon rules do not.
- No proprietary game data is supplied, uploaded or granted a redistribution license. See the game-owned [source and compatibility notes](<games/red-homestead/public/CREDITS.md>). Publication status comes from the live catalog, not this source description.

## 3D Exploration: Warm Villa

[Play Warm Villa / 暖居别墅](https://games.carrick7.com/#/villa): a cozy three-story 3D home with continuous stairs, interactive furnishings, six peaceful pets and a drivable country estate. The entrance faces south (**+Z**); east is **+X**, toward the expanded garage, and north (**-Z**) leads to the woodland stream and footbridge. Explore the living room, kitchen, aquarium, gaming/snooker rooms and pool; upstairs bedrooms, frosted sliding-door bathroom, dressing room and library; the roof garden with working barbecue grills; the covered glass walkway to the badminton hall, the creek-side pavilion and the perimeter tree belt; and the rolling southern landscape, fields, pond and distant lakeside airfield valley.

The following features describe the source tree. Villa's version comes from its [workspace manifest](games/villa/package.json). The [live catalog](https://games.carrick7.com/games/index.json) reports the published version.

- **Desktop:** WASD moves; Shift runs, C crouches, and Space jumps with gravity and head clearance. Mouse movement looks without holding a button; Esc frees the cursor, and a scene click captures it. ↑/↓ walks and ←/→ turns. E performs the current action, sits/lies down or leaves. Q carries/places a camping chair or operates the relevant vehicle-door/screen secondary action. P opens the smart terminal, V engages or cancels one-key auto-parking, M opens the floor/estate plan, T cycles day/evening/night, and H returns to the entrance. Getting into a road vehicle is forgiving: standing anywhere at the driver's door counts, and if the door's swing is blocked the character steps back out of the way and then opens it.
- **Game window:** play starts automatically and the villa fills the webpage, adapting its camera and HUD to the screen's aspect ratio. Photographic surface swatches, room-mirror plates and baked solar/contact lighting stream progressively from immutable release-local `assets/` files via per-instance `assetUrl` so cold-start script compilation stays fast. Pointer capture still needs the first scene click. Use the browser's own F11 command for fullscreen; there is no app fullscreen button, F shortcut or persistent instruction footer.
- **Help:** click the floating `?`, or press `?` even while the mouse is captured. Read at your own pace, then close with `×`, `?`, Esc or the backdrop; no extra Return button is needed. Esc leaves the cursor free.
- **Quiet view:** I toggles immersive mode: the HUD shows only the current floor and location. Tap that location to restore controls on touchscreens. The modern utility layout keeps only map/location and terminal access in the Villa HUD; Home and Immersive live in the game menu, with time/weather in the terminal. Both proximity interactions and in-world badges enforce wall and window line-of-sight so fixtures cannot be triggered blindly through solid partitions or exterior glazing.
- **Smart home:** P opens a game-local terminal over the live 3D villa backdrop for individual/all room lights, fireplace and aquarium lighting, gradual day/evening/night and clear/rain transitions, one-key vehicle auto-parking, ambient sound, snooker aiming guides and mouse/touch look sensitivity. Night stays readable with lights off. A wall-aware six-point-light budget with smooth boundary tapering serves the nearby rooms without wall bleed or corridor popping, while five fitted interior mirrors blend day/night/lamp reflections cleanly. Select one actual live CCTV view at a time from around the villa and estate; these are rendered scene views using an isolated visibility slot, not decorative photos. The terminal is separate from the shell's read-only `?` guide.
- **Touch:** left joystick walks or drives; drag on the right to look. Context buttons provide crouch/jump, held braking, resets, elevator floors and interactions. The Use/Exit circle has a native accessible touch target for Safari, with one action per press and visible feedback when the target is too far away or an action must wait. Snooker has separate aim, power and shot buttons outside the table view, with its Exit target separated from Shot on narrow phones.
- **The plan:** the interior doubled west, east and north while keeping the stair and lift core near the middle of the plan: a tea room and laundry on the west ground floor and a dressing room plus ensuite above, a home cinema and lounge on the east ground floor and a play room plus guest suite above, two frosted-glass sliding doors on the upstairs bathroom, and a kitchen back door onto the pool path. Opening M automatically selects the Estate & stream overview when exploring the north stream or outer estate, and distinguishes glazed windows and sliding doors from structural walls on floor plans.
- **Reading the HUD:** **Tab** frees the mouse while playing, which is how the map, terminal and page buttons are clicked; **P** opens the terminal directly. The terminal's settings tab holds look sensitivity, ambient sound and the snooker aiming guide — the page's own language and theme live under **…** → Page settings.
- **Elevator:** the lift shaft is now 3.0 m wide with a 1.6 m door and stands beside the stair's half-landing, while the oak stair runs the core's full depth as a south and a north flight pair sharing that landing, so every floor has a stair mouth at both ends. Press E (or tap Use) at the lift doorway, then use the on-screen car panel — 3F/2F/1F listed top floor first, with separate Open and Close buttons — or press 1/2/3 for a floor and O/K for the doors. All three floors are connected by continuous travel, with the stairs retained. Doors stay open while occupied or the sill is obstructed; an empty car closes after four seconds. Calling it again reopens the doors.
- **Rally rig:** E selects the playable PC forest rally. W accelerates, S uses the service brake, A/D steers, Space applies the handbrake, R restarts and E stands. Winding gravel roads, hills, pine trees, roadside rocks and stage splits replace the circuit. The circular three-spoke wheel turns smoothly in the correct direction from the driver's view. Q retains the original virtual PlayStation/Switch demos, not physical console streaming.
- **Estate driving & auto-parking:** the enlarged east garage (946.4 m²) holds sixteen bays — eight roller-door bays on the south wall and eight open gallery bays across a 6.4 m aisle — with a marked pedestrian band, a workshop corner and a service hall behind the gallery. Three locally authored road vehicles occupy Bays 1, 2 and 4 — an electric fastback sedan, a utility pickup with open cargo bed, and a coupe-SUV — while Bay 3 stays clear for pet rain-shelter routing alongside the workshop and charging pedestals. E/Q at any driver door opens it, safely boards/exits and closes it. W accelerates; S brakes first, then reverses from rest; A/D steers and Space applies the handbrake. V (or the terminal's Vehicles tab) engages collision-checked autopilot to drive an estate-parked car back into its own bay. Camera-following sun shadows keep dynamic vehicles grounded across the entire estate. R resets to a clear parking space; H returns the visitor home and stops the vehicles.
- **Electric scooter:** E / Use mounts the two-wheel step-through scooter. W accelerates, S first brakes and then reverses when stopped, A/D steers, and Space / touch HB applies the handbrake. Wheels, handlebars, lean and the stand animate with the ride. E dismounts only when stopped with a safe standing route; R resets to a clear parking space. Sedan, pickup and scooter share live collision checks for each other, walls, fences, water and pets.
- **Badminton hall and the north estate:** the walk-in high-roof hall stands on the north lawn, west of the brook walk, and the house's north door leads straight onto a 13.3 m covered glass walkway — a slender steel frame, a laminated glass deck over the lawn and a sloping glass canopy — that ends on the hall's porch, so the court is reached under cover. The estate creek now meanders instead of running straight, a stone, timber and tile pavilion with three stone benches stands between the creek's north bank and the northern fence, and a belt of 68 big trees in five species (oak, poplar, spruce, maple and willow) is planted just inside the perimeter fence.
- **Private airport and aircraft:** the airfield is built to private-airport standards: a 900 m × 30 m runway, a full-length parallel taxiway with five connectors, and a private apron with three stands. A straight 6 m promenade runs from the forecourt, and an apron service road with car parks lets you drive a car to the aircraft and walk the rest. Three aircraft are flyable — the Willow propeller tourer, the Skylark executive jet and a Gulfstream G650ER-class grand jet. Board any of them, walk the grand jet's cabin aisle, take the left pilot seat, then fly a real take-off, circuit and landing under manual or guided control. The runway and handling are game-scaled, not a claim about real aircraft performance.
- **Sit and relax:** 22 authored house/roof/pool seats and rest poses cover all sofas, dining/roof/guest/PC chairs, stools, loungers and beds; a garden swing and relocatable camping chair add two outdoor seats. E / Use sits or lies down; E / Exit stands when a safe route is clear. Sofa seating follows the cushion nearest your approach rather than forcing one side; small chairs stay centred. Each bed has one centred pillow, with your head nearby and free look while resting. Q carries/places the camping chair on clear ground. Pool loungers face the enlarged 8.7 × 14 m pool from its south cedar deck.
- **Snooker:** E at the south end starts single-player practice on a walnut-toned table with connected joinery, grounded legs and real cloth/slate pocket openings. Mouse or ←/→ aims, ↑/↓ adjusts power, Space shoots, R racks and E leaves. The smart terminal toggles aiming guides. Balls collide, rebound, settle and fall into six pockets; red/colour alternation, colour respots, final colour clearance and basic fouls are scored locally. There is no opponent, spin, complete tournament ruleset or leaderboard submission.
- **Living garden:** ten fruit trees include cherries, oranges, mangoes, apples, pears and lemons. Rooftop planters grow roses, lavender, daisies, tulips, hydrangeas and sunflowers. The four-bed kitchen garden retains tomatoes, lettuce, carrots and eggplants with open aisles. Farther south, planted fields and a natural pond accompany the scenic terrain; these are decorative plantings, not a crop-management game.
- **Little companions:** six peaceful pets include a puppy, cat, two independently animated parrots, and male/female rabbits distinguished by subtle coat/ear styling and labels. Each has its own food, dish, cooldown and animation. Dog/cat living-room visits remain; rain sends all six along real collision-checked routes to spaced living-room or garage shelter sites. Birds fly over the forecourt, land/fold before the spare-bay doorway and walk inside; rabbits hop. Blocked routes wait/replan without teleporting through furniture or vehicles, and clear weather brings them back to the lawn. E / Use offers suitable food and does not reset another pet's reaction. Vehicles stop before them; walking visitors are not blocked, and there is no animal damage or competitive score.
- **Optional residents (suspended):** the two human-scale residents — **呼呼** (Huhu) and **啾啾** (Jiujiu) — shipped switched off in 1.25.0 and were taken out of the online build in **1.25.1**. There is no switch, no play-as control, no resident in the scene and no resident data in the published bundle, and a browser that still remembers an enabled choice ignores it. The source, the art notes and the redo plan stay in the repository for a later decision.
- **Kitchen tap:** stand in front of the recessed sink, press E / tap Use to turn the tap on or off. The handle moves and an animated stream drains into the basin with drops and ripples. Restarting turns it off; there is no flooding mechanic.
- **Tea bar and aquarium:** both cabinets align their actual back edges with the fireplace wall, with gaps between them and clear living-side access. The oak-and-stone bar retains its tea tray, gooseneck kettle, teapot and canisters. The cup starts visibly empty: E / Use gradually brews for ten seconds, the full cup stays ready, and a later E lifts/tilts it to drink until empty. Busy presses do not restart brewing/drinking. The ground-floor tea room keeps its own working service: the dose now comes straight from the stoneware caddy on the low table, and you can sit on a cushion to taste it. The kitchen's fridge-freezer is a side-by-side pair of doors on their own outer hinges, with a real seam between them. The aquarium holds ten slender, blue-silver dorsal-striped ornamental medaka and six small dark-brown/olive dwarf shrimp with segmented bodies, antennae and grazing motion. All geometry is locally authored; “black-shell” describes a trade appearance, not one guaranteed species.
- **Master bedroom:** E opens/closes the north-wall wardrobe's ten animated doors, revealing nine women's compartments with everyday garments, hats, bags and shoes; only the rightmost small compartment contains men's clothing. The cabinet is genuinely open inside, and live door collisions preserve safe approaches. The dressing table retains drawers, open knee space, a sittable stool, lit-edge polished mirror and cosmetics. The bedroom entrance, bed and balcony remain reachable, and the master suite now opens directly into the ensuite through a 1.5 m doorway in their shared partition.
- **At home:** nine from-scratch original adult anime collector figures have adult, non-chibi proportions, varied hairstyles/poses and modest full-coverage clothing. No licensed characters or downloaded character skins are reused. The locked replica cabinet is replaced by an open wall rack on the wall facing the snooker table, carrying three detailed firearms — an AK47, a Mosin-Nagant and an MP5K — with the detailed PC, fitted kitchen and all existing rooms unchanged. Room names are not painted onto the scenery; they appear in the optional map and location-only immersive HUD. Static details remain batched and scene-owned, while aquarium animals use conservative instanced geometry.

## Interface and Play

- English/Chinese search and **All** plus four category filters in an on-demand game library. Unknown categories fall back to **Other** only when needed.
- Real 16:10 game-frame cover cards with full, wrapping names and one Play/Continue target. The desktop dialog grows to 1120px; phones use a near-full-height bottom sheet with one internal scroll area. Covers are captured from actual built games; game-owned input recipes keep gameplay and artwork updates independent.
- A full-viewport game stage with exactly three permanent shell actions: the small **Carrick Games** library button, `?` help and the game/settings menu. No sidebar, hero, start gate or app fullscreen toggle. Browser fullscreen stays browser-owned (F11).
- Games start automatically after preparation; a game's own arena/mode menu is allowed. Keyboard, mouse and touch input, pointer capture and audio retain browser gesture rules.
- Help shows up to three essentials for the current device, then expandable details. Reading pauses simulation and managed timers without clearing an intentional gameplay pause. Escape never recaptures the pointer.
- The menu leads with **Choose a game**, then contextual actions, restart/demo/level controls where supported, language/theme and subtle version information. Language and theme changes keep the menu open.
- Carrick Fortune keeps Draw and one native Collection control; statistics and sound move to its menu. Villa keeps map/location and terminal utilities rather than a row of permanent shortcuts.
- Light, dark and system themes, system typography and a modern shared result panel. Existing game worlds, palettes and mechanics are not globally restyled.
- Responsive 3D cameras/HUDs for CS, CS Kimi and Villa; complete fixed boards at their original proportions, bounded HiDPI rendering and consistent pointer coordinates during resize/rotation.
- Existing browser score storage and hash links remain. Selection prefers a direct `#id` link, otherwise the last successfully loaded game, otherwise Carrick Fortune or the first available game.

Opening the library refreshes the catalog without swapping a running release. **Continue** returns to the existing instance even when a new version is listed; **Update … (restart)** is an explicit choice. A switch preflights JavaScript and CSS while preserving the paused old instance. A pre-teardown failure can resume it; after teardown, recovery honestly offers a restart rather than claiming a lost session can be restored. Retry, resume-or-restart, choose another game and reload remain reachable.

## Independent Static Releases

```text
apps/shell/           Thin host: navigation, loading, preferences and shell UI
  src/ public/ tests/
games/<id>/          Independent @carrick/game-<id> packages
  package.json       Own SemVer and declared dependencies
  game.json          Localized metadata, controls, icon and cover references
  src/index.ts       id, version, apiVersion: 1, create(host)
  src/ public/ tests/  Own mechanics, resources and fixtures
packages/game-sdk/   Shared ABI, lifecycle, renderer and geometry; own unit tests
packages/lifecycle/  Optional API-1 lifecycle and asynchronous close contracts
packages/weapon-art/ Pure shared weapon icons used by Carrick Fortune and CS Kimi
scripts/             Workspace validation, builds and release orchestration
tests/               Generic shell/release contracts and reusable support
```

This is an npm-workspaces monorepo with **one root lockfile** and **Node.js ≥22.18.0**. It uses TypeScript, Vite, Canvas 2D, Vitest and Playwright. Only CS, CS Kimi, Villa, Carrick Bus Sim, Armory Bench and Snooker depend on `three`.

- `/games/index.json` is the permanent API-1 discovery endpoint.
- Each game owns `/games/<id>/<SemVer>/<40-character-sha>/entry.js` and its CSS, chunks, bundled SDK/dependencies, assets, icon and `cover.webp` in the same immutable release.
- Shell releases remain reachable at `/shell/<40-character-sha>/`; `/` serves the current shell.
- Descriptor `schemaVersion`, runtime API epoch, package SemVer, activation `generation` and CI deployment `sequence` are distinct. Runtime API 1 requires an exact match, not “game API ≤ host version”.
- The shell discovers data rather than importing game implementations. Adding a game requires no central registry, loader or icon-map edit. Games cannot import other games; game assets resolve through the instance's `host.assetUrl(relative)` rather than a mutable global base.

## Branding and Browser Installation

The floating button, game menu and library retain the full **Carrick Games** name at every size and the exact original `#0d9488` gamepad in `apps/shell/public/brand/logo.svg`. Installation icons are genuine 192px/512px PNGs plus a separately safe-padded 512px maskable icon.

`apps/shell/index.html` links the Web App Manifest. Its app `id`, `start_url` and `scope` remain `/`, with standalone display. The build rewrites icon URLs to `/shell/<sha>/brand/...`, so modern installs do not depend on the pinned legacy `/brand/` namespace. `/manifest.json` is deployment metadata, **not** the Web App Manifest.

Where supported, use Edge's browser menu to install the site. Existing installations may retain old icons until an icon-cache refresh or reinstall. **Native Windows Edge installation remains untested. There is no service worker or offline support.**

## Local Development

Use Node.js ≥22.18.0 from the repository root:

```bash
npm ci
npm run dev
```

For the complete local build and browser checks:

```bash
npm run typecheck
npm run test:unit
npm run test:release
npm run test:e2e  # Includes build and test:preview
```

Playwright uses the built preview at `http://localhost:8080`; install its browsers when needed with `npx playwright install chromium webkit`. For manual preview after building, run `npm run preview -- --host 127.0.0.1 --port 8080`.

Focused iteration can use `npm run typecheck -- snake` and `npm run build:game -- snake`; `npm run build:shell` builds only the shell. A targeted build is not a release qualification and does not recreate the pinned published counterparts. The actual scoped verification orchestrator and bootstrap requirements are in `AGENTS.md`.

## Deployment and Operations

The `.github/workflows/deploy.yml` entry checks pull requests and plans independent releases on `main`. Source checks run once for matching inputs, using the selected components and their declared libraries. Small targets run inline; larger suites split whole files across single-worker machines. Playwright's actual results must cover the collected inventory. Use `CG_EVIDENCE=1` for optional evidence frames and `CG_TRACE=1` for failure traces.

Each game candidate is tested with a **pinned published shell**; the shell candidate is tested with **pinned published games**. Components collect results independently. A successful exact-SHA main run and matching release plan are required before the separate publisher can act. Documentation/test changes alone do not create releases; unhandled runtime changes are checked independently.

The first migration is a special full-suite gate: seed all tested game identities first, then activate the modern shell last. Repeated bootstrap attempts reuse unchanged, already-seeded identities. This bootstrap still requires full typecheck, unit tests, build and all E2E before an application commit, followed by exact-SHA Actions monitoring and public smoke tests.

The private `Carrick-K7/carrick-ops` repository owns the restricted publisher, Caddy mounts, rollback wrappers and read-only doctor. Publication validates complete immutable inventories and promotes only one target under generation/sequence/counterpart fences. It never restores a whole catalog over another game's release. All immutable releases are retained—no automatic garbage collection; monitor disk and inodes.

Delisting is an explicitly authorized operation on the publication host, not a new game build or a GitHub Actions command. Ordinary CI cannot re-list intentionally delisted games. Restoration requires an explicit activation of a retained version and revision. Existing browser resources remain available.

The first cutover pins one validated copy of the in-service legacy release so existing `/assets/`, `/cs/`, `/gacha/`, `/fonts/` and `/brand/` URLs keep serving those bytes. Missing pinned resources return 404, not modern files or SPA HTML. Prior modern immutable URLs also remain reachable. Rollbacks must use the ops wrappers, never a manual symlink switch.

Development, secrets, operations and release closure: `AGENTS.md`. Visual and interaction authority: `DESIGN.md`. Only these three root project documents are maintained.
