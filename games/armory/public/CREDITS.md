# Armory Bench — model credits

Both firearm models in `models/` are **original procedural work** built in Blender by the
repository owner (AI-assisted). No third-party meshes, textures, scans or downloaded
reference material are included in these files or anywhere in this game.

| file | gun | source project | model version | export script | bytes | sha256 |
|---|---|---|---|---|---:|---|
| `models/ak47.glb` | AKM (AK-47 modernised) | `D:\Projects\minimax-m4\blender\ak47` | model v04 | `scripts/ak47_export_glb.py` (export v09) | 3,211,308 | `a94c5afbe29ad93b7e90923460cc80457155a9bdb799fe04dcb7ac1774716b0b` |
| `models/mosin-nagant.glb` | Mosin-Nagant M91/30 (sniper) | `D:\Projects\minimax-m4\blender\mosin-nagant` | model v03 | `scripts/mosin_export_glb.py` (export v11) | 2,718,248 | `c0b4f98674899d86ccd407c1ed029abde12c7ea56e06847d91a7ddd92b29cfb5` |

Exported 2026-12-06 with Blender 5.2.1 from the static `.blend` files. The geometry is the
same model as before; what changed is that the procedural materials are now baked into
textures instead of being flattened to constants.

## What is and is not in these files

- Geometry, object names and hierarchy come straight from the procedural build scripts,
  including the moving-part pivots and the root custom properties (travel, pivots, sights).
- The root node also carries **rig extras** transcribed from the action scripts
  (`ak47_action.py` action v07, `mosin_action.py` action v04): trigger travel, selector
  angles, magazine rock-out, bolt lift, the ejection point/velocity/spin/gravity and the
  recoil pivot and amplitudes. The game reads them from the GLB and hard-codes none of
  them; `RIG_SOURCE` names the script each set came from.
- Materials are **baked**. The procedural node graphs — wood grain, steel wear, edge
  highlights — were baked into one shared UV atlas per gun and shipped as three embedded
  2048×2048 JPEG images: base colour, ORM (occlusion / roughness / metallic) and
  tangent-space normal. Every material keeps its original name and reads those three maps;
  the ORM image is bound to both `metallicRoughnessTexture` and `occlusionTexture`.
- Ambient occlusion is contact-only (reach 0.06 m), because the game lights the rifle from a
  softbox surround.
- The only glTF extension used is `KHR_materials_clearcoat` (coat weight 0.35, coat
  roughness 0.18) for the stock lacquer, on three AK materials (`AK_Wood_Grip`,
  `AK_Wood_Handguard`, `AK_Wood_Stock`) and two Mosin materials
  (`MN_Wood_Handguard`, `MN_Wood_Stock`).
- No external URIs: every image is embedded in the binary chunk.
- The `.blend` files, the calibration reference photos under `ref/` and `ref/web/`, and
  every render are **not** part of this repository or of any published release.
- No manufacturer logos, trademarks or markings are reproduced.

## Inventory (measured from the shipped files)

| | ak47.glb | mosin-nagant.glb |
|---|---:|---:|
| bytes | 3,211,308 | 2,718,248 |
| triangles | 54,296 | 59,874 |
| primitives / with TEXCOORD_0 | 111 / 111 | 85 / 85 |
| materials | 11 | 9 |
| textures | 33 | 27 |
| embedded images | 3 × JPEG 2048×2048 | 3 × JPEG 2048×2048 |
| base colour / ORM / normal (bytes) | 507,623 / 691,600 / 157,790 | 370,482 / 523,418 / 114,567 |
| length (m) | 0.8813 | 1.2324 |

## Rebuild

`assets-sources/README.md` (not published) holds the exact rebuild commands, the audit
reports and the known pitfalls.
