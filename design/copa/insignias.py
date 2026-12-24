# -*- coding: utf-8 -*-
"""Draws the 20 fridge magnets (badges): on a numbered board, design/copa/propostas/1-insignias.png, and in one row
for the game, public/badges/magnets.png (28 × 28 px each, shadow included, in the order of `src/badges/badges.ts`).

Each magnet is drawn in its own colours on a 26 × 26 px canvas and then die-cut: every empty pixel touching the drawing
gets the ink outline, and a soft shadow falls down and to the right, as a magnet on the fridge door. Run from the
repository root with Pillow.
"""
from PIL import Image, ImageDraw, ImageFont

INK = (13, 14, 18, 255)
WHITE = (255, 255, 255, 255)
CREAM = (243, 230, 196, 255)
YELLOW = (250, 208, 29, 255)
GOLD = (232, 170, 20, 255)
BLUE = (2, 84, 255, 255)
LIGHT_BLUE = (127, 200, 248, 255)
PURPLE = (109, 24, 255, 255)
LILAC = (155, 107, 224, 255)
RED = (226, 54, 58, 255)
GREEN = (42, 157, 75, 255)
LEAF = (123, 216, 143, 255)
BROWN = (168, 106, 58, 255)
DARK_BROWN = (122, 71, 34, 255)
CARAMEL = (214, 140, 62, 255)
ORANGE = (242, 140, 40, 255)
PINK = (244, 154, 193, 255)
GRAY = (142, 138, 153, 255)
LIGHT_GRAY = (214, 212, 222, 255)
DARK = (58, 56, 66, 255)
NAVY = (22, 32, 80, 255)

SIZE = 26


def canvas():
    image = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    return image, ImageDraw.Draw(image)


def dot(d, x, y, color):
    d.point((x, y), fill=color)


def die_cut(image):
    """The ink outline around the drawing, and the magnet's shadow."""
    out = image.copy()
    px = image.load()
    o = out.load()
    for y in range(SIZE):
        for x in range(SIZE):
            if px[x, y][3]:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < SIZE and 0 <= ny < SIZE and px[nx, ny][3]:
                    o[x, y] = INK
                    break
    shadow = Image.new('RGBA', (SIZE + 2, SIZE + 2), (0, 0, 0, 0))
    mask = out.split()[3].point(lambda a: 70 if a else 0)
    shadow.paste((60, 58, 70, 255), (2, 2), mask)
    shadow.alpha_composite(out, (0, 0))
    return shadow


def coffee():
    im, d = canvas()
    d.rectangle((5, 10, 16, 20), fill=RED)
    d.rectangle((6, 21, 15, 21), fill=RED)
    d.rectangle((5, 10, 16, 11), fill=DARK_BROWN)
    d.rectangle((17, 12, 20, 18), fill=RED)
    d.rectangle((17, 14, 18, 16), fill=(0, 0, 0, 0))
    d.rectangle((7, 13, 8, 19), fill=(240, 110, 110, 255))
    for x, y in ((8, 7), (9, 6), (8, 5), (9, 4), (13, 7), (14, 6), (13, 5), (14, 4)):
        dot(d, x, y, LIGHT_GRAY)
    return im


def paw():
    im, d = canvas()
    d.ellipse((7, 12, 18, 21), fill=CARAMEL)
    for box in ((4, 8, 8, 13), (8, 4, 12, 9), (13, 4, 17, 9), (17, 8, 21, 13)):
        d.ellipse(box, fill=CARAMEL)
    d.ellipse((9, 14, 13, 17), fill=(236, 178, 110, 255))
    return im


def watering_can():
    im, d = canvas()
    d.rectangle((6, 10, 16, 20), fill=GREEN)
    d.rectangle((7, 11, 8, 19), fill=LEAF)
    d.line((16, 13, 22, 7), fill=GREEN, width=2)
    d.rectangle((21, 5, 23, 8), fill=GREEN)
    d.arc((2, 8, 10, 18), 90, 270, fill=GREEN, width=2)
    d.rectangle((8, 8, 14, 9), fill=GREEN)
    for x, y in ((23, 11), (22, 14), (24, 15)):
        dot(d, x, y, LIGHT_BLUE)
        dot(d, x, y + 1, BLUE)
    return im


def coin():
    im, d = canvas()
    d.ellipse((3, 3, 22, 22), fill=GOLD)
    d.ellipse((5, 5, 20, 20), fill=YELLOW)
    d.ellipse((8, 8, 17, 17), fill=GOLD)
    d.ellipse((9, 9, 16, 16), fill=YELLOW)
    d.line((7, 6, 6, 8), fill=WHITE)
    # A small heart pressed in the middle.
    for x, y in ((11, 11), (14, 11), (10, 12), (11, 12), (12, 12), (13, 12), (14, 12), (15, 12), (11, 13), (12, 13), (13, 13), (14, 13), (12, 14), (13, 14)):
        dot(d, x, y, GOLD)
    return im


def compass():
    im, d = canvas()
    d.ellipse((3, 3, 22, 22), fill=BLUE)
    d.ellipse((5, 5, 20, 20), fill=WHITE)
    d.polygon([(12, 6), (14, 12), (11, 12)], fill=RED)
    d.polygon([(13, 19), (11, 13), (14, 13)], fill=GRAY)
    d.rectangle((12, 12, 13, 13), fill=INK)
    for x, y in ((12, 1), (13, 1), (12, 2), (13, 2)):
        dot(d, x, y, BLUE)
    return im


def footprints():
    im, d = canvas()
    d.ellipse((3, 8, 9, 18), fill=NAVY)
    d.ellipse((4, 19, 8, 23), fill=NAVY)
    d.ellipse((14, 2, 20, 12), fill=NAVY)
    d.ellipse((15, 13, 19, 17), fill=NAVY)
    d.line((5, 10, 5, 13), fill=BLUE)
    d.line((16, 4, 16, 7), fill=BLUE)
    return im


def palette():
    im, d = canvas()
    d.ellipse((2, 4, 23, 21), fill=CREAM)
    d.ellipse((14, 13, 19, 18), fill=(0, 0, 0, 0))
    for box, color in (((5, 8, 8, 11), RED), ((9, 5, 12, 8), YELLOW), ((14, 6, 17, 9), BLUE), ((5, 13, 8, 16), GREEN), ((18, 9, 21, 12), PURPLE)):
        d.ellipse(box, fill=color)
    d.line((10, 18, 22, 23), fill=BROWN, width=2)
    return im


def vinyl():
    im, d = canvas()
    d.ellipse((2, 2, 23, 23), fill=DARK)
    d.arc((5, 5, 20, 20), 200, 250, fill=GRAY)
    d.arc((7, 7, 18, 18), 20, 70, fill=GRAY)
    d.ellipse((9, 9, 16, 16), fill=YELLOW)
    d.rectangle((12, 12, 13, 13), fill=DARK)
    d.arc((3, 3, 22, 22), 200, 235, fill=LIGHT_GRAY)
    return im


def spool_and_needle():
    """Costura (option 2 of propostas/3-insignia-costura.png): a wooden spool of pink thread, its loose end curling up
    to a needle standing beside it."""
    im, d = canvas()
    d.rectangle((2, 9, 13, 11), fill=CARAMEL)
    d.rectangle((2, 22, 13, 24), fill=CARAMEL)
    d.rectangle((4, 12, 11, 21), fill=PINK)
    for y in range(13, 21, 2):
        d.line((4, y, 11, y), fill=(232, 112, 160, 255))
    d.line((5, 12, 5, 21), fill=(250, 200, 222, 255))
    d.line((21, 1, 21, 21), fill=LIGHT_GRAY, width=2)
    d.rectangle((21, 2, 21, 4), fill=(0, 0, 0, 0))
    d.line((13, 14, 16, 10), fill=PINK)
    d.line((16, 10, 17, 5), fill=PINK)
    d.line((17, 5, 20, 3), fill=PINK)
    return im


def rgb_venn():
    """Luz: the light table's colours, three overlapping circles of light, red, green and blue, mixing to yellow, cyan
    and magenta where two meet and white where all three do."""
    im, d = canvas()
    px = im.load()
    # Each circle is one light; where lights meet their colours add up.
    centres = ((8.0, 8.5, 1), (17.0, 8.5, 2), (12.5, 16.5, 4))
    radius = 6.8
    colours = {
        1: (236, 38, 48),     # red
        2: (40, 186, 76),     # green
        4: (24, 84, 255),     # blue
        3: (255, 216, 28),    # red + green: yellow
        6: (52, 214, 250),    # green + blue: cyan
        5: (226, 56, 214),    # red + blue: magenta
        7: (255, 255, 255),   # all three: white
    }
    for y in range(SIZE):
        for x in range(SIZE):
            lights = sum(bit for cx, cy, bit in centres if (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= radius ** 2)
            if lights:
                px[x, y] = colours[lights] + (255,)
    return im


def gamepad():
    im, d = canvas()
    d.rounded_rectangle((2, 7, 23, 18), radius=4, fill=LILAC)
    d.ellipse((2, 12, 9, 21), fill=LILAC)
    d.ellipse((16, 12, 23, 21), fill=LILAC)
    d.rectangle((5, 11, 9, 11), fill=INK)
    d.rectangle((7, 9, 7, 13), fill=INK)
    d.ellipse((16, 9, 18, 11), fill=RED)
    d.ellipse((19, 12, 21, 14), fill=YELLOW)
    d.line((11, 10, 14, 10), fill=PURPLE)
    return im


def postit():
    im, d = canvas()
    d.polygon([(4, 5), (21, 5), (21, 17), (16, 22), (4, 22)], fill=YELLOW)
    d.polygon([(16, 22), (16, 17), (21, 17)], fill=GOLD)
    for y in (10, 13, 16):
        d.line((7, y, 17 if y < 16 else 13, y), fill=GOLD)
    d.ellipse((10, 2, 14, 6), fill=RED)
    dot(d, 11, 3, WHITE)
    return im


def cube():
    im, d = canvas()
    d.polygon([(12, 2), (22, 7), (12, 12), (2, 7)], fill=LIGHT_BLUE)
    d.polygon([(2, 7), (12, 12), (12, 23), (2, 18)], fill=BLUE)
    d.polygon([(22, 7), (12, 12), (12, 23), (22, 18)], fill=NAVY)
    # The laser's bolt cut across the cube's side.
    d.polygon([(18, 10), (15, 15), (17, 15), (15, 20), (20, 14), (18, 14), (20, 10)], fill=YELLOW)
    return im


def led():
    im, d = canvas()
    d.ellipse((7, 2, 17, 12), fill=RED)
    d.rectangle((7, 7, 17, 15), fill=RED)
    d.rectangle((6, 15, 18, 16), fill=(180, 30, 36, 255))
    d.line((9, 4, 9, 9), fill=(250, 150, 150, 255))
    d.rectangle((9, 17, 10, 23), fill=GRAY)
    d.rectangle((14, 17, 15, 21), fill=GRAY)
    return im


def loop():
    im, d = canvas()
    d.ellipse((3, 2, 21, 20), fill=PURPLE)
    d.ellipse((7, 6, 17, 16), fill=(0, 0, 0, 0))
    d.rectangle((0, 18, 11, 22), fill=PURPLE)
    d.rectangle((3, 17, 11, 21), fill=(0, 0, 0, 0))
    d.rectangle((1, 19, 12, 22), fill=PURPLE)
    d.polygon([(13, 16), (19, 22), (13, 25)], fill=PURPLE)
    d.arc((5, 4, 19, 18), 190, 260, fill=LILAC, width=2)
    return im


def target():
    im, d = canvas()
    d.ellipse((2, 4, 21, 23), fill=RED)
    d.ellipse((5, 7, 18, 20), fill=WHITE)
    d.ellipse((8, 10, 15, 17), fill=RED)
    d.ellipse((10, 12, 13, 15), fill=WHITE)
    d.line((12, 13, 22, 3), fill=BROWN, width=2)
    d.polygon([(19, 1), (24, 1), (24, 6)], fill=LILAC)
    return im


def kite():
    im, d = canvas()
    d.polygon([(10, 1), (18, 9), (10, 19), (2, 9)], fill=YELLOW)
    d.polygon([(10, 1), (18, 9), (10, 9)], fill=BLUE)
    d.polygon([(2, 9), (10, 9), (10, 19)], fill=BLUE)
    d.line((10, 19, 13, 21), fill=GRAY)
    d.line((13, 21, 17, 22), fill=GRAY)
    d.line((17, 22, 22, 21), fill=GRAY)
    for x, y, c in ((13, 20, RED), (18, 21, PURPLE), (22, 20, RED)):
        d.rectangle((x - 1, y, x + 1, y + 2), fill=c)
    return im


def star():
    im, d = canvas()
    d.polygon([(12, 1), (15, 9), (23, 9), (17, 14), (19, 23), (12, 18), (5, 23), (7, 14), (1, 9), (9, 9)], fill=YELLOW)
    d.line((10, 7, 9, 10), fill=WHITE)
    for x, y in ((12, 11), (15, 15), (9, 15)):
        dot(d, x, y, GOLD)
    d.line((12, 11, 15, 15), fill=GOLD)
    d.line((12, 11, 9, 15), fill=GOLD)
    return im


def marble_on_top():
    """Brincadeira offline (option 2 of propostas/2-insignias-novas.png): a stack of shapes with the marble on top."""
    im, d = canvas()
    d.rectangle((4, 18, 21, 23), fill=BLUE)
    d.rectangle((7, 13, 18, 17), fill=RED)
    d.polygon([(12, 7), (17, 12), (7, 12)], fill=GREEN)
    d.ellipse((8, 0, 16, 8), fill=LIGHT_BLUE)
    d.arc((9, 1, 15, 7), 120, 300, fill=PURPLE, width=1)
    d.point((10, 2), fill=WHITE)
    return im


def code_bulb():
    """Programador (option 5 of propostas/2-insignias-novas.png): a bulb glowing inside code brackets."""
    im, d = canvas()
    d.ellipse((8, 4, 17, 13), fill=YELLOW)
    d.rectangle((10, 13, 15, 17), fill=GRAY)
    d.line((10, 15, 15, 15), fill=LIGHT_GRAY)
    d.line((5, 6, 1, 11), fill=PURPLE, width=2)
    d.line((1, 11, 5, 16), fill=PURPLE, width=2)
    d.line((20, 6, 24, 11), fill=PURPLE, width=2)
    d.line((24, 11, 20, 16), fill=PURPLE, width=2)
    d.point((10, 6), fill=WHITE)
    return im


BADGES = [
    ('Cafezinho', 'tomar café', coffee),
    ('Amigo dos bichos', 'gata, cachorro e passarinhos', paw),
    ('Jardineiro', 'regar a árvore e cheirar flores', watering_can),
    ('Desejo', 'moedinha na fonte', coin),
    ('Explorador', 'visitar todas as salas', compass),
    ('Primeiros passos', 'terminar o tutorial', footprints),
    ('Artista', 'pintar e pendurar um quadro', palette),
    ('DJ', 'fazer e baixar uma batida', vinyl),
    ('Costura', 'bordar e vestir a blusa', spool_and_needle),
    ('Luz', 'usar a mesa de luz', rgb_venn),
    ('Gamer', 'jogar videogame na TV', gamepad),
    ('Ideias', 'ideias, módulos e mural', postit),
    ('Brincadeira offline', 'pista de gude e 8 formas', marble_on_top),
    ('Fabricação digital', 'imprimir 3D e cortar no laser', cube),
    ('Circuito', 'bancada de eletrônica', led),
    ('Looping', 'loop no balanço', loop),
    ('Arqueiro', 'rodada 3 das bolhas', target),
    ('Pipa', '30 s com a pipa no ar', kite),
    ('Programador', 'programar as luminárias', code_bulb),
    ('Astrônomo', 'guardar uma constelação', star),
]

SCALE = 5
CELL_W, CELL_H = 200, 210
COLS = 5


def font(size, bold=False):
    for path in ('/System/Library/Fonts/Supplemental/Arial Bold.ttf' if bold else '/System/Library/Fonts/Supplemental/Arial.ttf',
                 '/Library/Fonts/Arial.ttf'):
        try:
            return ImageFont.truetype(path, size)
        except OSError:
            pass
    return ImageFont.load_default()


def board():
    rows = (len(BADGES) + COLS - 1) // COLS
    out = Image.new('RGBA', (COLS * CELL_W + 40, rows * CELL_H + 90), (244, 244, 246, 255))
    d = ImageDraw.Draw(out)
    d.text((20, 18), 'Insígnias da geladeira: 20 ímãs, cada um com seu formato', font=font(26, True), fill=INK)
    for i, (name, how, draw) in enumerate(BADGES):
        cx = 20 + (i % COLS) * CELL_W
        cy = 70 + (i // COLS) * CELL_H
        magnet = die_cut(draw()).resize(((SIZE + 2) * SCALE, (SIZE + 2) * SCALE), Image.NEAREST)
        out.alpha_composite(magnet, (cx + (CELL_W - magnet.width) // 2, cy + 6))
        d.text((cx + 6, cy + 2), str(i + 1), font=font(22, True), fill=RED)
        d.text((cx + CELL_W // 2, cy + 160), name, font=font(17, True), fill=INK, anchor='mm')
        d.text((cx + CELL_W // 2, cy + 182), how, font=font(13), fill=DARK, anchor='mm')
    return out


def sheet():
    out = Image.new('RGBA', ((SIZE + 2) * len(BADGES), SIZE + 2), (0, 0, 0, 0))
    for i, (_, _, draw) in enumerate(BADGES):
        out.alpha_composite(die_cut(draw()), (i * (SIZE + 2), 0))
    return out


if __name__ == '__main__':
    import os
    board().convert('RGB').save('design/copa/propostas/1-insignias.png')
    os.makedirs('public/badges', exist_ok=True)
    sheet().save('public/badges/magnets.png')
