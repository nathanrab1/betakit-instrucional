"""Paints the Papelão room's cardboard box into the furniture tileset (tile 228, item `cat_box`).

The box is the one in the room's painting (`propostas/quadro.html`, option 4, "Abas da frente caídas"), scaled
up to one floor tile: an open isometric box with 2:1 slopes, a dark left side, a light right side, a dark
inside, and the two front flaps hanging down beside the sides, outlined in 1 px ink. Under it, a 2 px shadow
like the other floor furniture.

It also prints the front rim, the ink line from the box's left corner down to its front corner and up to its
right corner, as the row of the rim for each column of the tile: `src/map/houseCat.ts` keeps it as
`BOX_RIM` and draws the cat's head only above it, so the head seems to rise out of the box.

Run from the repository root with Pillow installed:
    python design/papelao/caixa.py [preview.png]
"""

import sys

from PIL import Image

TILESET = 'design/tiled/production/tilesets/furniture.png'
TILE = 228
INK = (0x0D, 0x0E, 0x12, 255)
SHADOW = (12, 16, 20, 64)
PAL = {
    'right': '#E3B57A',
    'left': '#A8743F',
    'inside': '#5A3420',
    'flapL': '#E3B57A',
    'flapR': '#D9A55B',
}

# Corners of the box in the 32 x 32 tile: the top opening (left, back, right, front) and the bottom. The box
# and the cat's head in it keep clear of the tile's top rows and right column, where the room's walls overlap it
# in the Papelão room's corner.
L, B, R, F = (3, 15), (15, 9), (27, 15), (15, 21)
SIDE = 8
OUT, DROP = 3, 4


def rgb(color):
    return tuple(int(color[i : i + 2], 16) for i in (1, 3, 5)) + (255,)


def down(point, by=SIDE):
    return (point[0], point[1] + by)


def flap(a, b, dx):
    return [a, b, (b[0] + dx, b[1] + DROP), (a[0] + dx, a[1] + DROP)]


POLYS = [
    ([L, B, R, F], 'inside'),
    ([L, F, down(F), down(L)], 'left'),
    ([F, R, down(R), down(F)], 'right'),
    (flap(L, F, -OUT), 'flapL'),
    (flap(F, R, OUT), 'flapR'),
]


def inside(points, x, y):
    hit = False
    j = len(points) - 1

    for i, (xi, yi) in enumerate(points):
        xj, yj = points[j]

        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            hit = not hit

        j = i

    return hit


def line(grid, a, b, color, rim=None):
    """Bresenham, as the painting's generator draws its edges; `rim` collects the topmost ink row per column."""
    (x0, y0), (x1, y1) = a, b
    dx, dy = abs(x1 - x0), -abs(y1 - y0)
    sx, sy = (1 if x0 < x1 else -1), (1 if y0 < y1 else -1)
    err = dx + dy

    while True:
        grid[(x0, y0)] = color

        if rim is not None:
            rim[x0] = min(rim.get(x0, 99), y0)

        if (x0, y0) == (x1, y1):
            break

        e2 = 2 * err

        if e2 >= dy:
            err += dy
            x0 += sx

        if e2 <= dx:
            err += dx
            y0 += sy


def draw():
    grid = {}

    for points, name in POLYS:
        shifted = [(px + 0.5, py + 0.5) for px, py in points]

        for y in range(32):
            for x in range(32):
                if inside(shifted, x + 0.5, y + 0.5):
                    grid[(x, y)] = rgb(PAL[name])

        for i, point in enumerate(points):
            line(grid, point, points[(i + 1) % len(points)], INK)

    rim = {}
    line({}, L, F, INK, rim)
    line({}, F, R, INK, rim)

    # The shadow: two rows under the lowest pixel of each column, one column in from each side.
    xs = sorted({x for x, _ in grid})

    for x in xs[1:-1]:
        bottom = max(y for gx, y in grid if gx == x)

        for y in (bottom + 1, bottom + 2):
            grid.setdefault((x, y), SHADOW)

    return grid, rim


def main():
    grid, rim = draw()
    sheet = Image.open(TILESET).convert('RGBA')
    x0, y0 = (TILE % 16) * 32, (TILE // 16) * 32
    sheet.paste(Image.new('RGBA', (32, 32), (0, 0, 0, 0)), (x0, y0))

    for (x, y), color in grid.items():
        sheet.putpixel((x0 + x, y0 + y), color)

    sheet.save(TILESET)
    print('BOX_RIM, columns', min(rim), 'to', max(rim), ':', [rim[x] for x in range(min(rim), max(rim) + 1)])

    if len(sys.argv) > 1:
        sheet.crop((x0, y0, x0 + 32, y0 + 32)).resize((256, 256), Image.NEAREST).save(sys.argv[1])


if __name__ == '__main__':
    main()
