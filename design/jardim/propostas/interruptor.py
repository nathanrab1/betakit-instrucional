# -*- coding: utf-8 -*-
"""Draws the board of day/night switch designs: design/jardim/propostas/11-interruptor.png.

Each design is drawn on a copy of the real wall tile beside the entrance (taken from a screenshot of the map, the wall's
line along its top and grass below), in its day and its night position, enlarged six times. Run from the repository
root with Pillow: python design/jardim/propostas/interruptor.py <screenshot.png> (the map at zoom 2 with the
entrance's left wall tile at 512, 224).
"""
import sys
from PIL import Image, ImageDraw, ImageFont

INK = (13, 14, 18, 255)
WHITE = (246, 246, 248, 255)
SHADE = (205, 204, 214, 255)
PURPLE = (109, 24, 255, 255)
LILAC = (155, 107, 224, 255)
YELLOW = (250, 208, 29, 255)
GOLD = (232, 170, 20, 255)
GRAY = (142, 138, 153, 255)
DARK = (58, 56, 66, 255)
NAVY = (22, 32, 80, 255)
WOOD = (168, 106, 58, 255)
SUN = (250, 208, 29, 255)
MOON = (214, 212, 222, 255)


def rect(d, x0, y0, x1, y1, fill):
    d.rectangle((x0, y0, x1, y1), fill=fill)


def outline_box(d, x0, y0, x1, y1, fill):
    rect(d, x0, y0, x1, y1, INK)
    rect(d, x0 + 1, y0 + 1, x1 - 1, y1 - 1, fill)


def plate(d, night):
    """1. A white wall plate with a purple rocker: up for day, down for night, a small sun or moon above."""
    rect(d, 11, 4, 22, 21, (0, 0, 0, 60))
    outline_box(d, 10, 3, 21, 20, WHITE)
    rect(d, 11, 19, 20, 19, SHADE)
    outline_box(d, 13, 7, 18, 16, SHADE)
    if night:
        outline_box(d, 13, 11, 18, 16, PURPLE)
        rect(d, 14, 12, 17, 12, LILAC)
    else:
        outline_box(d, 13, 7, 18, 12, PURPLE)
        rect(d, 14, 8, 17, 8, LILAC)
    # The sign under it.
    if night:
        d.point([(15, 23), (16, 23), (14, 24), (15, 25), (16, 25)], fill=MOON)
    else:
        rect(d, 15, 23, 16, 24, SUN)
        d.point([(14, 22), (17, 22), (14, 25), (17, 25)], fill=SUN)


def lever(d, night):
    """2. A purple box with a yellow lever: to the left for day, to the right for night."""
    rect(d, 9, 4, 23, 19, (0, 0, 0, 60))
    outline_box(d, 8, 3, 22, 18, PURPLE)
    rect(d, 9, 4, 9, 17, LILAC)
    outline_box(d, 11, 11, 19, 15, DARK)
    if night:
        d.line((15, 13, 20, 6), fill=INK, width=3)
        d.line((15, 13, 20, 6), fill=YELLOW, width=1)
        outline_box(d, 19, 4, 22, 7, YELLOW)
        d.point([(10, 6), (11, 5), (10, 4)], fill=MOON)
    else:
        d.line((15, 13, 10, 6), fill=INK, width=3)
        d.line((15, 13, 10, 6), fill=YELLOW, width=1)
        outline_box(d, 8, 4, 11, 7, YELLOW)
        rect(d, 19, 5, 20, 6, SUN)


def button(d, night):
    """3. A round button on a small wooden plaque: yellow and lit for day, navy with a moon for night."""
    rect(d, 9, 4, 23, 21, (0, 0, 0, 60))
    outline_box(d, 8, 3, 22, 20, WOOD)
    rect(d, 9, 4, 9, 19, (201, 139, 85, 255))
    d.ellipse((10, 6, 20, 16), fill=INK)
    d.ellipse((11, 7, 19, 15), fill=NAVY if night else YELLOW)
    if night:
        d.point([(14, 9), (13, 10), (13, 11), (13, 12), (14, 13), (15, 13)], fill=MOON)
    else:
        d.point([(13, 9), (13, 10)], fill=WHITE)
    rect(d, 13, 18, 17, 18, GOLD if not night else LILAC)


DESIGNS = [('Plaquinha com tecla', 'tecla roxa: em cima dia, embaixo noite', plate),
           ('Caixa com alavanca', 'alavanca amarela: esquerda dia, direita noite', lever),
           ('Botão redondo', 'na plaquinha de madeira: sol / lua', button)]


def font(size, bold=False):
    path = '/System/Library/Fonts/Supplemental/Arial Bold.ttf' if bold else '/System/Library/Fonts/Supplemental/Arial.ttf'
    try:
        return ImageFont.truetype(path, size)
    except OSError:
        return ImageFont.load_default()


def main(shot_path):
    wall = Image.open(shot_path).convert('RGBA').crop((512, 224, 576, 288)).resize((32, 32), Image.NEAREST)
    scale = 6
    cell = 32 * scale
    out = Image.new('RGBA', (60 + len(DESIGNS) * (2 * cell + 60), cell + 160), (244, 244, 246, 255))
    d = ImageDraw.Draw(out)
    d.text((20, 16), 'Interruptor dia/noite na parede da entrada: escolha um', font=font(26, True), fill=INK)
    for i, (name, how, draw) in enumerate(DESIGNS):
        x = 30 + i * (2 * cell + 60)
        for j, night in enumerate((False, True)):
            tile = wall.copy()
            draw(ImageDraw.Draw(tile, 'RGBA'), night)
            if night:
                dark = Image.new('RGBA', tile.size, (20, 26, 70, 110))
                tile = Image.alpha_composite(tile, dark)
            out.alpha_composite(tile.resize((cell, cell), Image.NEAREST), (x + j * (cell + 10), 70))
            d.text((x + j * (cell + 10) + cell // 2, 70 + cell + 14), 'noite' if night else 'dia', font=font(15), fill=DARK, anchor='mm')
        d.text((x + 4, 74), str(i + 1), font=font(26, True), fill=(226, 54, 58, 255))
        d.text((x + cell + 5, 70 + cell + 48), name, font=font(19, True), fill=INK, anchor='mm')
        d.text((x + cell + 5, 70 + cell + 74), how, font=font(14), fill=DARK, anchor='mm')
    out.convert('RGB').save('design/jardim/propostas/11-interruptor.png')


if __name__ == '__main__':
    main(sys.argv[1])
