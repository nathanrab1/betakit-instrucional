"""Paints the garden kite's reel into the furniture tileset (tile 331, item `garden_kite`, 1 x 1 tile).

The kite is option 13, "pipa losango com rabiola", of `propostas/5-jardim-novos.png` (drawn by `jardim-novos.js`).
Only what stands on the grass is in the tile: a short wooden stake driven into the ground with a reel of line on it,
the reel's sides brand purple, as for the makerspace's interactive things, the line wound round it in cream. The kite
flying above and its line up from the reel are drawn by the game (`src/map/gardenKite.ts`), which flies it from the
reel's top right. Under the stake, a soft shadow. Each part has a 1 px ink outline.

The tile follows the swing set's in the row added at the end of the tileset (row 20).

Run from the repository root with Pillow installed:
    python design/jardim/pipa.py [preview.png]
"""

import math
import sys

from PIL import Image

TILESET = 'design/tiled/production/tilesets/furniture.png'
TILE = 331
COLUMNS = 16
INK = (0x0D, 0x0E, 0x12, 255)
SHADOW = (12, 16, 20, 64)


def rgb(color):
    return tuple(int(color[i : i + 2], 16) for i in (1, 3, 5)) + (255,)


WOOD, WOOD_L, WOOD_D = rgb('#A86A3A'), rgb('#C98B55'), rgb('#7A4722')
PURPLE, PURPLE_L = rgb('#6D18FF'), rgb('#9B6BE0')
LINE, LINE_D = rgb('#F3E6C4'), rgb('#CDBB8E')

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


# The stake, its pointed foot in the grass and a lighter left side.
rect(14, 12, 4, 15, WOOD)
rect(14, 12, 1, 15, WOOD_L)
rect(15, 27, 2, 1, WOOD_D)
# The reel across the stake: two purple sides and the line wound between them, with a few darker turns.
rect(10, 10, 12, 7, LINE)
for x in (12, 15, 18):
    rect(x, 10, 1, 7, LINE_D)
rect(7, 8, 3, 11, PURPLE)
rect(22, 8, 3, 11, PURPLE)
rect(7, 8, 1, 11, PURPLE_L)
rect(22, 8, 1, 11, PURPLE_L)
outline()

art = Image.new('RGBA', (W, H), (0, 0, 0, 0))
for y in range(H):
    for x in range(W):
        dx, dy = (x + 0.5 - 16) / 7, (y + 0.5 - 28) / 2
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
