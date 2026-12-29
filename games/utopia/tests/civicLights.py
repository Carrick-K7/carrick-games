"""Measure the two window rows in an unmodified 1080p civicLights capture."""
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image

# The window pairs sit on the same rear elevation. Ignore the edges,
# where the sky and adjacent lots can reflect into the glass.
UPPER = slice(119, 375)
LOBBY = slice(704, 960)
PANES = slice(706, 1214)


def frame(folder, key):
    with Image.open(folder / (key + '.png')) as photo:
        assert photo.size == (1920, 1080)
        rgb = np.asarray(photo.convert('RGB'), dtype=np.float32)
    return rgb[:, PANES] @ [.2126, .7152, .0722]


def measure(folder):
    doc = json.loads((folder / 'frames.json').read_text())
    poses = {row['id']: row for row in doc['rows']}
    assert len(poses) == len(doc['rows']) == 12
    for lot, kind in enumerate(('hospital', 'fire', 'police', 'school'), 64007):
        keys = [kind + '-' + s for s in ('off', 'on', 'restored')]
        for key in keys:
            row = poses[key]
            assert row['lot'] == lot and row['time'] == 1215 and row['weather'] == 3
            assert row['lamp'] == key.endswith('-on')
            for field in ('eye', 'rotation', 'projection'):
                np.testing.assert_allclose(row[field], poses[keys[0]][field], rtol=0, atol=1.e-6)
        off, on, restored = (frame(folder, key) for key in keys)
        lift = on[LOBBY] - off[LOBBY]
        leak = np.abs(on[UPPER] - off[UPPER])
        residual = max(np.abs(restored[r] - off[r]).mean() for r in (UPPER, LOBBY))
        # Allow sub-pixel raster variance. A circuit must light both panes,
        # not just a pinpoint such as a sign in front of the building.
        assert lift.mean() > 40 and (lift > 10).mean() > .80, kind
        assert leak.mean() < .2 and np.quantile(leak, .99) < 1.1 and residual < .2, kind
        print(f'{kind}: lobby {off[LOBBY].mean():.3f} -> {on[LOBBY].mean():.3f}, '
              f'lit {(lift > 10).mean():.2%}, upper max {leak.max():.3f}, restored MAE {residual:.3f}')


if __name__ == '__main__':
    assert len(sys.argv) >= 2, 'Pass one or more civicLights folders'
    for source in sys.argv[1:]:
        measure(Path(source))
