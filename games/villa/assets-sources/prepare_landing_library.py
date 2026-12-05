"""Offline woodcut jackets, lettered spines and shelf tickets. No downloaded source art.

python3 games/villa/assets-sources/prepare_landing_library.py [--check] [--preview /tmp/press.png]
Reproduced with Python 3.14, Cairo 1.18.4, FreeType 2.14.2, zlib 1.3.1, and the pinned Debian fonts-wqy-zenhei 0.9.45 font.
Only finished lettering is rasterized; no font file or general-purpose glyph atlas is distributed.
WenQuanYi Zen Hei: Qianqian Fang & WenQuanYi Project Board 2007–2009 and contributors,
GPL-2 with Font embedding exception, M+ FONTS License. Illustrations and edition designs original.
"""
import argparse, ast, base64, ctypes as C, ctypes.util, hashlib, math, re, sys, textwrap, zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'src/villaLandingLibraryAtlasData.ts'
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--font', type=Path, default=Path('/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'))
parser.add_argument('--preview', type=Path)
parser.add_argument('--check', action='store_true')
args = parser.parse_args()
if hashlib.sha256(args.font.read_bytes()).hexdigest() != '79c18ebe7b811951e8311bad7103ebeae8c337ed9988ea69e8a78a66cfe029b9':
    raise SystemExit('The press requires the specified WenQuanYi Zen Hei 0.9.45 file.')
# Hard-face the font. A system alias might silently emit an empty replacement box.
cairo, ft = [C.CDLL(ctypes.util.find_library(name)) for name in ('cairo','freetype')]
P, D, I, B, L = C.c_void_p, C.c_double, C.c_int, C.c_char_p, C.c_long

def fn(lib, name, result, *types):
    method = getattr(lib, name); method.restype = result; method.argtypes = types; return method

def ca(name, result, *types): return fn(cairo, 'cairo_' + name, result, *types)

lib, face = P(), P()
assert not fn(ft,'FT_Init_FreeType',I,C.POINTER(P))(C.byref(lib))
assert not fn(ft,'FT_New_Face',I,P,B,L,C.POINTER(P))(lib,bytes(args.font),0,C.byref(face))
char_index = fn(ft,'FT_Get_Char_Index',C.c_uint,P,C.c_ulong)
W, H, ROW, COVER, SPINE, SPX = 1200, 512, 256, 144, 48, 720
surface = ca('image_surface_create',P,I,I,I)(0,W,H); ctx = ca('create',P,P)(surface)
ca('set_font_face',None,P,P)(ctx,ca('ft_font_face_create_for_ft_face',P,P,I)(face,0))
opt = ca('font_options_create',P)()
for key, setting in [('antialias',2),('hint_style',1),('hint_metrics',1)]:
    ca('font_options_set_'+key,None,P,I)(opt,setting)
ca('set_font_options',None,P,P)(ctx,opt)

def op(name, *types):
    method = ca(name, None, P, *types)
    return lambda *args: method(ctx,*args)

rgb, line_width = op('set_source_rgb',D,D,D), op('set_line_width',D)
rect, fill, stroke, start, close = op('rectangle',D,D,D,D),op('fill'),op('stroke'),op('new_path'),op('close_path')
move, line, bez, arc = op('move_to',D,D),op('line_to',D,D),op('curve_to',D,D,D,D,D,D),op('arc',D,D,D,D,D)
save, restore, shift, scale, rotate, clip = op('save'),op('restore'),op('translate',D,D),op('scale',D,D),op('rotate',D),op('clip')
font_size, show = op('set_font_size',D),op('show_text',B)
text_path, keep_fill = op('text_path',B),op('fill_preserve')
extents = ca('text_extents',None,P,B,C.POINTER(D))
# Paint the separation numbers, not final sRGB. Intermediate greys are area coverage for the press.
# Four linear grey steps between adjacent plates survive antialiasing in the palette.
# Each motif is printed directly onto its own coloured cloth. Wherever A/B inks overlap the
# intermediate value makes another real local ink, not a foreign jacket's palette entry.
def ink(level): rgb(level/255,level/255,level/255)
def box(x,y,w,h,c): start(); ink(c); rect(x,y,w,h); fill()
def path(pts, c, pen=1, solid=False):
    start(); move(*pts[0]);
    for p in pts[1:]: (line if len(p)==2 else bez)(*p)
    ink(c)
    if solid: close(); fill()
    else: line_width(pen); stroke()
def disk(x,y,r,c): start(); arc(x,y,r,0,math.tau); ink(c); fill()
def oval(x,y,rx,ry,angle,c):
    save(); shift(x,y); rotate(angle); scale(rx,ry); disk(0,0,1,c); restore()
def txt(word,x,y,px,c,maxw=999):
    for a in word:
        if not char_index(face,ord(a)): raise ValueError('Missing glyph: '+a)
    word=word.encode(); ex=(D*6)(); font_size(px); extents(ctx,word,ex)
    if ex[2]>maxw: font_size(px*maxw/ex[2]); extents(ctx,word,ex)
    start(); ink(c); move(x-ex[0]-ex[2]/2,y-ex[1]-ex[3]/2)
    if px>=18:  # Slightly heavier title die: the reader will see a minified impression on cloth.
        text_path(word); keep_fill(); line_width(.80); stroke()
    else: show(word)
def leaf(x,y,w,h,angle,c):
    save(); shift(x,y); rotate(angle); path([(0,0),(-w,h*.26,-w*.85,h*.70,0,h),(w*.66,h*.74,w,h*.32,0,0)],c,solid=True); restore()

def artwork(i):
    # The ten lower-cover cuts use a common 118 x 90 mm block. They are drawn here,
    # not traced from an edition: no fox/prince figure or existing publisher's composition.
    save(); shift(13,135); rect(0,0,118,90); clip()
    if i==0:  # Rapids below three differently cut ridgelines, a crescent morning sun.
        disk(90,18,13,120)
        for j,(y,c) in enumerate([(52,150),(61,180),(74,234)]):
            pts=[(-2,92),(-2,y+4)] + [(x,y-7*math.sin(x*.059+j*.8)-5*math.cos(x*.101+j*1.9)-9*math.sin(x*.023+j)) for x in range(0,124,4)] + [(124,92)]
            path(pts,c,solid=True)
        for k in range(9): path([(10+k*6,77+k%3),(26+k*6,74+k%3,31+k*6,78+k%2,41+k*6,75+k%2)],50,.9)
    elif i==1:  # Reed panicles leaning over the river.
        for k in range(5):
            x=20+18*k; y=13+9*((k*3)%4); path([(x-12,91),(x-7,59,x+4,40,x+8,y)],246,1.6)
            for j in range(5):
                leaf(x+6+j*.40,y+j*2.4,2.4,9,.74 if j%2 else -.66,164)
            leaf(x-4,64,3,21,-.88,200)
        for j in range(3): path([(-8,74+j*6),(24,66+j*6,57,83+j*4,114,70+j*6)],147,1.1)
    elif i==2:  # Apricot blossom: an old branch, five petals, two emerging leaves.
        path([(-9,88),(24,72,48,46,78,38),(91,33,99,16,118,7)],239,3.3)
        for x,y,a in [(23,70,-.72),(43,57,.4),(64,45,-.6),(91,30,.1),(105,17,.3)]:
            path([(x,y),(x+4,y-8,x+8,y-13,x+7,y-19)],220,1.3)
            for k in range(5): oval(x+7+4.1*math.cos(k*math.tau/5+a),y-19+4.1*math.sin(k*math.tau/5+a),3.5,2.8,k*math.tau/5+a,157)
            disk(x+7,y-19,1.8,248); leaf(x+3,y-5,2.3,11,a+1.45,208)
    elif i==3:  # Moon window in a garden wall, paving disappearing behind it.
        box(14,19,90,61,161); disk(54,50,25,0); disk(64,42,6,155)
        path([(10,21),(32,18,62,12,110,18),(103,24),(15,27)],239,solid=True)
        for j in range(8): path([(14+11*j,21),(21+11*j,18)],67,1)
        path([(34,62),(45,59,50,54,73,55),(69,60),(42,67)],194,solid=True)
        for k in range(5): path([(92-k*6,92),(75-k*5,80)],195,.9)
        for k in range(4): leaf(86+k*5,65-3*k,2,20,.43+k*.26,249)
    elif i==4:  # Matched bronze bells of different pitch and their wooden beam.
        path([(3,12),(115,12),(110,18),(8,18)],228,solid=True)
        for k in range(5):
            x=14+22*k; y=28+4*k; wide=10-k*.85
            path([(x,16),(x,y)],224,1.4);path([(x-2,y),(x-wide*.55,y+5),(x-wide,y+20),(x,y+17),(x+wide,y+20),(x+wide*.55,y+5),(x+2,y)],138,solid=True)
            path([(x-wide,y+20),(x,y+17),(x+wide,y+20)],231,1.2); disk(x,y+21,1.8,231)
    elif i==5:  # Pond surface: asymmetric reflection of a stand of pines.
        disk(91,20,13,135);path([(-3,49),(22,44,52,53,84,43),(106,40,117,43,123,41),(123,55),(-3,56)],191,solid=True)
        for x,y,h in [(6,52,27),(15,54,36),(31,50,20),(42,51,30),(49,50,14),(99,46,14),(106,44,22)]:
            path([(x,y-h),(x-h*.18,y-h*.40),(x-2,y-h*.43),(x-h*.26,y-1),(x+h*.22,y-1),(x+2,y-h*.44),(x+h*.13,y-h*.41)],239,solid=True)
        for k in range(13):
            x=4+(k*23)%80; y=55+k*2.5; path([(x,y),(x+9,y-1,x+18,y+1.5,x+24+(k%3)*2,y)],150 if k%3 else 229,1.1)
    elif i==6:  # A field sketch of four veined wings; not a photograph or logo.
        save(); shift(59,48); rotate(-.44)
        for a in [-1,1]:
            for j in range(2):
                pts=[(0,-6+8*j),(a*14,-22+16*j,a*37,-33+20*j,a*45,-24+20*j),(a*48,-12+20*j,a*19,-4+15*j,0,-3+8*j)]
                path(pts,149,solid=True);path(pts,239,.95)
                for v in range(1,7): path([(a*3,-4+8*j),(a*(v*6),-9-v*1.7+18*j)],211,.70)
        path([(0,-19),(0,27)],249,3);disk(0,-19,4,249);restore()
    elif i==7:  # A house gable through two rows of apple trees.
        path([(38,72),(38,47),(58,30),(78,46),(78,72)],145,solid=True);path([(32,49),(58,25),(85,49)],240,2.9)
        box(55,49,8,11,231); box(57,62,6,11,228)
        for x,y,s in [(16,72,1),(29,66,.61),(94,68,.8),(111,74,1.1)]:
            path([(x,y),(x+1,y-22*s)],235,2*s);oval(x,y-22*s,10*s,13*s,.18,175)
            for dx,dy in [(-3,-2),(5,2),(1,-7)]: disk(x+dx*s,y+(-20+dy)*s,1.9*s,242)
        path([(18,90),(50,79,63,79,62,73)],216,1.4)
    elif i==8:  # One rose observed from the side, rather than a character on a planet.
        path([(41,91),(40,69,57,51,64,36)],238,2.3);leaf(48,65,6,23,2.15,158);leaf(49,64,6,20,-1.83,173)
        path([(63,42),(50,34,43,23,52,18),(58,16,61,18,66,21),(65,13,74,11,78,19),(83,17,88,20,85,27),(82,34,73,39,63,42)],147,solid=True)
        path([(52,20),(64,23,68,31,63,41),(75,32,78,29,82,23)],228,1.35)
        for x,y,r in [(20,19,2.5),(100,9,3),(92,53,1.9)]: path([(x-r,y),(x,y-r*1.5),(x+r,y),(x,y+r*1.5)],200,solid=True)
    else:  # Patchwork: four distinct stitched squares joining at the centre.
        for j in range(3):
            for k in range(4):
                x,y=6+26*k,9+24*j;c=[155,207,117,231][(j*2+k)%4]
                path([(x,y),(x+23,y),(x+23,y+21)],c,solid=True);path([(x,y+2),(x+20,y+23),(x,y+23)],177,solid=True)
                for t in range(4):path([(x+2+t*5,y+3+t*4.5),(x+4+t*5,y+5+t*4.5)],23,.8)
    restore()

src=(ROOT/'src/villaLandingLibraryData.ts').read_text()
titles=re.findall(r"\bbook\('([^']+)'",src); assert len(titles)==10
# Imprint names below are bylines on the actual case; full attributions are in the shelf list.
authors=['蘅塘退士选','先秦歌谣','孔门弟子辑','沈复','车万育','梭罗','法布尔','蒙哥马利','圣埃克苏佩里','奥尔科特']
# A cloth, a second printing ink and the main letterpress ink for each edition.
colours=[('d8bd82','985c3c','302e27'),('59705e','b6a069','fff1ca'),('8f5242','d7a465','fff4d8'),('e5d4b6','7d9b87','38453e'),('50607a','9caaaf','fff1cf'),('315f67','91b8ac','fff3d6'),('ded6a4','83956b','293d35'),('4b6250','b28f62','fff2d0'),('384967','b98869','fff2cd'),('deb298','9e7859','402d34')]
spine_keys=[]; break_titles=[('唐诗','三百首'),('诗经',),('论语',),('浮生','六记'),('声律','启蒙'),('瓦尔登湖',),('昆虫记',),('绿山墙','的安妮'),('小王子',),('小妇人',)]
# Authors, recommendations and bound contents have one authority. Reuse one large title die
# across a work, but print the individual colophon of every actual volume into its own cell.
parts=[]; stamp_editions=[]
for source_line in src.splitlines():
    if re.search(r"\bbook\('\w",source_line):
        m=re.search(r", (\['[^\]]+\])",source_line); parts.append(ast.literal_eval(m[1]) if m else [''])
assert len(parts)==len(titles) and sum(map(len,parts))==30
for b,title in enumerate(titles):
    row,col=divmod(b,5); save(); shift(col*COVER,row*ROW); box(0,0,COVER,ROW,0)
    path([(9,9),(135,9),(135,247),(9,247),(9,9)],168,1.2);path([(13,13),(131,13)],160,1)
    txt('家 藏 · '+('诗 文' if not row else '四 季'),72,26,9,202); txt('0'+str(col+1),123,232,9,226)
    lines=break_titles[b]
    for j,s in enumerate(lines):txt(s,72,65+(j-.5*(len(lines)-1))*28,31 if len(s)<4 else 28,255,121)
    txt(authors[b],72,109,14,242,125);path([(40,124),(104,124)],117,1)
    artwork(b);txt('楼 梯 厅读 本',61,235,8.5,214);restore()
    save();shift(SPX+col*SPINE,row*ROW);box(0,0,SPINE,ROW,0)
    for y in [8,12]:path([(3,y),(45,y)],141 if y==8 else 212,1.6)
    txt(authors[b],24,23,11,248,42)
    chars=list(title);pitch=min(38,164/len(chars))
    for k,ch in enumerate(chars):txt(ch,24,114+(k-(len(chars)-1)/2)*pitch,min(41,pitch*1.03),255,41)
    restore()
    for part in parts[b]:
        i=len(spine_keys);save();shift(960+(i%3)*48,(i//3)*50);box(0,0,48,50,0)
        if part:
            path([(5,6),(43,6),(43,34),(5,34),(5,6)],162,1.2);txt(part,24,20,20,255,35)
        else: path([(19,21),(24,16),(29,21),(24,26)],155,solid=True)
        for y in [41,45]:path([(3,y),(45,y)],141 if y==45 else 212,1.4)
        restore(); spine_keys.append(title+('·'+part if part else ''));stamp_editions.append(b)
# Auxiliary blocks at x=1104+: paper edges running into the binding, label tickets and a blank colour swatch.
for row,txtname in enumerate(['诗 文','自 然']):
    save();shift(1104,row*ROW);box(0,0,96,ROW,0);box(4,6,88,45,57);txt(txtname,48,28,21,253)
    for x in range(4,91,3):path([(x,60),(x,228)],max(9,(x*29)%63),.85 if x%2 else 1.05)
    # A hand-printed paper bookmark: a single leaf with an unbroken midrib, not another edition.
    box(4,232,88,20,43);path([(8,246),(35,246,59,242,84,238)],239,1.2)
    for j in range(7):leaf(19+j*9,245-j*.8,1.6,7,.75 if j%2 else 2.22,215)
    restore()
ca('surface_flush',None,P)(surface); data=ca('image_surface_get_data',P,P)(surface); raw=C.string_at(data,W*H*4)
# The actual book order, not an unsigned-wide JS glyph decoder. 16 coverage levels per
# edition, with two inks mixed at the intermediate plate. BGRA is little-endian; RGB are identical.
assert sys.byteorder=='little'; mask=raw[::4]; indexed=bytearray(W*H)
for row in range(2):
    pos=row*ROW*W
    for y in range(ROW):
        line=pos+y*W
        for x in range(W):
            if x<SPX: edition=row*5+x//COVER
            elif x<960: edition=row*5+(x-SPX)//SPINE
            elif x<1104 and (y+row*ROW)//50<10: edition=stamp_editions[3*((y+row*ROW)//50)+(x-960)//48]
            else: edition=10
            indexed[line+x]=edition*16+(mask[line+x]*15+127)//255
colours.append(('f1e6ce','b6a789','3f4b3b'))
palette=bytearray()
for trio in colours:
    values=[bytes.fromhex(v) for v in trio]
    for k in range(16):
        lo,hi,f=(values[0],values[1],k/8) if k<8 else (values[1],values[2],(k-8)/7)
        palette.extend(round(a+(b-a)*f) for a,b in zip(lo,hi))

packed=zlib.compress(bytes(indexed),9); enc=lambda v:base64.b64encode(v).decode('ascii')
source='// Generated by assets-sources/prepare_landing_library.py; original cloth jackets and cut-paper studies.\n'
source+='export const PRESS_WIDTH = 1200, PRESS_HEIGHT = 512;\n'
source+='export const PRESS_TITLES = '+repr(titles)+' as const;\nexport const PRESS_SPINES = '+repr(spine_keys)+' as const;\n'
source+='export const PRESS_PALETTE = '+repr(enc(palette))+';\nexport const PRESS_PLATES =\n  '+" +\n  ".join(repr(part) for part in textwrap.wrap(enc(packed),120))+';\n'
if args.check:
    if not OUT.exists() or OUT.read_text()!=source: raise SystemExit('Landing library press differs from the pinned input.')
else: OUT.write_text(source)
if args.preview:
    # A local inspection print, never an additional runtime resource.
    import struct
    def chunk(name,body):return struct.pack('>I',len(body))+name+body+struct.pack('>I',zlib.crc32(name+body)&0xffffffff)
    scan=b''.join(b'\0'+indexed[y*W:(y+1)*W] for y in range(H)); ihdr=struct.pack('>IIBBBBB',W,H,8,3,0,0,0)
    args.preview.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',ihdr)+chunk(b'PLTE',palette)+chunk(b'IDAT',zlib.compress(scan,9))+chunk(b'IEND',b''))
print(f'{len(titles)} jackets / {len(spine_keys)} lettered spines; {W}×{H}; {len(packed):,} compressed bytes')
