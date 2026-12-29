"""Two cast wheel faces. +Z outside, five lugs on a 108 mm pitch circle."""
from math import cos, sin, tau
from build123d import Axis, Cylinder, Polygon, Pos, Rot, extrude, fillet
from cad_mesh import write_part


def wheel(n):
    # Lip and web are a single part. Keep spoke roots broad and sweep
    # them forward; the outer edge cuts cleanly into the annular rim.
    ring = Cylinder(214, 36) - Cylinder(193, 50)
    body = Cylinder(76, 36)
    d, w, sweep = (28, 17, 20) if n == 5 else (19, 12, 31)
    profile = Polygon((51, -d), (200, sweep-w), (200, sweep+w), (51, d), align=None)
    web = Pos(Z=-18) * extrude(profile, amount=36)
    for i in range(n):
        body += Rot(Z=(i+.21)*360/n) * web
    body += ring
    corners = [e for e in body.edges().filter_by(Axis.Z)
               if 74 < (e.center().X**2+e.center().Y**2)**.5 < 195]
    assert len(corners) == n*4, len(corners)
    body = fillet(corners, 8 if n == 5 else 6)
    body = fillet(body.edges().filter_by_position(Axis.Z, 17.9, 18.1), 4)
    body -= Cylinder(31, 52)
    body -= Pos(Z=18) * Cylinder(34, 12)
    for i in range(5):
        x, y = 54*cos(tau*i/5), 54*sin(tau*i/5)
        body -= Pos(x, y, 0) * Cylinder(8.25, 50)
        body -= Pos(x, y, 18) * Cylinder(14, 26)
    return Pos(Z=18) * body


if __name__ == '__main__':
    for name, n in [('forged', 5), ('windmill', 8)]:
        for ending in ('', 'Far'):
            write_part(name + ending, wheel(n))
