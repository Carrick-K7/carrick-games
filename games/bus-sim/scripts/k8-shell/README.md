# K8 GLB shell (0.8.2: opt-in via `?shell=glb`)

The high/ultra bus skin is a Blender 5.2 shell exported as `k8-shell.glb` (25,974 triangles).
Since 0.8.2 the game never mounts it by default: the procedural Three.js bus is the default at
every quality tier. `?shell=glb` (also `on` / `1`) is the only opt-in and still only mounts at
high/ultra; low/medium never request the GLB. The shell was built by MiniMax M4 in
`/root/bus-shell-trial` on 2026-12-05 and accepted by 大肥鱼 at 80% similarity against
`/root/bus-ref/k8-ck6100lgev2/22lu_3-4_front.jpg`.

## Artifact

| file | bytes | sha256 |
|---|---:|---|
| `public/shell/k8-shell.glb` | 673,512 | `697706ac2af556bfa02e07b495648dc8fc44bfb26038064f991fb8431bc7d0d3` |
| `k8_shell.py` | 73,676 | `e929b23c01a38a5abd7a6a309967a9f6e6923a0a7c0041ccea7abe82650b8541` |
| `k8_render.py` | 10,033 | `e6ff1aceb9d639371a616c692088094cb4a30e3796e5a63b37104bb2ba735199` |

Nodes: `body_shell`, `glass`, `dark_parts`, `door_leaves`.
Body envelope: 10.49 × 2.50 × 3.20 m; with mirrors 3.06 m (reported separately).
Blender source (`.blend`) is deliberately **not** committed; the Python generator above is the
source of record and reproduces the GLB on the ROG machine.

## Rebuild on the ROG machine (Blender is not installed on this host)

```bash
# Windows, from the folder that has k8_shell.py / k8_render.py and the two reference photos
"D:\Program Files\Blender Foundation\Blender 5.2\blender.exe" -b --factory-startup --python k8_shell.py
"D:\Program Files\Blender Foundation\Blender 5.2\blender.exe" -b --factory-startup --python k8_render.py
```

Transfer the scripts with base64 + `certutil -decode` and compare sha256 on both sides; `more >`
corrupts the source (CRLF). Blender 5.2 uses the `BLENDER_EEVEE` engine id.

## Integration contract

- Default: the procedural `buildK8Bus` path at every tier. `?shell=glb` (also `on`/`1`) is
  the only opt-in and still only mounts at high/ultra; absent/unknown values are procedural,
  as are `off`/`0`/`procedural`.
- A failed load rebuilds the accepted procedural bus; it must not keep the shell-layout
  stand-in or block the loading mask.
- The GLB is authored +Y forward in Blender; the exporter makes that -Z, so the game rotates
  the shell 180° about Y. Doors are authored on Blender +X, which lands on the game's -X
  (the vehicle's right / kerb side where the stop platform is).
- The merged `door_leaves` mesh is split into four leaves and re-hinged at the shell openings
  (front centre 1.60 m, middle -0.75 m, 72° inward swing).
- The audit measures the `body_shell` node, never the whole scene; mirror width is separate.
