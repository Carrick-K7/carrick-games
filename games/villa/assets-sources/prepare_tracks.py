"""Derive Villa's metre-based routes from the public-domain plans in ESTATE.md.

Pass the directory containing north.svg and shanghai.svg. These are filled
outlines. Retain one edge of each and omit the cross-strokes closing the fill.
"""
import argparse
import hashlib
import math
import re
import xml.etree.ElementTree as ET
from collections import deque
from pathlib import Path


def points(path, path_id, digest):
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError(f"Unexpected revision of {path}. Check the source in ESTATE.md.")
    node = next(el for el in ET.fromstring(raw).iter() if el.get("id") == path_id)
    tokens = deque(re.findall(r"[MmLClc]|-?\d+(?:\.\d+)?", node.get("d").split(" z")[0]))
    p, line = 0j, []

    def xy():
        pair = complex(float(tokens.popleft()), float(tokens.popleft()))
        return pair + p if cmd.islower() else pair

    while tokens:
        if tokens[0].isalpha():
            cmd = tokens.popleft()
        if cmd in "MmLl":
            p = xy()
            line.append(p)
            cmd = "l" if cmd.islower() else "L"
        elif cmd in "cC":
            q, r, v = xy(), xy(), xy()
            for i in range(1, 21):
                u = i / 20
                line.append((1-u)**3*p + 3*(1-u)**2*u*q + 3*(1-u)*u*u*r + u**3*v)
            p = v
        else:
            raise ValueError(cmd)
    return line


def simplify(line, tolerance):
    """Ramer–Douglas–Peucker on a planar polyline."""
    if len(line) < 3:
        return line
    a, b = line[0], line[-1]
    v = b - a

    def distance(p):
        t = max(0, min(1, ((p-a)/v).real)) if v else 0
        return abs(p - a - v*t)

    k = max(range(1, len(line)-1), key=lambda i: distance(line[i]))
    if distance(line[k]) < tolerance:
        return [a, b]
    return simplify(line[:k+1], tolerance)[:-1] + simplify(line[k:], tolerance)


def write(name, line, metres, start):
    line = line[start:] + line[:start] + [line[start]]
    length = sum(abs(p-q) for p, q in zip(line, line[1:]))
    rotation = complex(math.cos(math.pi), math.sin(math.pi))
    centred = [(p-line[0])*rotation*metres/length for p in line]
    seq = [f"[{p.real:.2f},{p.imag:.2f}]" for p in simplify(centred, .55)[:-1]]
    rows = [",".join(seq[i:i+8]) for i in range(0, len(seq), 8)]
    output = Path(__file__).resolve().parents[1] / "src"
    (output / (name + ".json")).write_text("[\n" + ",\n".join(rows) + "\n]\n", encoding="ascii")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    source = parser.parse_args().source
    north = points(source / "north.svg", "path3929",
                   "39b342e8450332da9866c29fdfa63c260561ae7a045e274830a0e7e7fdfddf3d")
    shanghai = points(source / "shanghai.svg", "path3524-7",
                      "fbbd92d92394b7ae86e3c9e667d5bb52d7cfb649a16cbf4606f7531e8db27a21")
    write("villaNordschleife", north[1110:6555], 20832, 4420)
    write("villaShanghai", shanghai[:-1], 5451, 0)
