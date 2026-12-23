"""Paints the garden flower bed into the furniture tileset (tiles 324-325, item `garden_flowers`, 2 x 1 tiles).

The bed is option 4, "canteiro de madeira", of `propostas/5-jardim-novos.png` (drawn by `jardim-novos.js`): a long
wooden box of dark soil with nine flowers in a row, red, yellow, purple, orange and pink, each on a green stem with
two leaves. The butterflies are not in the tiles: the game draws them flying round the bed
(`src/map/gardenFlowers.ts`). Under the box, a 2 px shadow like the other floor furniture. Each part has a 1 px
ink outline.

The two tiles follow the fountain's in the row added at the end of the tileset (row 20): left, then right.

Run from the repository root with Pillow installed:
    python design/jardim/canteiro.py [preview.png]
"""

import sys

from PIL import Image

TILESET = 'design/tiled/production/tilesets/furniture.png'
FIRST = 324
COLUMNS = 16
INK = (0x0D, 0x0E, 0x12, 255)
SHADOW = (12, 16, 20, 64)


def rgb(color):
    return tuple(int(color[i : i + 2], 16) for i in (1, 3, 5)) + (255,)


WOOD, WOOD_L, WOOD_D, SOIL = rgb('#A86A3A'), rgb('#C98B55'), rgb('#7A4722'), rgb('#6B4426')
LEAF, LEAF_L = rgb('#3F8F3A'), rgb('#5FB24F')
FLOWERS = [rgb(c) for c in ('#E2363A', '#FAD01D', '#6D18FF', '#F29422', '#F48FB1')]
YELLOW, ORANGE = rgb('#FAD01D'), rgb('#F29422')

W, H = 64, 32
cells = [[None] * W for _ in range(H)]


def px(x, y, color):
    if 0 <= x < W and 0 <= y < H:
        cells[y][x] = color


def rect(x, y, w, h, color):
    for j in range(h):
        for i in range(w):
            px(x + i, y + j, color)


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


# The board's drawing, shorter: the flowers' heads start 6 px down, clear of the house's wall line on the tile's top
# edge (the bed lies in the wall's row, against it), and the box ends 2 px above the tile's bottom, where its shadow
# lies.
rect(2, 19, 60, 10, WOOD)
rect(2, 19, 60, 2, WOOD_L)
rect(2, 28, 60, 1, WOOD_D)
for x in (21, 42):
    rect(x, 21, 1, 7, WOOD_D)
rect(5, 16, 54, 4, SOIL)
for i in range(9):
    x = 7 + i * 6
    color = FLOWERS[i % len(FLOWERS)]
    rect(x + 1, 9, 1, 8, LEAF)
    px(x, 13, LEAF_L)
    px(x + 2, 12, LEAF_L)
    rect(x, 6, 3, 3, color)
    px(x + 1, 7, ORANGE if color == YELLOW else YELLOW)
outline()

art = Image.new('RGBA', (W, H), (0, 0, 0, 0))
for y in (30, 31):
    for x in range(3, 63):
        art.putpixel((x, y), SHADOW)
for y in range(H):
    for x in range(W):
        if cells[y][x] is not None:
            art.putpixel((x, y), cells[y][x])

if len(sys.argv) > 1:
    art.resize((W * 6, H * 6), Image.NEAREST).save(sys.argv[1])

sheet = Image.open(TILESET).convert('RGBA')
for k in range(2):
    tile = FIRST + k
    x, y = (tile % COLUMNS) * 32, (tile // COLUMNS) * 32
    sheet.paste((0, 0, 0, 0), (x, y, x + 32, y + 32))
    sheet.paste(art.crop((k * 32, 0, k * 32 + 32, 32)), (x, y))
sheet.save(TILESET, optimize=True)
print('painted tiles', FIRST, 'to', FIRST + 1)
