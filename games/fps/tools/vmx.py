"""Exterior art for Carrick's fictional VMX. Off-line build123d 0.15 mesh pass.

The mesh inherits the game's arbitrary Y-up art space and palette. Only
visible skins are modelled. The pane, animation and reticle stay in game.

For an offline build generate FPS_VMX and FPS_PRISM with build123d 0.15.0
and Blender as described in tools/props/README.md. Then run from games/fps:

    sh tools/rebuild.sh addons
    node tools/compact.mjs --models
    node tools/resources.mjs
    node tests/attachments.test.mjs
    node tests/compact.test.mjs

All game and browser code consumes only the two packed asset archives.
"""
import json
from pathlib import Path
import sys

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


def ear(detail):
    """Rounded transition under the open crown. Do not move the glass edge."""
    outline = [(16, 10), (22.2, 10), (40.6, 28.4), (40.6, 58.65),
               (37, 58.65), (37, 31)]
    body = extrude(Polygon(*outline, align=None), amount=8, dir=(0, 0, 1))
    corners = body.edges().filter_by(Axis.Z)
    body = fillet([e for e in corners if 25 < e.center().Y < 35],
                  radius=4.6 if detail else 4.0)
    if detail:
        tips = [e for e in body.edges().filter_by(Axis.Z) if e.center().Y > 55]
        body = fillet(tips, radius=1.46)
    body = chamfer(body.faces().sort_by(Axis.Z)[-1].edges(),
                   length=.66 if detail else .73)
    assert body.is_valid
    return Pos(0, 0, -20) * body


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
    yield "oxide", ear(detail)


def meshes(detail):
    for key, panel in artwork(detail):
        points, faces = panel.tessellate(tolerance=.18,
                                         angular_tolerance=.79 if detail else 1.32)
        yield key, [[round(v, 6) for v in p] for p in points], faces


if __name__ == "__main__":
    raw = [list(meshes(d)) for d in (False, True)]
    Path(sys.argv[1]).write_text(json.dumps(raw, separators=(",", ":")), encoding="utf-8")
