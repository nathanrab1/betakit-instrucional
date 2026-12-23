# -*- coding: utf-8 -*-
"""Paints the garden telescope into the furniture tileset (tiles 332-333, item `garden_telescope`, 1 x 2 tiles).

The telescope is variant A of `propostas/9-telescopio-tripe.png` (drawn by `propostas/telescopio-tripe.py`): the fat
white tube of option 4 of `propostas/8-telescopio.png`, its mouth ring brand purple, as for the makerspace's
interactive things, on a wooden tripod, with the gray eyepiece sticking out to the left near the tube's low end; at
the owner's request without the brown strap across the tube. Under the tripod, a soft shadow. Each part has a 1 px ink
outline.

The two tiles follow the kite reel's in the row added at the end of the tileset (row 20): top, then bottom.

Run from the repository root with Pillow installed:
    python design/jardim/telescopio.py [preview.png]
"""
import math
import sys

from PIL import Image

TILESET = 'design/tiled/production/tilesets/furniture.png'
FIRST = 332
COLUMNS = 16
INK = (13, 14, 18, 255)
SHADOW = (12, 16, 20, 64)


def rgb(color):
    return tuple(int(color[i : i + 2], 16) for i in (1, 3, 5)) + (255,)


WOOD, WOOD_L, WOOD_D = rgb('#A86A3A'), rgb('#C98B55'), rgb('#7A4722')
BRASS, BRASS_L, BRASS_D = rgb('#E8C223'), rgb('#FAE27A'), rgb('#B38A12')
WHITE, WHITE_D = rgb('#F4F4F8'), rgb('#C9C9D6')
GRAY, GRAY_L, GRAY_D = rgb('#7A7A88'), rgb('#A3A3B2'), rgb('#55555F')
PURPLE, PURPLE_L = rgb('#6D18FF'), rgb('#9B6BE0')
LENS, LENS_L = rgb('#3E8FD6'), rgb('#BDE6FF')
STONE, STONE_L, STONE_D = rgb('#B9B6C2'), rgb('#D6D3DD'), rgb('#8E8A99')
NIGHT, STAR = rgb('#1C2A5A'), rgb('#FAE27A')


class Sprite:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.cells = [[None] * w for _ in range(h)]

    def px(self, x, y, c):
        x, y = round(x), round(y)
        if 0 <= x < self.w and 0 <= y < self.h:
            self.cells[y][x] = c

    def rect(self, x, y, w, h, c):
        for j in range(h):
            for i in range(w):
                self.px(x + i, y + j, c)

    def line(self, x0, y0, x1, y1, c, width=1):
        n = max(abs(x1 - x0), abs(y1 - y0), 1)
        for k in range(n + 1):
            x = x0 + (x1 - x0) * k / n
            y = y0 + (y1 - y0) * k / n
            for i in range(width):
                self.px(x + i, y, c)

    def tube(self, x0, y0, x1, y1, r, c, light, dark):
        """A thick tube from (x0, y0) to (x1, y1), radius r: every pixel within r of the segment, its upper rim lit
        and its lower rim in shade."""
        import math
        dx, dy = x1 - x0, y1 - y0
        length = math.hypot(dx, dy)
        ux, uy = dx / length, dy / length
        nx, ny = -uy, ux  # across the tube, pointing down-ish
        if ny < 0:
            nx, ny = -nx, -ny
        for y in range(int(min(y0, y1) - r - 1), int(max(y0, y1) + r + 2)):
            for x in range(int(min(x0, x1) - r - 1), int(max(x0, x1) + r + 2)):
                px, py = x + 0.5 - x0, y + 0.5 - y0
                along = px * ux + py * uy
                across = px * nx + py * ny
                if 0 <= along <= length and abs(across) <= r:
                    self.px(x, y, light if across < -r + 1 else dark if across > r - 1 else c)

    def oval(self, cx, cy, rx, ry, c):
        for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
            for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
                dx, dy = (x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry
                if dx * dx + dy * dy <= 1:
                    self.px(x, y, c)

    def under(self, other):
        """Puts another sprite's pixels behind this one's."""
        for y in range(self.h):
            for x in range(self.w):
                if self.cells[y][x] is None:
                    self.cells[y][x] = other.cells[y][x]

    def outline(self):
        ring = [row[:] for row in self.cells]
        for y in range(self.h):
            for x in range(self.w):
                if self.cells[y][x] is not None:
                    continue
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < self.w and 0 <= ny < self.h and self.cells[ny][nx] not in (None, INK):
                        ring[y][x] = INK
                        break
        self.cells = ring

    def image(self, shadow):
        im = Image.new('RGBA', (self.w, self.h), (0, 0, 0, 0))
        cx, cy, rx, ry = shadow
        for y in range(self.h):
            for x in range(self.w):
                dx, dy = (x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry
                if dx * dx + dy * dy <= 1:
                    im.putpixel((x, y), SHADOW)
        for y in range(self.h):
            for x in range(self.w):
                if self.cells[y][x] is not None:
                    im.putpixel((x, y), self.cells[y][x])
        return im


def tripod(s, top, color, light, feet=(4, 27), base=60):
    """Three legs from a head at `top` (x, y) to the ground: left, right and a middle one behind, lighter in front."""
    x, y = top
    s.line(x - 1, y, feet[0], base, color, 2)
    s.line(x + 1, y, feet[1], base, light, 2)
    s.line(x, y, x, base - 3, color, 2)


def option1():  # brass refractor on a wooden tripod
    s = Sprite(32, 64)
    tripod(s, (16, 34), WOOD, WOOD_L)
    s.rect(13, 31, 7, 4, WOOD_D)
    s.tube(4, 30, 27, 14, 3, BRASS, BRASS_L, BRASS_D)
    s.rect(26, 11, 4, 8, BRASS_D)
    s.rect(27, 12, 2, 6, LENS)
    s.rect(9, 24, 3, 7, PURPLE)  # purple ring
    s.rect(2, 29, 3, 4, GRAY_D)  # eyepiece
    s.outline()
    return s.image((16, 61, 13, 2))


def option2():  # white refractor with a finder scope, on a gray metal tripod
    s = Sprite(32, 64)
    tripod(s, (16, 34), GRAY, GRAY_L)
    s.rect(9, 46, 15, 2, GRAY_D)  # accessory tray
    s.rect(13, 31, 7, 4, GRAY_D)
    s.tube(5, 31, 27, 13, 3, WHITE, WHITE, WHITE_D)
    s.tube(10, 22, 20, 14, 1, GRAY_L, GRAY_L, GRAY)  # finder
    s.rect(26, 10, 4, 8, PURPLE)  # purple dew cap
    s.rect(27, 11, 1, 6, PURPLE_L)
    s.rect(2, 30, 3, 4, GRAY_D)
    s.outline()
    return s.image((16, 61, 13, 2))


def option3():  # purple telescope on a wooden tripod
    s = Sprite(32, 64)
    tripod(s, (16, 34), WOOD, WOOD_L)
    s.rect(13, 31, 7, 4, WOOD_D)
    s.tube(4, 30, 27, 14, 3, PURPLE, PURPLE_L, rgb('#4A0FB0'))
    s.rect(26, 11, 4, 8, INK)
    s.rect(27, 12, 2, 6, LENS_L)
    s.rect(10, 24, 2, 7, BRASS)
    s.rect(2, 29, 3, 4, BRASS_D)
    s.outline()
    return s.image((16, 61, 13, 2))


def option4():  # wooden box base, fat tube pointing up (a Dobsonian)
    s = Sprite(32, 64)
    s.rect(6, 44, 20, 16, WOOD)
    s.rect(6, 44, 20, 2, WOOD_L)
    s.rect(9, 49, 14, 8, WOOD_D)
    s.rect(4, 58, 24, 3, WOOD_D)
    s.tube(12, 44, 21, 12, 6, WHITE, WHITE, WHITE_D)
    s.tube(20, 15, 22, 7, 7, PURPLE, PURPLE_L, rgb('#4A0FB0'))  # purple top ring
    s.rect(8, 40, 4, 3, GRAY_D)  # focuser
    s.outline()
    return s.image((16, 61, 13, 2))


def option5():  # small round observatory with a dome, its slot open to the night, the telescope peeking out
    s = Sprite(64, 64)
    s.rect(10, 34, 44, 26, STONE)
    for y in (40, 46, 52):
        for x in range(10 + (y // 6 % 2) * 6, 54, 12):
            s.rect(x, y, 1, 6, STONE_D)
        s.rect(10, y, 44, 1, STONE_D)
    s.rect(10, 34, 44, 2, STONE_L)
    s.oval(32, 34, 24, 22, WHITE)
    s.rect(6, 34, 52, 30, None)
    s.rect(10, 34, 44, 26, STONE)
    s.rect(10, 34, 44, 2, STONE_L)
    for y in (40, 46, 52):
        s.rect(10, y, 44, 1, STONE_D)
    s.rect(28, 13, 9, 21, NIGHT)  # the slot
    s.px(30, 16, STAR)
    s.px(34, 22, STAR)
    s.tube(30, 30, 40, 12, 2, GRAY_L, WHITE, GRAY)
    s.rect(26, 46, 12, 14, PURPLE)  # purple door
    s.rect(27, 47, 4, 12, PURPLE_L)
    s.px(35, 53, BRASS)
    s.outline()
    return s.image((32, 61, 26, 2.5))


def option6():  # brass telescope on a stone pillar with a little stool
    s = Sprite(32, 64)
    s.rect(11, 38, 10, 22, STONE)
    s.rect(11, 38, 10, 2, STONE_L)
    s.rect(9, 57, 14, 4, STONE_D)
    s.rect(12, 34, 8, 4, GRAY_D)
    s.tube(3, 33, 27, 15, 3, BRASS, BRASS_L, BRASS_D)
    s.rect(26, 12, 4, 8, BRASS_D)
    s.rect(27, 13, 2, 6, LENS)
    s.rect(9, 27, 3, 7, PURPLE)
    s.rect(1, 32, 3, 4, GRAY_D)
    s.rect(0, 50, 7, 3, PURPLE)  # purple stool seat
    s.rect(1, 53, 1, 7, WOOD_D)
    s.rect(5, 53, 1, 7, WOOD_D)
    s.outline()
    return s.image((15, 61, 13, 2))


LOW, HIGH, R = (12, 44), (21, 10), 5


def telescope():
    s = Sprite(32, 64)
    dx, dy = HIGH[0] - LOW[0], HIGH[1] - LOW[1]
    length = math.hypot(dx, dy)
    ux, uy = dx / length, dy / length
    # The tube, its last 4 px the purple mouth ring.
    s.tube(LOW[0], LOW[1], HIGH[0], HIGH[1], R, WHITE, WHITE, WHITE_D)
    s.tube(HIGH[0] - ux * 4, HIGH[1] - uy * 4, HIGH[0], HIGH[1], R, PURPLE, PURPLE_L, rgb('#4A0FB0'))
    # The eyepiece, out to the left near the low end.
    ex, ey = round(LOW[0] + ux * length * 0.22), round(LOW[1] + uy * length * 0.22)
    s.rect(ex - R - 3, ey - 1, 5, 3, GRAY_D)
    s.rect(ex - R - 3, ey - 2, 1, 5, GRAY)
    # The tripod behind the tube, from under its middle.
    legs = Sprite(32, 64)
    tripod(legs, (round((LOW[0] + HIGH[0]) / 2), round((LOW[1] + HIGH[1]) / 2) + R + 1), WOOD, WOOD_L)
    s.under(legs)
    s.outline()
    return s.image((16, 61, 13, 2))


art = telescope()
if len(sys.argv) > 1:
    art.resize((32 * 8, 64 * 8), Image.NEAREST).save(sys.argv[1])

sheet = Image.open(TILESET).convert('RGBA')
for k in range(2):
    tile = FIRST + k
    x, y = (tile % COLUMNS) * 32, (tile // COLUMNS) * 32
    sheet.paste((0, 0, 0, 0), (x, y, x + 32, y + 32))
    sheet.paste(art.crop((0, k * 32, 32, k * 32 + 32)), (x, y))
sheet.save(TILESET, optimize=True)
print('painted tiles', FIRST, 'and', FIRST + 1)
