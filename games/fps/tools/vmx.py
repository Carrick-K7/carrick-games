"""Exterior art for Carrick's fictional VMX. Off-line build123d 0.15 mesh pass.

The mesh inherits the game's arbitrary Y-up art space and palette. Only
visible skins are modelled. The pane, animation and reticle stay in game.

For an offline build set BUILD123D_PYTHON to the Python executable in the
build123d 0.15.0 environment (with NumPy), generate FPS_PRISM as described
in tools/props/README.md, then run from games/fps:

    sh tools/rebuild.sh addons
    node tools/compact.mjs --models
    node tools/resources.mjs
    node tests/attachments.test.mjs
    node tests/compact.test.mjs

All game and browser code consumes only the two packed asset archives.
"""
import json

import numpy as np

from build123d import Axis, Polygon, Pos, chamfer, extrude, fillet


def relief(outline, back, front, corner, bevel, *, detail):
    """Round profile corners, then break the front edge for grazing light."""
    skin = extrude(Polygon(*outline, align=None), amount=front - back, dir=(0, 0, 1))
    if corner and detail:
        skin = fillet(skin.edges().filter_by(Axis.Z), radius=corner)
    if bevel:
        skin = chamfer(skin.faces().sort_by(Axis.Z)[-1].edges(), length=bevel)
    assert skin.is_valid
    return Pos(0, 0, back) * skin


def silhouette(points):
    return points + [(-x, y) for x, y in reversed(points)]


def artwork(detail):
    # Top cover, horizontal shadow line, sculpted rear apron and its inlay.
    yield "ash", relief(silhouette([(20, -2), (27, 3), (27, 10)]),
                        -30.5, 28.5, 2.5, 1.25 if detail else 1.1, detail=detail)
    yield "slate", relief(silhouette([(24, 4), (29, 8), (27, 15), (20, 17.5)]),
                          -20.5, 29.5, 4.2, 1.3 if detail else 1.5, detail=detail)
    yield "ash", relief(silhouette([(21, 1.5), (27, 5), (27, 12), (19, 14.7)]),
                        29, 32, 2.8, .65 if detail else 1.1, detail=detail)
    yield "black", relief(silhouette([(12, 4), (15, 6.5), (15, 10), (11, 12)]),
                          31.6, 32.8, 2.5, .8 if detail else .52, detail=detail)
    # Side silhouette follows the existing clipped pane. Preserve the
    # open crown, short shoulders and uncluttered centre at either LOD.
    side = [(16, 10), (22, 10), (40.5, 28.5), (40.5, 55.5),
            (39, 59), (37, 58), (37, 31)]
    # A fillet here would collapse at the finest available vertex spacing.
    yield "oxide", relief(side, -20, -12, 0, .62, detail=detail)


def normals(triangles):
    return np.cross(triangles[:, 1] - triangles[:, 0], triangles[:, 2] - triangles[:, 0])


def meshes(detail):
    result = []
    for key, panel in artwork(detail):
        # build123d gives independent vertices per CAD face. This preserves
        # planar normals along each edge during the offline vertex AO pass.
        points, faces = panel.tessellate(tolerance=.25, angular_tolerance=1.0)
        points = [[round(v, 4) for v in p] for p in points]
        # Check winding after mesh.mjs packs the two vertex grids.
        triangles = np.asarray(points)[faces]
        grid = (8192 if detail else 4096) / 1000
        packed = np.floor(triangles * grid + .5)
        if np.any((normals(triangles) * normals(packed)).sum(axis=1) <= 0):
            raise ValueError(f"{key} contains collapsed or flipped faces")
        result.append((key, points, faces))
    return result


if __name__ == "__main__":
    print(json.dumps([meshes(False), meshes(True)], separators=(",", ":")))
