"""Original, closed exterior reliefs for the in-game prism sight.
Run in the same offline build123d environment as vmx.py. Output is an
intermediate Y-up artist mesh, for prism_normals.py in Blender only.
"""
import json
from pathlib import Path
import sys

from build123d import Axis, Circle, Pos, chamfer, extrude
from vmx import relief, silhouette


def panels(high):
    # A stepped shoulder in front view, a recessed trapezoid in side view.
    def shell(points, near, far, radius, edge):
        return relief(points, near, far, radius, edge, detail=high)

    yield "dark", "front", shell(silhouette([(15, -5), (20, 0), (18, 7), (13, 9)]),
                                 -47, 47, 2.1, 1.4)
    yield "metal", "side", shell([(-44, 6), (-39, 16), (-31, 33), (12, 36),
                                     (37, 28), (41, 14), (33, 6)], -15, 15, 4.1, 2)
    yield "mid", "side", shell([(-41, 9), (-27, 32), (2, 33), (22, 15),
                                   (33, 8)], -16.4, 16.4, 2.7, 1.3)
    for sign in (-1, 1):
        def patch(outline, start, end, radius, edge):
            return shell(outline, *sorted((sign * start, sign * end)), radius, edge)

        yield "black", "side", patch([(-32, 13), (-25, 26), (-9, 27),
                                       (5, 14)], 15.6, 17.6, 1.8, .83)
        yield "dark", "side", patch([(-35, -2), (-32, 9), (29, 9),
                                      (35, 4), (28, -2)], 16, 20, 2.6, 1.3)
        if high:
            yield "metal", "side", patch([(-28, 15), (-23, 23), (-13, 24),
                                           (-4, 15)], 17.1, 18.8, 1.8, .84)

    # Chamfered cosmetic lever resting on the left of the silhouette.
    yield "mid", "side", shell([(-22, 5), (-19, 11), (-6, 10), (9, 5),
                                   (30, 6), (31, 0), (8, -1), (-3, 3), (-19, -1)],
                                  19, 24, 1.5, .82)
    # The rim surrounds the existing lens. Neither cap covers its centre.
    guard = extrude(Circle(27) - Circle(22), amount=9)
    guard = chamfer(guard.faces().sort_by(Axis.Z)[-1].edges(), length=1.6)
    yield "metal", "front", Pos(0, 48, 59) * guard


def export(high):
    meshes = []
    for colour, plane, panel in panels(high):
        assert panel.is_valid
        p, f = panel.tessellate(tolerance=.22 if high else .48,
                                angular_tolerance=.94 if high else 1.25)
        coords = []
        for x, y, z in p:
            # Determinant +1, so the face order is the same on each side.
            point = (-z, y, x) if plane == "side" else (x, y, z)
            coords.append([round(v, 5) for v in point])
        meshes.append([colour, coords, f])
    return meshes


if __name__ == "__main__":
    output = Path(sys.argv[1])
    output.write_text(json.dumps([export(False), export(True)], separators=(",", ":")))
