"""Draw the same sign grid as signAtlas.ts on a headless renderer."""
from PIL import Image, ImageDraw, ImageFont


def atlas(labels):
    assert 0 < len(labels) <= 256
    columns = 8 if len(labels) > 128 else 4
    sheet = Image.new('L', (512*columns, 4096))
    font = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', 78, index=2)
    for i, label in enumerate(labels):
        width = round(font.getlength(label))+8
        tile = Image.new('L', (width, 128))
        ImageDraw.Draw(tile).text((width//2, 61), label, 255, font=font, anchor='mm')
        tile = tile.resize((min(width, 464), 96), Image.Resampling.LANCZOS)
        sheet.paste(tile, (512*(i % columns)+(512-tile.width)//2, 128*(i//columns)+16))
    return sheet
