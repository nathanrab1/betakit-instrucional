# -*- coding: utf-8 -*-
"""Draws the board of where the programmable lamps go, one in each finished room:
design/eletronica/propostas/2-abajures-lugares.png.

Over the house drawn from the map's tiles, the lamp (lit) at each proposed tile with a numbered red frame, the room's
name beside it. Run from the repository root with Pillow, after rendering the map to the path given as argument.
"""
import sys
from PIL import Image, ImageDraw, ImageFont

house = Image.open(sys.argv[1]).convert('RGBA').crop((0, 0, 36 * 32, 22 * 32))
sheet = Image.open('design/tiled/production/tilesets/furniture.png').convert('RGBA')
lamp = Image.new('RGBA', (32, 64), (0, 0, 0, 0))
lamp.alpha_composite(sheet.crop((64, 672, 96, 704)), (0, 0))
lamp.alpha_composite(sheet.crop((96, 672, 128, 704)), (0, 32))
RED = (226, 54, 58, 255)
INK = (13, 14, 18, 255)
SPOTS = [
    ('Eletrônica (já está)', 8, 14),
    ('Impressão 3D', 18, 6),
    ('Laser', 27, 3),
    ('Sala (do lado do sofá)', 17, 16),
    ('Criatividade', 32, 14),
]


def font(size, bold=False):
    path = '/System/Library/Fonts/Supplemental/Arial Bold.ttf' if bold else '/System/Library/Fonts/Supplemental/Arial.ttf'
    return ImageFont.truetype(path, size)


for name, tx, ty in SPOTS[1:]:
    house.alpha_composite(lamp, (tx * 32, ty * 32))
scale = 1
out = Image.new('RGBA', (house.width + 40, house.height + 120), (244, 244, 246, 255))
out.alpha_composite(house, (20, 80))
d = ImageDraw.Draw(out)
d.text((20, 16), 'Um abajur em cada sala pronta: confira os lugares', font=font(26, True), fill=INK)
for i, (name, tx, ty) in enumerate(SPOTS):
    x, y = 20 + tx * 32, 80 + ty * 32
    d.rectangle((x - 3, y - 3, x + 34, y + 66), outline=RED, width=3)
    d.rectangle((x - 30, y - 3, x - 6, y + 24), fill=(255, 255, 255, 255), outline=RED, width=2)
    d.text((x - 18, y + 10), str(i + 1), font=font(18, True), fill=RED, anchor='mm')
legend = '   '.join(f'{i + 1} {name} (lajota {tx} × {ty}–{ty + 1})' for i, (name, tx, ty) in enumerate(SPOTS))
d.text((20, house.height + 92), legend, font=font(13), fill=INK)
out.convert('RGB').save('design/eletronica/propostas/2-abajures-lugares.png')
