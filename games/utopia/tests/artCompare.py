"""Compare two artCapture runs by ID. Writes the numerical report to stdout.
Outputs are observations, never the expected image for an automated test.
"""
import hashlib
import json
from pathlib import Path
import argparse

import numpy as np
from PIL import Image


def load(base):
    doc = json.loads((base / 'frames.json').read_text())
    rows = {s['id']: s for s in doc['rows']}
    assert len(rows) == len(doc['rows']) > 0
    return doc, rows


def img(base, key):
    return np.array(Image.open(base / (key + '.png')).convert('RGB'), dtype=np.int16)


def check_camera(a, b, check_subject=False):
    for field in ['id', 'size', 'weather', 'time', 'quality', 'lot', 'stage', 'room', 'lamp', 'worker', 'phase']:
        assert a.get(field) == b.get(field), (a['id'], field, a.get(field), b.get(field))
    if check_subject or a['id'].startswith(('lunch-', 'work-', 'neighbor-', 'ma-', 'shower-')):
        assert a.get('action')==b.get('action'), a['id']
        assert np.allclose(a.get('workerPose', 0), b.get('workerPose', 0), rtol=0, atol=1.e-6), a['id']
    for field in ['eye', 'rotation', 'projection', 't', 'u']:
        assert np.allclose(a.get(field, 0), b.get(field, 0), rtol=0, atol=1.e-6), (a['id'], field)


def exposure(sample):
    return dict(mean=sample.mean((0, 1)).round(3).tolist(),
                sigma=sample.std((0, 1)).round(3).tolist(),
                clipped=(sample >= 254).mean((0, 1)).round(5).tolist())


def light_level(frame, key):
    # Evaluate the sign rectangle independently from the bright doorway.
    h, w = frame.shape[:2]
    if key.startswith('rain-cafe-'):
        frame = frame[round(129*h/1080):round(295*h/1080), round(441*w/1920):round(1439*w/1920)]
    luminance = frame @ np.array([.2126, .7152, .0722])
    return dict(mean=round(float(luminance.mean()), 3), p99=round(float(np.percentile(luminance, 99)), 3),
                hot=int(np.count_nonzero(luminance>250)), pixels=int(luminance.size))


def check_lights(results):
    measured = {r['id']: r['proposedLight'] for r in results if 'proposedLight' in r}
    for place in ['cafe', 'counter', 'section', 'lounge', 'home', 'upstairs', 'shop']:
        off, on = [measured['rain-' + place + '-' + switch] for switch in ['off','on']]
        assert on['mean'] > off['mean'] + 4, (place, 'no change in night illumination')
        for reading in [off, on]:
            assert reading['hot'] / reading['pixels'] < .001, (place, reading)
        if place == 'cafe':
            assert off['p99'] < 100 and 150 < on['p99'] < 244, (place, off, on)


def compare(before, after, exact=False, lights=False):
    a, rows = load(before)
    b, proposed = load(after)
    assert (a['browser'], a['gpu']) == (b['browser'], b['gpu'])
    assert rows.keys() == proposed.keys()
    result = []
    for key, old in rows.items():
        new = proposed[key]
        check_camera(old, new, exact)
        src, dest = img(before, key), img(after, key)
        assert src.shape == dest.shape
        assert dest.std() > 5 and src.std() > 5, key + ' blank frame'
        d = np.abs(dest - src)
        mask = d.max(2)
        changed = mask > 0
        if exact:
            assert not changed.any(), (key, int(changed.sum()), int(mask.max()))
        row = dict(id=key, changed=int(changed.sum()), visible=int((mask >= 3).sum()),
                   p95=int(np.percentile(mask[changed], 95)) if changed.any() else 0,
                   max=int(mask.max()), mae=round(float(d.mean()), 5),
                   drawDelta=new.get('calls', 0) - old.get('calls', 0),
                   triangleDelta=new.get('triangles', 0) - old.get('triangles', 0),
                   before=hashlib.sha256(src.astype('uint8').tobytes()).hexdigest(),
                   after=hashlib.sha256(dest.astype('uint8').tobytes()).hexdigest())
        if key.startswith('rain-') and key.endswith(('-on','-off')):
            row.update(previousLight=light_level(src, key), proposedLight=light_level(dest, key))
        if key.endswith('-counter-brew') and dest.shape[:2] == (1080, 1920):
            # A clear strip in front of the cutting board, in 1080p pixels.
            row.update(reference=exposure(src[800:852, 135:599]), proposed=exposure(dest[800:852, 135:599]))
        result.append(row)
    if lights:
        check_lights(result)
    return dict(renderer=a['gpu'], browser=a['browser'], count=len(result),
                identical=sum(v['changed'] == 0 for v in result), results=result)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('before', type=Path)
    parser.add_argument('after', type=Path)
    parser.add_argument('--exact', action='store_true')
    parser.add_argument('--lights', action='store_true', help='Check night exposure in a light or lamps suite')
    args = parser.parse_args()
    print(json.dumps(compare(args.before, args.after, args.exact, args.lights), indent=2))
