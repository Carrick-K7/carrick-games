# Armory Bench — asset sources

Not published: only `public/` is copied into a release. This folder holds the audit
reports and the rebuild recipe for the two GLBs in `../public/models/`.

## Source of truth

The models live in the sibling Blender workspace `D:\Projects\minimax-m4\blender`
(`ak47/`, `mosin-nagant/`). Nothing from that workspace is copied here except the two
exported GLBs and the reports below. The `.blend` files are deliberately not committed.

## Rebuild

The shipped GLBs are **baked** exports: the export script bakes the procedural node
materials into one texture set per gun, so the game needs no shader code at all. The bake
takes minutes — run it as a background task, not in the foreground.

```powershell
$env:BLENDER_USER_RESOURCES = 'D:/Projects/minimax-m4/blender/.blender-user'
$blender = 'D:/Program Files/Blender Foundation/Blender 5.2/blender.exe'
$repo    = 'D:/Projects/01-Projects/carrick-games'
$ak      = 'D:/Projects/minimax-m4/blender/ak47/renders/test/bake'
$mn      = 'D:/Projects/minimax-m4/blender/mosin-nagant/renders/test/bake'

& $blender -b 'D:/Projects/minimax-m4/blender/ak47/blend/ak47.blend' `
  -P 'D:/Projects/minimax-m4/blender/ak47/scripts/ak47_export_glb.py' -- `
  --bake 1 --bake-dir $ak `
  --out "$ak/ak47_baked.glb" --report "$ak/ak47_baked.report.json"

& $blender -b 'D:/Projects/minimax-m4/blender/mosin-nagant/blend/mosin_nagant.blend' `
  -P 'D:/Projects/minimax-m4/blender/mosin-nagant/scripts/mosin_export_glb.py' -- `
  --bake 1 --bake-dir $mn `
  --out "$mn/mosin_baked.glb" --report "$mn/mosin_baked.report.json"

Copy-Item -LiteralPath "$ak/ak47_baked.glb"          -Destination "$repo/games/armory/public/models/ak47.glb" -Force
Copy-Item -LiteralPath "$ak/ak47_baked.report.json"  -Destination "$repo/games/armory/assets-sources/ak47.report.json" -Force
Copy-Item -LiteralPath "$mn/mosin_baked.glb"         -Destination "$repo/games/armory/public/models/mosin-nagant.glb" -Force
Copy-Item -LiteralPath "$mn/mosin_baked.report.json" -Destination "$repo/games/armory/assets-sources/mosin-nagant.report.json" -Force
```

Options: `--bake-size` (default 2048), `--bake-samples` (default 16) and `--bake-dir`,
which also writes the intermediate base / ORM / normal / AO PNGs next to the GLB.
`AO_DISTANCE` is a constant in the export script (0.06 m). Audit only (no export, no
material change, no file written): replace `-- --bake 1 …` with `-- --audit 1`.

A rebuild is not guaranteed to be byte-identical, so after any rebuild regenerate
`../public/models/SHA256SUMS.txt` and update `../public/CREDITS.md`.

## Reports

`ak47.report.json` and `mosin-nagant.report.json` are the reports of the bake runs that
produced the shipped bytes. They record objects, triangles before and after modifiers, the
material list, the root custom properties, the rig extras, the moving parts with their
children, the bounding box, the excluded objects and the `bake` block (size, samples,
material count, AO reach, UV statistics).

In bake mode `material_resolution` is empty, and `material_audit[…].images` counts images
in the **source** procedural materials (0), not the baked ones. `out` / `out_bytes` record
where the bake ran in the model workspace; the shipped file is that file copied unchanged,
which `SHA256SUMS.txt` verifies.

## Audit result (2026-12-06, baked)

| | ak47 | mosin-nagant |
|---|---:|---:|
| objects / meshes | 117 / 111 | 91 / 85 |
| triangles (base → after modifiers) | 45,664 → 54,296 | 51,114 → 59,874 |
| vertices (base mesh) | 23,181 | 25,829 |
| materials | 11 | 9 |
| primitives / with TEXCOORD_0 | 111 / 111 | 85 / 85 |
| textures | 33 | 27 |
| embedded images | 3 × JPEG 2048×2048 | 3 × JPEG 2048×2048 |
| base colour / ORM / normal (bytes) | 507,623 / 691,600 / 157,790 | 370,482 / 523,418 / 114,567 |
| UV atlas coverage (`uv_area`) | 0.4433 | 0.3812 |
| GLB bytes | 3,211,308 | 2,718,248 |
| length (m) | 0.8813 | 1.2324 |
| external URIs | 0 | 0 |

Both pass the baked v1 gates: ≤ 80,000 triangles, ≤ 400 objects, ≤ 24 materials, ≤ 4 MB,
≤ 4 embedded images, 0 external URIs. Both reports carry `warnings: []`.

## Baked texture set

One shared UV atlas per gun. Every material keeps its original name and reads the same
three maps, so the game only ever uses `MeshStandardMaterial` plus an environment map.

| map | image | content |
|---|---|---|
| base colour | `*_Bake_BaseColor` (sRGB) | procedural wood grain, steel wear, edge highlights |
| ORM | `*_Bake_ORM` (linear) | R = ambient occlusion, G = roughness, B = metallic |
| normal | `*_Bake_Normal` (linear) | tangent space |

- The ORM image is bound to both `metallicRoughnessTexture` and `occlusionTexture` on every
  material, so one image serves three channels.
- Ambient occlusion is contact-only (reach `AO_DISTANCE` = 0.06 m): the game lights the rifle
  from a softbox surround, and a long-range AO would darken every flat panel that faces
  another part.
- Wood materials carry `KHR_materials_clearcoat` (coat weight 0.35, coat roughness 0.18) for
  the stock lacquer — three on the AK, two on the Mosin. It is the only glTF extension used
  and it is not listed as required.
- The bake un-hides every exported object first, so the hidden animation parts
  (`AK_Rounds_*`, `AK_Case_Spent`, `MN_Round_*`, `MN_Clip*`, `MN_Case_Spent`) also
  occupy space in the atlas.

## Rig extras

The export scripts write these onto the root object **in memory only** (the `.blend` is
never saved back), so the game reads them from `userData` instead of hard-coding motion:

| extra | ak47 | mosin-nagant |
|---|---|---|
| `TRIG_MAX` | 0.22 rad | 0.22 rad |
| `SEL_AUTO` / `SEL_SEMI` | 0.0 / 0.18675 rad | — |
| `MAG_ROCK` / `MAG_DROP_Z` | −0.5934 rad / −0.300 m | — |
| `BOLT_LIFT` | — | −π/2 rad |
| `CASE_P0` | (0.180, −0.0150, 0.0180) m | (0.11898, 0, 0) m |
| `CASE_V` / `CASE_G` / `CASE_SPIN` | (0.28, −0.45, 0.42) / 2.6 / (7, −11, 5) | (−0.08, −0.55, 0.48) / 2.6 / (7, −11, 5) |
| `SHOULDER` | (BUTT_X + 0.010, 0, −0.050) | (−0.30, 0, −0.08) |
| `RECOIL_DX` / `RECOIL_RY` | −0.030 m / −0.045 rad | −0.032 m / −0.050 rad |
| `CLIP_SEAT_Z` / `CLIP_LIFT` / `IN_CLIP_X` | — | 0.0025 m / 0.24 m / 0.1057 m |
| `RIG_SOURCE` | `ak47_action.py (action v07)` | `mosin_action.py (action v04)` |

Mosin's `CASE_P0` is computed in the export script from `BREECH_X`, `BOLT_TRAVEL` and
the action timeline's ejection frame (287) inside the second bolt pull (274–292), using
the same smoothstep as the action script, minus the 1.5 mm case offset.

## Known pitfalls

- Match the root node by **exact name** (`AK_Root` / `MN_Root`). Mosin also has a mesh
  part called `MN_Bolt_Root`, so a `name.endsWith('_Root')` lookup finds the wrong node.
- glTF mesh indices start at 0: a check written as `!node.mesh` misreads the first mesh.
  Use `node.mesh === undefined`.
- Modifiers are applied at export (AK: 30 BEVEL + 30 WEIGHTED_NORMAL; Mosin: 24 + 24), so
  the exported triangle count is the "after modifiers" number, not the base mesh count. In
  bake mode they are applied before unwrapping, so the UVs belong to the modified mesh.
- Baked UV seams split vertices: grouping parts by index islands no longer works. The game
  welds vertices by position and takes connected components to find the individual rounds.
- Hidden animation parts are kept (`AK_Rounds_*`, `AK_Case_Spent`, `MN_Round_*`,
  `MN_Clip*`, `MN_Case_Spent`); the game hides `AK_Rounds_*` and the spent cases by
  name and uses the spent case as the ejection template. Mosin's five rounds stay visible
  because they are the loaded magazine.
- `AK_Flash` / `MN_Flash*`, targets, backdrop, lights and cameras are excluded; the game
  draws its own muzzle flash.
- Mosin has no sight/eye custom properties. The game measures the sight line from the
  bounding boxes of the named `MN_RearSight_Notch` and `MN_FrontSight_Post` meshes
  instead; AK uses `SIGHT_NOTCH` / `SIGHT_POST` / `EYE_X` from the root.
- Custom properties are authored in **Blender** coordinates (+X muzzle, +Z up, −Y the
  shooter's right). glTF is +X muzzle, +Y up, +Z the shooter's right, so the game maps
  `(x, y, z) → (x, z, −y)` and a Blender Y rotation becomes a glTF rotation about +Z with
  the opposite sign.
