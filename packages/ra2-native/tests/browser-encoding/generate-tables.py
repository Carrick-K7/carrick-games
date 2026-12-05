"""Development-only generation of bounded Microsoft NLS data; Python stdlib only.
Run from repository root. Network is used only here, never by the runtime.
The source tables define canonical encodings AND best-fit mappings; inversion
alone cannot reproduce those. Output lives only in windowsEncoding.ts markers.
"""
import base64
import hashlib
import pathlib
import struct
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
TARGET = ROOT / 'src/windowsEncoding.ts'
BASE = 'https://www.unicode.org/Public/MAPPINGS/VENDORS/MICSFT/WindowsBestFit/'
PINS = {
    950: 'cf8c23389a42a226ea707f7ec32c665556d1fc3364db25bd765ce64d54eaee2a',
    936: 'e5070a2d6ad26619f5872ddbe64d3381c11620af5adbb04cda0f0abb1a91fdae',
    1252: '72ea23c939c5b26fae7aded0207b327e2f3902d7d3c168d7087f5cfc38ee76a9',
}

def parse(raw):
    rows = [s.split(';', 1)[0].split() for s in raw.decode('latin1').split('\n')]
    rows = [r for r in rows if r]
    mb, wc = {}, {}
    i = 0
    while i < len(rows):
        row = rows[i]; i += 1
        if row[0] in ('MBTABLE', 'WCTABLE'):
            dest = mb if row[0] == 'MBTABLE' else wc
            for r in rows[i:i + int(row[1])]:
                dest[int(r[0], 16)] = int(r[1], 16)
            i += int(row[1])
        elif row[0] == 'DBCSRANGE':
            for _ in range(int(row[1])):
                start, end = [int(v, 16) for v in rows[i]]; i += 1
                for lead in range(start, end + 1):
                    assert rows[i][0] == 'DBCSTABLE'
                    count = int(rows[i][1]); i += 1
                    for r in rows[i:i + count]:
                        mb[lead * 256 + int(r[0], 16)] = int(r[1], 16)
                    i += count
    return mb, wc

def encoded(values):
    s = base64.b64encode(struct.pack('<' + 'H' * len(values), *values)).decode('ascii')
    return '\n'.join('    ' + repr(s[i:i + 120]) + (' +' if i + 120 < len(s) else ',') for i in range(0, len(s), 120))

blocks = []
for page in (950, 936, 1252):
    url = BASE + f'bestfit{page}.txt'
    raw = urllib.request.urlopen(url, timeout=30).read()
    assert hashlib.sha256(raw).hexdigest() == PINS[page], 'Reference changed: review before updating pin'
    mb, wc = parse(raw)
    trails = [x for x in range(0x40, 0xff) if x != 0x7f and (page != 950 or x < 0x7f or x >= 0xa1)]
    keys = list(range(256)) + ([] if page == 1252 else [l * 256 + t for l in range(0x81, 0xff) for t in trails])
    assert all(k in keys for k in mb)
    dense = [mb.get(k, 0xffff) for k in keys]
    reverse = {}
    for k in keys:
        if k in mb and mb[k] not in reverse:
            reverse[mb[k]] = k
    # No implicit reverse entries may survive when the authoritative WCTABLE omits them.
    assert set(reverse) <= set(wc)
    changes = [(c, b) for c, b in sorted(wc.items()) if reverse.get(c) != b]
    digest = hashlib.sha256(raw).hexdigest()
    blocks += [f'  // {url}\n  // SHA-256 {digest}; {len(mb)} decode / {len(wc)} encode mappings; {len(changes)} canonical/best-fit overrides.',
               f'  {page}: [\n' + encoded(dense) + '\n' + encoded([x for pair in changes for x in pair]) + '\n  ],']
    print(page, digest, 'decode', len(mb), 'encode', len(wc), 'overrides', len(changes))
text = TARGET.read_text()
a = text.index('// BEGIN GENERATED WINDOWS TABLES')
b = text.index('// END GENERATED WINDOWS TABLES')
body = '// BEGIN GENERATED WINDOWS TABLES\nconst packedTables: Record<number, readonly [string, string]> = {\n' + '\n'.join(blocks) + '\n};\n'
TARGET.write_text(text[:a] + body + text[b:])
