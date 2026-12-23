"""Paints the garden swing set's frame into the furniture tileset (tiles 327-330, item `garden_swing`, 2 x 2 tiles).

The swing set is option 12, "balanço de madeira em pé", of `propostas/5-jardim-novos.png` (drawn by
`jardim-novos.js`), seen from the side as option 1 of `propostas/6-balanco-de-lado.png`: a wooden A, two legs splayed
from a block at the top (the end of the beam) and a brace across the middle. Only the frame is in the tiles: the rope,
the blue seat and the avatar sitting on it in profile are drawn by the game, which swings them left and right from
the top of the A (`src/map/gardenSwing.ts`). Under the legs, a soft shadow. Each part has a 1 px ink outline.

The four tiles follow the bubble jar's in the row added at the end of the tileset (row 20): top-left, top-right,
bottom-left, bottom-right.

Run from the repository root with Pillow installed:
    python design/jardim/balanco.py [preview.png]
"""

import sys

from PIL import Image

TILESET = 'design/tiled/production/tilesets/furniture.png'
FIRST = 327
COLUMNS = 16
INK = (0x0D, 0x0E, 0x12, 255)
SHADOW = (12, 16, 20, 64)


def rgb(color):
    return tuple(int(color[i : i + 2], 16) for i in (1, 3, 5)) + (255,)


WOOD, WOOD_L, WOOD_D = rgb('#A86A3A'), rgb('#C98B55'), rgb('#7A4722')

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


def leg(top, bottom, color):
    """A 3 px wide leg from `top` down to `bottom` (x, y), stepping evenly, one row at a time."""
    (x0, y0), (x1, y1) = top, bottom
    for y in range(y0, y1 + 1):
        x = round(x0 + (x1 - x0) * (y - y0) / (y1 - y0))
        rect(x, y, 3, 1, color)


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


# The legs splay out from under the block at the top; the brace joins them across the middle. The rope hangs from the
# middle of the block, x 32 (see the game).
leg((30, 4), (5, 61), WOOD)
leg((32, 4), (57, 61), WOOD)
rect(15, 38, 35, 2, WOOD_D)
rect(29, 1, 7, 6, WOOD_L)
rect(29, 6, 7, 1, WOOD)
outline()

art = Image.new('RGBA', (W, H), (0, 0, 0, 0))
for y in range(H):
    for x in range(W):
        dx, dy = (x + 0.5 - 32) / 30, (y + 0.5 - 61.5) / 2.5
        if dx * dx + dy * dy <= 1:
            art.putpixel((x, y), SHADOW)
for y in range(H):
    for x in range(W):
        if cells[y][x] is not None:
            art.putpixel((x, y), cells[y][x])

if len(sys.argv) > 1:
    art.resize((W * 6, H * 6), Image.NEAREST).save(sys.argv[1])

sheet = Image.open(TILESET).convert('RGBA')
for k, (tx, ty) in enumerate(((0, 0), (1, 0), (0, 1), (1, 1))):
    tile = FIRST + k
    x, y = (tile % COLUMNS) * 32, (tile // COLUMNS) * 32
    sheet.paste((0, 0, 0, 0), (x, y, x + 32, y + 32))
    sheet.paste(art.crop((tx * 32, ty * 32, tx * 32 + 32, ty * 32 + 32)), (x, y))
sheet.save(TILESET, optimize=True)
print('painted tiles', FIRST, 'to', FIRST + 3)
