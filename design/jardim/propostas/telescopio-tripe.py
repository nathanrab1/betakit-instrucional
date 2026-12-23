# -*- coding: utf-8 -*-
"""Draws `9-telescopio-tripe.png`: option 4 of `8-telescopio.png` (drawn by an earlier version of this script) on a tripod, as the owner asked, in three variants.

Each option is pixel art at the map's scale (one tile is 32 px), on the real grass tile, enlarged 6 times, with its
pt-BR name. Each has a touch of brand purple, the colour of the makerspace's interactive things, and a 1 px ink
outline and a soft shadow, like the other garden items. Run from the repository root with Pillow:
    python design/jardim/propostas/telescopio.py
"""
from PIL import Image, ImageDraw, ImageFont

OUT = 'design/jardim/propostas/9-telescopio-tripe.png'
GRASS = Image.open('design/tiled/production/tilesets/architecture.png').convert('RGBA').crop((0, 0, 32, 32))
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


def fat_tube(s, low, high, r, eyepiece_side, mount):
    """Option 4's fat white tube from its low end to its high one, its last 4 px the purple mouth ring, held at its
    middle by the tripod's head (`mount`, a colour), and the gray eyepiece sticking out sideways near the low end,
    toward `eyepiece_side` (-1 left, 1 right)."""
    import math
    dx, dy = high[0] - low[0], high[1] - low[1]
    length = math.hypot(dx, dy)
    ux, uy = dx / length, dy / length
    s.tube(low[0], low[1], high[0], high[1], r, WHITE, WHITE, WHITE_D)
    s.tube(high[0] - ux * 4, high[1] - uy * 4, high[0], high[1], r, PURPLE, PURPLE_L, rgb('#4A0FB0'))
    mx, my = round((low[0] + high[0]) / 2), round((low[1] + high[1]) / 2)
    s.rect(mx - 3, my + r - 1, 7, 3, mount)
    ex, ey = round(low[0] + ux * length * 0.22), round(low[1] + uy * length * 0.22)
    left = ex + r - 1 if eyepiece_side > 0 else ex - r - 3
    s.rect(left, ey - 1, 5, 3, GRAY_D)
    s.rect(left + (4 if eyepiece_side > 0 else 0), ey - 2, 1, 5, GRAY)
    return mx, my + r + 1


def variant_a():  # option 4's tube on a wooden tripod, the eyepiece to the left
    s = Sprite(32, 64)
    legs = Sprite(32, 64)
    top = fat_tube(s, (12, 44), (21, 10), 5, -1, WOOD_D)
    tripod(legs, top, WOOD, WOOD_L)
    s.under(legs)
    s.outline()
    return s.image((16, 61, 13, 2))


def variant_b():  # the same on a gray metal tripod with a tray
    s = Sprite(32, 64)
    legs = Sprite(32, 64)
    top = fat_tube(s, (12, 44), (21, 10), 5, -1, GRAY_D)
    tripod(legs, top, GRAY, GRAY_L)
    legs.rect(9, 51, 15, 2, GRAY_D)
    s.under(legs)
    s.outline()
    return s.image((16, 61, 13, 2))


def variant_c():  # wooden tripod, the tube leaning more, the eyepiece to the right
    s = Sprite(32, 64)
    legs = Sprite(32, 64)
    top = fat_tube(s, (7, 40), (25, 14), 5, 1, WOOD_D)
    tripod(legs, top, WOOD, WOOD_L)
    s.under(legs)
    s.outline()
    return s.image((16, 61, 13, 2))


OPTIONS = [
    ('A', 'tripé de madeira', variant_a),
    ('B', 'tripé de metal', variant_b),
    ('C', 'madeira, mais inclinado', variant_c),
]


def font(size, bold=False):
    name = 'Arial Bold.ttf' if bold else 'Arial.ttf'
    try:
        return ImageFont.truetype('/System/Library/Fonts/Supplemental/' + name, size)
    except OSError:
        return ImageFont.load_default()


SCALE = 6
CELL_W, CELL_H = 64 * SCALE, 64 * SCALE
GAP = 30
W = GAP + 3 * (CELL_W + GAP)
H = 110 + (CELL_H + 70)
board = Image.new('RGB', (W, H), (246, 244, 238))
d = ImageDraw.Draw(board)
d.text((GAP, 24), 'Telescópio: opção 4 num tripé', font=font(36, True), fill=(30, 30, 30))
d.text((GAP, 70), 'O tubo branco e largo da opção 4, a boca roxa, e o visor cinza saindo de lado perto da ponta de baixo.', font=font(20), fill=(70, 70, 70))
for i, (number, name, draw) in enumerate(OPTIONS):
    art = draw()
    cell = Image.new('RGBA', (64, 64))
    for y in range(0, 64, 32):
        for x in range(0, 64, 32):
            cell.paste(GRASS, (x, y))
    cell.alpha_composite(art, ((64 - art.width) // 2, 64 - art.height))
    x = GAP + (i % 3) * (CELL_W + GAP)
    y = 110 + (i // 3) * (CELL_H + 70)
    board.paste(cell.resize((CELL_W, CELL_H), Image.NEAREST), (x, y))
    d.text((x, y + CELL_H + 10), f'{number}. {name}', font=font(24, True), fill=(30, 30, 30))
board.save(OUT)
print('wrote', OUT)
