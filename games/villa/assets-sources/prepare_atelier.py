"""Offline three-channel authoring, using only the pinned local source files.

Run with the build123d Python environment. The default is a byte check.
Every cut, overlap and resize acts on all channels of the same surface.
"""
import argparse
import io
import json
from hashlib import sha256
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

HERE = Path(__file__).resolve().parent
DEST = HERE.parent / "public" / "assets" / "atelier"
DATA = HERE.parent / "src" / "villaFinishData.ts"
SOURCES = {
    "oak_wood_planks": (
        "aadbd93033fdfd15d875e85ce7da3558a8375ea282e55d6c3a3dd4ce5272f483",
        "fa16cba89c558836fa166f12a7e54df856de475e5e76fa157ed2d33cec4658a0",
        "c9d5e2e5e53a2b977ffe1421e07fb1bb6936101094ca591c3fa723d440bc54f8",
    ),
    "terrazzo_tiles": (
        "e359b1f4e0113eb882561a181558d28d7b631e2991d951fe4e9d5883c5daf12f",
        "ef72dc5bb10c65f259cb16217379757253d6ffb9a8ba35cca795fcc49678ac3e",
        "30f272af9ce816dffe921bfe6e160cf2ca9ae1a96a07a05aa9a7b2507651b4d1",
    ),
}


def image(path, expected):
    raw = path.read_bytes()
    if sha256(raw).hexdigest() != expected:
        raise ValueError(f"Source digest changed: {path.name}")
    return Image.open(io.BytesIO(raw)).convert("RGB")


def scans(path, name):
    return [image(path / f"{name}_{part}_4k.jpg", digest)
            for part, digest in zip(["diff", "nor_gl", "arm"], SOURCES[name], strict=True)]


def join(patches, step):
    """Minimum-cost cut through the overlap. Include the cyclic last-to-first cut.
    Use one mask on the registered reflectance, slope and gloss arrays.
    """
    h, w, _ = patches[0].shape
    n = w - step
    outputs = []
    for i, patch in enumerate(patches):
        old, new = patches[i - 1][:, step:], patch[:, :n]
        cost = abs(old - new) @ np.array([.19, .47, .14, .15, .15, .12], np.float32)
        cost = gaussian_filter(cost, sigma=(.9, .9))
        distance = np.full(n, np.inf)
        distance[n // 2] = 0
        parent = np.zeros((h, n), dtype=np.int16)
        for y in range(h):
            d = np.stack([np.roll(distance, 1), distance, np.roll(distance, -1)])
            parent[y] = d.argmin(axis=0).astype(np.int16) - 1
            distance = cost[y] + d.min(axis=0)
            distance[:3] = distance[-3:] = np.inf
        cut = np.zeros((h, 1))
        x = n // 2
        for y in range(h - 1, -1, -1):
            cut[y] = x
            x += parent[y, x]
        alpha = np.clip((cut - np.arange(n)) / 3 + .5, 0, 1).astype(np.float32)
        result = patch[:, :step].copy()
        result[:, :n] = new + (old - new) * alpha[:, :, None]
        outputs.append(result)
    return np.concatenate(outputs, axis=1)


def finish_patch(layers, bounds, wood):
    rgb, normals, arm = [np.asarray(layer.crop(bounds), dtype=np.float32) for layer in layers]
    # Match-white the cuts to the same oil/binder without removing internal variation.
    colour = rgb - rgb.mean(axis=(0, 1))
    luma = colour @ np.array([.21, .72, .07], dtype=np.float32)
    if wood:
        pigment = np.array([188., 158., 121.], np.float32) + .84 * colour + .32 * luma[:, :, None]
        gloss = 102 + (arm[:, :, 1] - 110) * .86 + .22 * (241 - arm[:, :, 0])
        slope = 1.55
    else:
        pigment = np.array([208., 199., 182.], np.float32) + .31 * colour + .24 * luma[:, :, None]
        gloss = 98 + (arm[:, :, 1] - 72) * 2.1 + .35 * (253 - arm[:, :, 0])
        slope = 4.
    # B holds the authored finish roughness. Only XY are needed for a unit tangent normal.
    return np.dstack((pigment, (normals[:, :, :2] - 127.5) * slope + 128, np.clip(gloss, 61, 194)))


def timber(path):
    layers = scans(path, "oak_wood_planks")
    # Each strip stops short of photographed seams. The supplier's U is already cyclic.
    strips = [finish_patch(layers, (0, y, 4096, y + 300), True).transpose(1, 0, 2)
              for y in (15, 1273, 1924, 3481)]
    return join(strips, 256).transpose(1, 0, 2)


def aggregate(path):
    layers = scans(path, "terrazzo_tiles")
    rows = []
    for j in range(5):
        tiles = []
        for i in range(5):
            u = (i * 3 + j * 2 + 1) % 8 * 512 + 32
            v = (i * 2 + j * 3 + 2) % 8 * 512 + 32
            tiles.append(finish_patch(layers, (u, v, u + 448, v + 448), False))
        rows.append(join(tiles, 410).transpose(1, 0, 2))
    return join(rows, 410).transpose(1, 0, 2)


def lime(path):
    gray = np.asarray(Image.open(path).convert("L"), dtype=np.float32)
    if gray.shape != (2048, 2048) or not 25 < gray.std() < 32:
        raise ValueError("Use the verified 2K Material Maker export")
    # A carefully skimmed wall should not look damp. Float ridges register best
    # in roughness and raking relief. Only the fine lime has noticeable pigment.
    relief = (gray - gray.mean()) / 255
    fine = relief - gaussian_filter(relief, sigma=10, mode="wrap")
    wash = 22 * fine + 7 * relief
    nx = np.roll(relief, 1, 1) - np.roll(relief, -1, 1)
    ny = np.roll(relief, -1, 0) - np.roll(relief, 1, 0)
    return np.dstack((237 + wash, 231 + wash, 220 + wash, 128 + nx * 177,
                      128 + ny * 177, np.clip(213 - 65 * relief + 42 * fine, 179, 242)))


def encode(data, linear, dims):
    out = io.BytesIO()
    bitmap = Image.fromarray(np.clip(np.rint(data), 0, 255).astype(np.uint8))
    if bitmap.size != dims:
        bitmap = bitmap.resize(dims, Image.Resampling.LANCZOS)
    bitmap.save(out, "WEBP", lossless=linear, quality=95, method=6)
    raw = out.getvalue()
    decoded = np.asarray(Image.open(io.BytesIO(raw)), dtype=np.float32)
    if linear:
        assert np.array_equal(decoded, np.asarray(bitmap))
        assert np.max(np.linalg.norm(decoded[:, :, :2].mean(axis=(0, 1), dtype=np.float64) - 128)) < 3
    for axis in (0, 1):
        wrap = abs(decoded.take(0, axis) - decoded.take(-1, axis)).mean()
        interior = abs(np.diff(decoded, axis=axis)).mean()
        assert wrap < 2.6 * interior + 1, (axis, wrap, interior)
    return raw


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("scans", type=Path)
    parser.add_argument("profile", type=Path)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    assets = {}
    receipts = {}
    for key, make, dims, pitch in [
        ("oak", timber, (4096, 1024), (1.8, .72)),
        ("limestone", aggregate, (2048, 2048), (1., 1.)),
        ("plaster", lime, (2048, 2048), (1., 1.)),
    ]:
        values = make(args.profile if key == "plaster" else args.scans)
        face = receipts[key] = {"width": dims[0], "height": dims[1], "metres": pitch}
        for offset, channel in [(0, "colour"), (3, "relief")]:
            name = f"{key}-{channel}.webp"
            raw = encode(values[:, :, offset:offset+3], offset == 3, dims)
            face[channel] = {"path": "assets/atelier/" + name, "bytes": len(raw),
                             "sha256": sha256(raw).hexdigest()}
            assets[DEST / name] = raw
            print(name, len(raw), face[channel]["sha256"], flush=True)
    code = "// Generated by ../assets-sources/prepare_atelier.py. See ATELIER.md.\n"
    code += "export const VILLA_FINISH_DATA = " + json.dumps(receipts, indent=2) + " as const;\n"
    assets[DATA] = code.encode("utf-8")
    if args.write:
        DEST.mkdir(exist_ok=True)
    for path, raw in assets.items():
        if args.write:
            path.write_bytes(raw)
        elif raw != path.read_bytes():
            raise ValueError(f"Expected bytes differ: {path.name}")


if __name__ == "__main__":
    main()
