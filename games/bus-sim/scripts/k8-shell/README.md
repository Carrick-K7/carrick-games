# K8 GLB shell (0.9.0 Phase 2-7: default skin at high/ultra)

The high/ultra bus skin is a Blender 5.2 shell exported as `k8-shell.glb` (9,076 triangles).
Since 0.9.0 (Phase 2-7, 2026-12-06) the game mounts it by default at high and ultra; low and
medium never request the GLB. `?shell=off` (also `0` / `procedural`) is the only opt-out and
keeps the procedural Three.js bus at every tier.

The generator was rewritten for this release: 3150 mm body, 9° approach/departure lower edge,
door positions and trunk livery aligned with the procedural bus, and every door leaf carries an
inner glass pane so the cabin stays visible through the doors. The 0.8.2 shell (25,974
triangles, 3.20 m, 673,512 B, accepted by 大肥鱼 at 80% similarity against
`/root/bus-ref/k8-ck6100lgev2/22lu_3-4_front.jpg`) is replaced; design acceptance of the redone
shell by 大肥鱼 is still open.

## Artifact

| file | bytes | sha256 |
|---|---:|---|
| `public/shell/k8-shell.glb` | 241,800 | `f980e2b62f83297cb55103609fd50019a9835fa8d4a666a6b2999248a6a097f9` |
| `k8_shell.py` | 52,100 | `141c045a8e79c3ff6f25907d622d4d24ffc683edec3f6ac5fe301d48fbcab585` |
| `k8_render.py` | 10,030 | `e6ff1aceb9d639371a616c692088094cb4a30e3796e5a63b37104bb2ba735199` |

The byte counts and hashes are the bytes **as stored in git** (LF). A Windows working copy that
checks the scripts out with CRLF endings hashes differently, so `tests/k8-shell-sums.test.ts`
normalises CRLF to LF for the two `.py` files and hashes the GLB raw; that test is the gate that
keeps this table, the source and published checksum files and the files in the tree in agreement.

The generator also writes `k8-shell.glb` next to itself (not committed); the published copy is
`public/shell/k8-shell.glb`, and `public/shell/SHA256SUMS.txt` records its hash.

Nodes and triangles: `body_shell` 7,588, `glass` 102, `dark_parts` 1,226, `door_leaves` 160.
Body envelope: 10.49 × 2.50 × 3.15 m; with mirrors 3.35 m (reported separately).
Doors (kerb side, vehicle frame): front 1.10 m wide centred at 4.15 m, middle 1.35 m wide
centred at −0.70 m. Approach 9.074°, departure 9.054°, ground clearance 0.24 m, 86 stations,
no warnings.
Blender source (`.blend`) is deliberately **not** committed; the Python generator above is the
source of record and reproduces the GLB.

The 0.11.0 rows recorded the Windows working copies (53,256 / 10,328 B, `3356da8e…` /
`9ac5a27f…`), which no LF checkout — CI included — can reproduce; 0.11.1 records the tree
bytes above. The 0.8.2 `k8_render.py` row (10,033 B, `e6ff1ace…`) already carried the hash of
those bytes with a stale byte count.

## Rebuild

Blender 5.2 LTS is installed on the Windows dev machine
(`D:\Program Files\Blender Foundation\Blender 5.2\blender.exe`); the Linux build host does not
need Blender.

```powershell
# from this folder
& 'D:\Program Files\Blender Foundation\Blender 5.2\blender.exe' -b --factory-startup --python k8_shell.py
& 'D:\Program Files\Blender Foundation\Blender 5.2\blender.exe' -b --factory-startup --python k8_render.py
```

`k8_shell.py` writes `k8-shell.glb` and prints a `K8_SHELL_REPORT` line (triangle counts,
envelope, doors, angles, warnings). Copy the GLB to `../../public/shell/` and update
`../../public/shell/SHA256SUMS.txt`. Blender 5.2 uses the `BLENDER_EEVEE` engine id. Moving the
scripts to another machine needs base64 + `certutil -decode`; `more >` corrupts the source (CRLF).

## Integration contract

- Default: the GLB shell at high/ultra. `?shell=off` (also `0`/`procedural`) keeps the procedural
  `buildK8Bus` path at every tier; absent or unknown values take the default.
- low/medium never request the GLB, and a cold start never waits for it. A failed load keeps the
  procedural bus (it is complete on its own, with the same door positions), records
  `shellState().error` and warns; it never blocks the loading mask.
- The GLB is authored +Y forward in Blender; the exporter makes that -Z, so the game rotates
  the shell 180° about Y. Doors are authored on Blender +X, which lands on the game's -X
  (the vehicle's right / kerb side where the stop platform is).
- The merged `door_leaves` mesh is split into four leaves by triangle centre and re-hinged at the
  shell openings (front centre 4.15 m, middle −0.70 m in the vehicle frame, 72° inward swing,
  hinge plane at 1.24 m).
- Materials are merged by class into shared materials: one double-sided vertex-colour paint mesh
  (`body_shell` + `dark_parts`), one transparent glass mesh (`glass` + `mirror_glass`, opacity
  0.5, double-sided, `forceSinglePass`) and one RGBA vertex-colour mesh per door leaf. Draw
  units match the procedural bus: 1 paint + 1 glass + 4 leaves.
- The audit measures the `body_shell` node, never the whole scene; mirror width is separate.
  `modelAudit().doors` keeps reporting the procedural envelope (4.15 / −0.70 m) and
  `modelAudit().shell` adds the shell measurements.
