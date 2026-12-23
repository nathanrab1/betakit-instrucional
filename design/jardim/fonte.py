"""Paints the garden fountain into the furniture tileset (tiles 320-323, item `garden_fountain`, 2 x 2 tiles).

The fountain is option 1, "chafariz de pedra", of `propostas/5-jardim-novos.png` (drawn by `jardim-novos.js`): a
round grey stone basin with blue water, and a short column carrying a small bowl in the middle. The jet of water is
not in the tiles: the game draws it, moving, above the bowl (`src/map/gardenFountain.ts`). Under the basin, a soft
shadow like the tree's. Each part has a 1 px ink outline.

The four tiles sit at the start of a row added at the end of the tileset (row 20, so the image grows to 512 x 672),
packed left to right: top-left, top-right, bottom-left, bottom-right.

Run from the repository root with Pillow installed:
    python design/jardim/fonte.py [preview.png]
"""

import sys

from PIL import Image

TILESET = 'design/tiled/production/tilesets/furniture.png'
FIRST = 320
COLUMNS = 16
HEIGHT = 672
INK = (0x0D, 0x0E, 0x12, 255)
SHADOW = (12, 16, 20, 64)


def rgb(color):
    return tuple(int(color[i : i + 2], 16) for i in (1, 3, 5)) + (255,)


STONE, STONE_D, STONE_L = rgb('#B9B6C2'), rgb('#8E8A99'), rgb('#D8D5DF')
WATER, WATER_D, WATER_L = rgb('#7FC8F8'), rgb('#3E8FD6'), rgb('#D6F0FF')

W = H = 64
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


# The drawing of the board, moved 4 px right and 10 px down so it is centred on the 64 px square, its basin
# ending near the bottom edge.
OX, OY = 4, 10
oval(OX + 28, OY + 38, 26, 10, STONE_D)
oval(OX + 28, OY + 35, 26, 10, STONE)
oval(OX + 28, OY + 35, 22, 7, WATER_D)
oval(OX + 28, OY + 34, 20, 6, WATER)
rect(OX + 25, OY + 20, 6, 14, STONE_L)
rect(OX + 25, OY + 20, 1, 14, STONE)
oval(OX + 28, OY + 20, 7, 3, STONE)
oval(OX + 28, OY + 19, 5, 2, WATER)
outline()
for x, y in ((18, 33), (36, 35), (24, 37), (33, 31), (40, 33), (15, 36)):
    if cells[OY + y][OX + x] == WATER:
        px(OX + x, OY + y, WATER_L)

art = Image.new('RGBA', (W, H), (0, 0, 0, 0))
# The shadow: a flat ellipse under the basin, drawn first so the fountain covers most of it.
for y in range(H):
    for x in range(W):
        dx, dy = (x + 0.5 - 33) / 28, (y + 0.5 - (OY + 41)) / 9
        if dx * dx + dy * dy <= 1:
            art.putpixel((x, y), SHADOW)
for y in range(H):
    for x in range(W):
        if cells[y][x] is not None:
            art.putpixel((x, y), cells[y][x])

if len(sys.argv) > 1:
    art.resize((W * 6, H * 6), Image.NEAREST).save(sys.argv[1])

sheet = Image.open(TILESET).convert('RGBA')
if sheet.height < HEIGHT:
    grown = Image.new('RGBA', (sheet.width, HEIGHT), (0, 0, 0, 0))
    grown.paste(sheet, (0, 0))
    sheet = grown
for k, (tx, ty) in enumerate(((0, 0), (1, 0), (0, 1), (1, 1))):
    tile = FIRST + k
    x, y = (tile % COLUMNS) * 32, (tile // COLUMNS) * 32
    sheet.paste((0, 0, 0, 0), (x, y, x + 32, y + 32))
    sheet.paste(art.crop((tx * 32, ty * 32, tx * 32 + 32, ty * 32 + 32)), (x, y))
sheet.save(TILESET, optimize=True)
print('painted tiles', FIRST, 'to', FIRST + 3)
