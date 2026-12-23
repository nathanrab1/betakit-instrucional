"""Paints the garden bubble jar into the furniture tileset (tile 326, item `garden_bubbles`, 1 x 1 tile).

The jar is option 7, "frasco no toco", of `propostas/5-jardim-novos.png` (drawn by `jardim-novos.js`), made to fit
one tile: a tree stump with a light top and its rings, a glass jar of soap with a purple lid on it, and a yellow
wand leaning on the jar. The bubbles are not in the tile: the game lets a few rise from the wand
(`src/map/gardenBubbles.ts`). Under the stump, a soft shadow. Each part has a 1 px ink outline.

The tile follows the flower bed's in the row added at the end of the tileset (row 20).

Run from the repository root with Pillow installed:
    python design/jardim/bolhas.py [preview.png]
"""

import math
import sys

from PIL import Image

TILESET = 'design/tiled/production/tilesets/furniture.png'
TILE = 326
COLUMNS = 16
INK = (0x0D, 0x0E, 0x12, 255)
SHADOW = (12, 16, 20, 64)


def rgb(color):
    return tuple(int(color[i : i + 2], 16) for i in (1, 3, 5)) + (255,)


WOOD, WOOD_L, WOOD_D, RING = rgb('#A86A3A'), rgb('#C98B55'), rgb('#7A4722'), rgb('#E2CFA6')
GLASS, GLASS_L, SOAP = rgb('#BDE6FF'), rgb('#E9F7FF'), rgb('#8FC2FF')
LID, LID_L = rgb('#6D18FF'), rgb('#9B6BE0')
YELLOW = rgb('#FAD01D')

W = H = 32
cells = [[None] * W for _ in range(H)]


def px(x, y, color):
    x, y = round(x), round(y)
    if 0 <= x < W and 0 <= y < H:
        cells[y][x] = color


def rect(x, y, w, h, color):
    for j in range(h):
        for i in range(w):
            px(x + i, y + j, color)


def oval(cx, cy, rx, ry, color):
    for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
        for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
            dx, dy = (x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry
            if dx * dx + dy * dy <= 1:
                px(x, y, color)


def outline():
    ring = [row[:] for row in cells]
    for y in range(H):
        for x in range(W):
            if cells[y][x] is not None:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < W and 0 <= ny < H and cells[ny][nx] not in (None, INK):
                    ring[y][x] = INK
                    break
    for y in range(H):
        cells[y] = ring[y]


# The stump: a dark base, the bark, and its light top with two rings.
oval(14, 27, 11, 3.5, WOOD_D)
rect(3, 20, 22, 7, WOOD)
for x in (7, 13, 19):
    rect(x, 22, 1, 4, WOOD_D)
oval(14, 20, 11, 3.5, WOOD_L)
oval(14, 20, 7, 2, RING)
oval(14, 20, 3, 1, WOOD_L)
# The jar of soap on the stump, its lid purple as for the makerspace's interactive things.
rect(9, 9, 9, 11, GLASS)
rect(10, 13, 7, 6, SOAP)
rect(10, 10, 2, 8, GLASS_L)
rect(8, 6, 11, 3, LID)
rect(9, 6, 4, 1, LID_L)
# The wand, leaning on the jar's right side, its ring above the stump's edge.
for k in range(9):
    px(20 + k * 0.45, 19 - k, YELLOW)
for a in range(40):
    t = a / 40 * math.pi * 2
    px(25 + math.cos(t) * 3, 6 + math.sin(t) * 3, YELLOW)
outline()

art = Image.new('RGBA', (W, H), (0, 0, 0, 0))
for y in range(H):
    for x in range(W):
        dx, dy = (x + 0.5 - 15) / 13, (y + 0.5 - 29) / 2.5
        if dx * dx + dy * dy <= 1:
            art.putpixel((x, y), SHADOW)
for y in range(H):
    for x in range(W):
        if cells[y][x] is not None:
            art.putpixel((x, y), cells[y][x])

if len(sys.argv) > 1:
    art.resize((W * 8, H * 8), Image.NEAREST).save(sys.argv[1])

sheet = Image.open(TILESET).convert('RGBA')
x, y = (TILE % COLUMNS) * 32, (TILE // COLUMNS) * 32
sheet.paste((0, 0, 0, 0), (x, y, x + 32, y + 32))
sheet.paste(art, (x, y))
sheet.save(TILESET, optimize=True)
print('painted tile', TILE)
