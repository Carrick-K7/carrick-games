"""Rebuild Villa's own WOFF2 subsets offline. See TYPE.md for sources and hashes."""
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

VILLA = Path(__file__).resolve().parents[1]
FONTS = VILLA / 'public/fonts'


def repertoire():
    files = [VILLA / 'game.json', VILLA / 'index.html']
    for src in [VILLA / 'src', VILLA.parents[1] / 'packages/game-page/src']:
        files.extend(f for f in src.rglob('*') if f.suffix in {'.ts', '.css', '.html'})
    return {ord(c) for path in files for c in path.read_text(encoding='utf-8')}


def package(source, name, codes, axes=None):
    sc = source.suffix == '.ttc'
    font = TTFont(source, fontNumber=2 if sc else -1, recalcTimestamp=False)
    if sc:
        assert font['name'].getDebugName(1).endswith(' SC')
    if axes:
        instantiateVariableFont(font, axes, inplace=True)

    options = subset.Options()
    options.layout_features = ['kern', 'liga', 'clig', 'calt', 'mark', 'mkmk']
    options.name_IDs += [13, 14]
    options.hinting = not sc
    keep = subset.Subsetter(options=options)
    keep.populate(unicodes=codes)
    keep.subset(font)

    # Give the derived faces their own names. Preserve the original notices.
    family = 'Villa ' + name
    postscript = family.replace(' ', '')
    names = font['name']
    for key, value in {1: family, 3: postscript + '-1', 4: family, 6: postscript,
                       16: family, 25: postscript}.items():
        names.removeNames(nameID=key)
        names.setName(value, key, 3, 1, 0x409)
    if 'CFF ' in font:
        cff = font['CFF '].cff
        cff.fontNames[0] = postscript
        cff[0].FullName = cff[0].FamilyName = family
        for i, fd in enumerate(cff[0].FDArray):
            fd.FontName = f'{postscript}-{i}'
    font.flavor = 'woff2'
    dest = FONTS / (name.lower() + '.woff2')
    font.save(dest)
    print(dest.name, len(font.getBestCmap()), 'glyphs,', dest.stat().st_size, 'bytes')


if __name__ == '__main__':
    latin, noto = map(Path, sys.argv[1:])
    FONTS.mkdir(parents=True, exist_ok=True)
    text = repertoire()
    western = set(range(32, 127)) | set(range(160, 384)) | {u for u in text if 384 <= u < 0x3000}
    east = {u for u in text if u >= 0x2000} | {0x3000, 0x3001, 0x3002}
    package(latin / 'fraunces.ttf', 'Display', western, {'opsz': 32, 'wght': 600, 'SOFT': 40, 'WONK': 1})
    package(latin / 'dmsans.ttf', 'Sans', western, {'opsz': 14, 'wght': (400, 700)})
    package(latin / 'ibmplexmono.ttf', 'Mono', western)
    package(noto / 'NotoSerifCJK-Bold.ttc', 'Song', east)
    package(noto / 'NotoSansCJK-Regular.ttc', 'Hei', east)
