"""Original meandering corallite ridges. Generate offline with NumPy.
Usage: python3 tools/bake_ridges.py <output.json> [--sample <image.png>]
No reference photos, sampled images, canvas imports or online assets.
"""
import argparse
import json
from pathlib import Path

import numpy as np


def grow():
    # Semi-implicit Fourier integration of the Swift–Hohenberg equation.
    # Preferred wavelength 11.72 texels. Starting from an isotropic field
    # keeps the interior free of a meridian or a repeated lattice axis.
    n = 192
    k = np.fft.fftfreq(n) * 11.72
    op = (1 - (k[:, None] ** 2 + k[None, :] ** 2)) ** 2
    field = np.random.Generator(np.random.PCG64(147219)).uniform(-.31, .31, (n, n))
    for _ in range(182):
        field = np.fft.ifft2(np.fft.fft2(field + .587 * field * (.367 - field**2))
                             / (1 + .587 * op)).real
    return np.uint8(np.rint(np.clip(.5 + field * .719, 0, 1) * 255))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--sample", type=Path)
    args = parser.parse_args()
    value = grow()
    data = [row.tobytes().hex() for row in value]
    args.output.write_text(json.dumps(data, indent=1) + "\n")
    if args.sample:
        from PIL import Image
        Image.fromarray(value).save(args.sample)
