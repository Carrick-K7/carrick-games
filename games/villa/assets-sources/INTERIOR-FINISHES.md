# Villa interior finish swatches

[`VILLA_INTERIOR_SWATCHES`](../src/villaInteriorSwatchData.ts) exports three **release-local relative WebP paths** (`assets/swatches/{oak,limestone,plaster}.webp`) paired with SHA-256/dimension receipts in `VILLA_INTERIOR_SWATCH_META`, resolved per instance via `assetUrl`. The oak is one photographed board face; the stone is real fine **terrazzo**, not a mineralogically identified limestone slab. All three are color maps only; the three matching normal maps further down are **derived from these color maps**, not photographed or scanned. Edges, bevels, grout, plank lengths, roughness, light and shadows belong to the scene, not these images.

| Key / finish | Decoded pixels | One repeat (U × V, metres) | WebP bytes | Target / fallback sRGB | Actual decoded mean R, G, B (0–255) |
| --- | ---: | --- | ---: | --- | --- |
| `oak` — pale sawn oak face | 1024 × 256 | **1.80 × 0.18**, grain along **U** | 57,026 | `#c3a989` | 194.89, 169.18, 137.08 |
| `limestone` — warm ivory terrazzo | 1024 × 1024 | **1.00 × 1.00** | 211,154 | `#cfc3ac` | 207.01, 195.27, 171.97 |
| `plaster` — warm chalk-colored mineral finish | 512 × 512 | **1.00 × 1.00** | 49,162 | `#ded5c6` | 222.18, 213.16, 197.97 |

**388,644 compressed image bytes** in `games/villa/public/assets/swatches/` (six files, `assets/swatches/*.webp`), keeping binary media out of `entry.js` so initial script parse/compile stays lean. One upload of each as RGBA8 uses 7,667,712 bytes at the base level; complete mip pyramids use **10,223,624 bytes (~9.75 MiB)**. This is an allocation estimate, not measured VRAM; it excludes drivers, staging/CPU images and other textures. There is no linen, alpha or remote third-party runtime dependency; the second map set is the derived normal trio below, and it is charged to the same two budgets.

Use `THREE.SRGBColorSpace` for the color maps, `THREE.NoColorSpace` for the normal maps, repeat wrapping and mipmapping. Fill a fallback with the tabulated **target** (rounded mean of the decoded image); after decoding, white is the neutral material multiplier, **not** that fallback color again. For a boarded floor or shelf, U is the stock length regardless of its world direction. A stable per-board UV phase is fine; end grain is a different cut. Sample all plaster in wall-local metres, not normalized to each entire wall. Keep decoded textures and their lifetime per owning game instance.

## Source rights and input pins

Checked 2026-11-22. Poly Haven explicitly releases its individual texture assets under [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/), including commercial use, modification and redistribution ([supplier license](https://polyhaven.com/license)). That dedication does **not** cover the website's sample renders or UI previews. We used only the individually linked **Diffuse JPEG** maps. No scene, HDRI, site graphic, material ball or layout is in the library. The [API terms](https://polyhaven.com/our-api) are separate from the asset license; neither Villa nor the offline recipe calls the API. Supplier lengths/MD5 were checked against the actual downloads; source and output SHA-256 were computed independently.

| Individual asset / artist | Supplier material and file records | Original JPEG (RGB) | Bytes | Supplier MD5; source SHA-256 |
| --- | --- | --- | ---: | --- |
| [Oak Wood Planks](https://polyhaven.com/a/oak_wood_planks) — **Dimitrios Savva** | [Scale/credit](https://api.polyhaven.com/info/oak_wood_planks) · [inventory](https://api.polyhaven.com/files/oak_wood_planks) | [oak_wood_planks_diff_4k.jpg](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/oak_wood_planks/oak_wood_planks_diff_4k.jpg), 4096², tagged sRGB | 10,094,919 | `afdebae04b31a4f77ca878d9c8292daa`; `aadbd93033fdfd15d875e85ce7da3558a8375ea282e55d6c3a3dd4ce5272f483` |
| [Terrazzo Tiles](https://polyhaven.com/a/terrazzo_tiles) — **Amal Kumar** | [Scale/credit](https://api.polyhaven.com/info/terrazzo_tiles) · [inventory](https://api.polyhaven.com/files/terrazzo_tiles) | [terrazzo_tiles_diff_2k.jpg](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/terrazzo_tiles/terrazzo_tiles_diff_2k.jpg), 2048² | 4,554,044 | `b4bfb01525c22e611d9a0651f372ae91`; `26cc390c19e468de03fc9699198398590a7adc1ddd4972e6d6fb65d76403bb66` |
| [White Plaster 02](https://polyhaven.com/a/white_plaster_02) — **Rob Tuytel** | [Scale/credit](https://api.polyhaven.com/info/white_plaster_02) · [inventory](https://api.polyhaven.com/files/white_plaster_02) | [white_plaster_02_diff_1k.jpg](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/white_plaster_02/white_plaster_02_diff_1k.jpg), 1024² | 527,219 | `7b10c2686bcfd76d1f309a20fd06b57e`; `a1ebbe091bd1ae93d2abd5de8d69f9003a8d0ee6532bcf9a87c2492c97051f23` |

The stone and plaster JPEGs have no embedded ICC profile; their diffuse color bytes are interpreted as sRGB. Grades and the table's measured means are in display-encoded sRGB (Pillow/libwebp decode), not linear-light averages or reflectance measurements. A separate FFmpeg 7.0.2 decode yielded complete RGB frames of the same dimensions; decoder YUV-to-RGB rounding can shift the channel means by ~1–2 levels. The opaque WebPs have no ICC/EXIF metadata.

## What was sampled

- **Oak:** the supplier scan spans 1.20 × 1.20 m and contains several varnished boards. Take **only** the longitudinal face in `[0,4096) × [15,315)` (origin upper left). The first plank joint below it is near y=334. This uninterrupted strip has actual open oak grain, two small eyes and fine pores; no joint, cedar, repeating deck, or end-grain photograph. The source is already periodic in U. Lanczos-resize to 1024 × 288 and join a 32-pixel transverse overlap along a minimum-color-difference path. The crop covers ~88 mm of the original board's width (~78 mm after overlap). **1.80 × 0.18 m is the authored wide-stock mapping**, not a claim the source board was that size. Chroma ×0.64, contrast ×1.15, grade to pale oak; WebP quality 91. The supplier identifies oak, not a particular European species or finish chemistry; its asset page records the public Wood Works Vault unlock.
- **Stone:** the 2 × 2 m photograph contains eight 250 mm terrazzo tiles per axis. The actual chips are useful; the grout is not. From **25 distinct** tile interiors take 224² native pixels apiece, leaving a 16-pixel guard from each nominal grid edge. Normalize each crop to the same warm binder color, retaining the real chip shapes and local color variation (chroma ×0.52, contrast ×0.43). Stitch a 5 × 5 field at 205-pixel pitch with 19-pixel overlapping, minimum-error cuts, including both wrap edges. At the supplier's pitch the resulting 1025² field spans 1.001 m per side. Resample to 1024² for the 1 m repeat. A 3–8 texel chip reads as ~3–8 mm; no repeated photo-grid underneath the physical floor bond. WebP quality 88. `limestone` is the renderer key: this is a pale terrazzo finish, **not** quarried limestone, veined travertine or a scan of a particular honing process.
- **Plaster:** use the **whole** seamless 1 × 1 m sample without a crop. Retain small trowelled changes in density and fineness rather than adding paint noise. Lanczos-resize to 512², reduce chroma to 0.30 and contrast to 0.76, center on warm chalk; WebP quality 90. Bare plaster is the documented source. Lime content/composition and gloss were not measured.

## Derived tangent-space normal maps

`VILLA_INTERIOR_SWATCH_NORMALS` exports the three matching **normal maps** (`assets/swatches/{oak,limestone,plaster}-normal.webp`) with receipts in `VILLA_INTERIOR_NORMAL_SWATCH_META`. They are **synthesised from the color swatches above**: no photographed or scanned normal map, no depth sensor, no external asset and no network access is involved. They approximate the micro-relief those finishes would show, and their amplitude is authored, not measured.

The [recipe](prepare_interior_normals.py) takes the committed color WebP as its only input:

1. Decode the swatch to RGB and convert sRGB to linear.
2. Build a height field: linear luminance, plus the color separation (`max-min` of the linear channels) weighted in, because the terrazzo aggregate is separated mostly in chroma, not in luminance.
3. Reduce it to the normal map's own resolution with an exact integer box average, so every normal texel sits over the albedo texels it came from.
4. Band-pass it with two periodic Gaussians, a fine and a coarse radius, both given in millimetres of real surface. Structure finer than the fine radius (paint tooth, compression noise) and coarser than the coarse radius (the board tone, the binder tone, the wall tone) is dropped; what survives is the relief a viewer would actually read.
5. Differentiate with wrap-around central differences, scale the slope so the 98th percentile reaches a 24 degree tangent-space slope, then clamp the tail so no texel folds back.
6. Encode the tangent-space normal (R = U, G = V, B = up) and write a lossy WebP.

Every step is periodic, so each normal map tiles exactly like its color swatch: the measured wrap step is at or below the ordinary neighbour step.

| Key / finish | Normal map pixels | One repeat (U x V, metres) | WebP bytes | Slope p50 / p98 (tan) | Decoded vs. intended normal |
| --- | ---: | --- | ---: | --- | --- |
| `oak` - open sawn grain | 512 x 128 | **1.80 x 0.18** | 22,448 | 0.136 / 0.450 | 2.36 deg mean, 14.91 deg max |
| `limestone` - fine terrazzo aggregate | 512 x 512 | **1.00 x 1.00** | 46,610 | 0.183 / 0.450 | 1.01 deg mean, 6.46 deg max |
| `plaster` - trowelled limewash | 128 x 128 | **1.00 x 1.00** | 2,244 | 0.158 / 0.450 | 0.77 deg mean, 3.25 deg max |

The decoded error is the difference between the normal this recipe encodes and the one the lossy WebP decoder returns; WebP's 4:2:0 chroma subsampling is the main cause, and it costs a little direction accuracy on the steepest texels.

`ROOM_NORMAL_SCALE` in `villaInteriorSurfaces.ts` sets how much of that relief a room shows: oak 1.8 (open pore, deep grain), terrazzo 0.9 (polished, nearly flat), plaster 0.7 (a millimetre of limewash over a trowelled substrate). The maps are **not** bound on a software rasterizer. `villaScene.ts` passes `normals: !this.lowSpec`, so on the software path the normal textures are never created, never uploaded and never sampled, and the room shader is the exact pre-normal program without a normal-map branch.

## Offline reproduction and verification

Save the three **original JPEG links above**, with their unchanged basenames, in an input directory outside the checkout. The [offline recipe](prepare_interior_swatches.py) checks the input lengths, SHA-256 and JPEG dimensions before sampling. It decodes its results, reports measured channel means, checks compressed and GPU budgets, and compares the generated module byte-for-byte by default. There is no network option, dependency install, app build or deployment step.

```sh
# From repository root, using an existing authoring environment with Pillow.
python3 -B games/villa/assets-sources/prepare_interior_swatches.py /path/to/originals
# To deliberately regenerate instead, append --write.

# The narrow format/receipt check needs no original JPEGs or Pillow.
npm run test:unit -- games/villa/tests/villaInteriorSwatchData.test.ts

# The derived normal maps need only the committed color swatches in this repository.
py -3 -B games/villa/assets-sources/prepare_interior_normals.py
# To deliberately regenerate the normal maps and their receipts, append --write.
```

Byte-identical regeneration of the color maps verified with **Python 3.14.4, Pillow 13.0.0, libjpeg-turbo 3.2.0 and libwebp 1.6.0** (lossy, method 6); the normal maps were regenerated with **Python 3.14.2, Pillow 12.1.1 and numpy 2.4.3** (lossy, method 6, quality 95). Use the same decoder/encoder build for a byte comparison. The [format test](../tests/villaInteriorSwatchData.test.ts) checks the embedded RIFF lengths, opaque VP8 keyframe headers, dimensions, independent receipts and combined budgets; the Python run performs the actual RGB decode. These checks do not certify runtime UVs, lighting, room integration or physical-device performance.

| Final payload | SHA-256 |
| --- | --- |
| `oak` WebP | `bf1585a9edfd8d07a3df407024215bb218f25564b4dc8f84c3c216ae43d167f0` |
| `limestone` WebP | `cbac978178962179223603a970745ec9360079edfb7fc35d4eba1930cae8da83` |
| `plaster` WebP | `077b5bfd752ff332b2ee737435b4bf6c21d88380e2fe3c288ee4cfd8b017ae41` |
| `oak` normal WebP | `d78211265b73df03783a9ee43b7f603e41ed1a65485d1acddaec3505a32b8ede` |
| `limestone` normal WebP | `d72bb1181895aed61bdae9bd08bc4db12c68268a70d030bafd3fb1d24ba04ca3` |
| `plaster` normal WebP | `41d38c5b62da0f2932dfaf891f60ce467ad21b47718d2d5aeb698d6e62dba1bb` |
| [Data module](../src/villaInteriorSwatchData.ts) | `81c4550cfa889604308cbb7e8e8b2183ef2eedfa22c5fb55f8784b082d31ff1d` |
