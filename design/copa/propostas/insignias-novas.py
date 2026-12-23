# -*- coding: utf-8 -*-
"""Draws the board of the two new fridge magnets: design/copa/propostas/2-insignias-novas.png.

One badge joins "Gude" and "Equilibrista" (the two tabletop games), another is earned by programming every lamp. Three
magnet options each, drawn with the badge sheet's own helpers (26 px, die-cut white edge, shown at 5×). Run from the
repository root with Pillow.
"""
import importlib.util
from PIL import Image, ImageDraw, ImageFont

spec = importlib.util.spec_from_file_location('magnets', 'design/copa/insignias.py')
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


def marble_and_tower():
    """A: the marble rolling beside a small stack of shapes."""
    im, d = m.canvas()
    d.rectangle((13, 16, 23, 23), fill=m.BLUE)
    d.rectangle((15, 11, 21, 15), fill=m.GREEN)
    d.polygon([(18, 5), (22, 10), (14, 10)], fill=m.YELLOW)
    d.ellipse((2, 12, 12, 22), fill=m.LIGHT_BLUE)
    d.arc((4, 14, 10, 20), 120, 300, fill=m.PURPLE, width=2)
    d.ellipse((4, 13, 6, 15), fill=m.WHITE)
    return im


def marble_on_top():
    """B: a stack of shapes with the marble balanced on top."""
    im, d = m.canvas()
    d.rectangle((4, 18, 21, 23), fill=m.BLUE)
    d.rectangle((7, 13, 18, 17), fill=m.RED)
    d.polygon([(12, 7), (17, 12), (7, 12)], fill=m.GREEN)
    d.ellipse((8, 0, 16, 8), fill=m.LIGHT_BLUE)
    d.arc((9, 1, 15, 7), 120, 300, fill=m.PURPLE, width=1)
    d.point((10, 2), fill=m.WHITE)
    return im


def game_board():
    """C: a little game board, a square of colours with a marble and a piece on it."""
    im, d = m.canvas()
    d.rectangle((2, 4, 23, 23), fill=m.CREAM)
    for i, c in enumerate((m.RED, m.YELLOW, m.BLUE, m.GREEN)):
        x, y = 3 + (i % 2) * 10, 5 + (i // 2) * 9
        d.rectangle((x, y, x + 9, y + 8), fill=c)
    d.ellipse((5, 7, 11, 13), fill=m.LIGHT_BLUE)
    d.point((6, 8), fill=m.WHITE)
    d.polygon([(18, 13), (21, 21), (15, 21)], fill=m.PURPLE)
    d.ellipse((16, 10, 20, 14), fill=m.PURPLE)
    return im


def lamp_block():
    """A: the floor lamp lit, beside a yellow block with its round knob."""
    im, d = m.canvas()
    d.polygon([(2, 9), (13, 9), (11, 2), (4, 2)], fill=(255, 226, 122, 255))
    d.rectangle((7, 9, 8, 22), fill=m.DARK)
    d.ellipse((4, 21, 11, 24), fill=m.DARK)
    d.rounded_rectangle((13, 13, 24, 19), radius=2, fill=m.YELLOW)
    d.ellipse((15, 18, 18, 21), fill=m.YELLOW)
    d.rounded_rectangle((13, 6, 24, 12), radius=2, fill=(42, 36, 110, 255))
    d.ellipse((15, 11, 18, 14), fill=(42, 36, 110, 255))
    return im


def code_bulb():
    """B: a bulb glowing inside code brackets."""
    im, d = m.canvas()
    d.ellipse((8, 4, 17, 13), fill=m.YELLOW)
    d.rectangle((10, 13, 15, 17), fill=m.GRAY)
    d.line((10, 15, 15, 15), fill=m.LIGHT_GRAY)
    d.line((5, 6, 1, 11), fill=m.PURPLE, width=2)
    d.line((1, 11, 5, 16), fill=m.PURPLE, width=2)
    d.line((20, 6, 24, 11), fill=m.PURPLE, width=2)
    d.line((24, 11, 20, 16), fill=m.PURPLE, width=2)
    d.point((10, 6), fill=m.WHITE)
    return im


def rgb_lamps():
    """C: three small lamps lit red, green and blue, like the RGB sliders."""
    im, d = m.canvas()
    for i, c in enumerate((m.RED, m.GREEN, m.BLUE)):
        x = 1 + i * 8
        d.polygon([(x, 8), (x + 7, 8), (x + 6, 3), (x + 1, 3)], fill=c)
        d.rectangle((x + 3, 8, x + 4, 20), fill=m.DARK)
        d.rectangle((x + 1, 20, x + 6, 22), fill=m.DARK)
    return im


ROWS = [
    ('Brincadeira offline', 'montar a pista de gude e empilhar as 8 formas (junta Gude e Equilibrista)',
     [('A', 'gude e pilha', marble_and_tower), ('B', 'gude em cima da pilha', marble_on_top), ('C', 'tabuleiro', game_board)]),
    ('Programador', 'programar todas as luminárias (as 5 salas)',
     [('A', 'abajur e blocos', lamp_block), ('B', 'lâmpada em código', code_bulb), ('C', 'abajures RGB', rgb_lamps)]),
]


def font(size, bold=False):
    path = '/System/Library/Fonts/Supplemental/Arial Bold.ttf' if bold else '/System/Library/Fonts/Supplemental/Arial.ttf'
    return ImageFont.truetype(path, size)


def board():
    scale, cell = 5, 210
    out = Image.new('RGBA', (40 + 3 * cell + 260, 80 + len(ROWS) * 250), (244, 244, 246, 255))
    d = ImageDraw.Draw(out)
    d.text((20, 18), 'Geladeira: 2 ímãs novos (continua com 20)', font=font(26, True), fill=m.INK)
    n = 1
    for r, (name, how, options) in enumerate(ROWS):
        y = 80 + r * 250
        d.text((20, y), name, font=font(20, True), fill=m.INK)
        d.text((20, y + 28), how, font=font(14), fill=m.DARK)
        for i, (letter, label, draw) in enumerate(options):
            x = 20 + i * cell
            magnet = m.die_cut(draw()).resize(((m.SIZE + 2) * scale, (m.SIZE + 2) * scale), Image.NEAREST)
            out.alpha_composite(magnet, (x + 20, y + 56))
            d.text((x + 4, y + 56), str(n), font=font(22, True), fill=m.RED)
            d.text((x + 20 + magnet.width // 2, y + 56 + magnet.height + 14), label, font=font(14), fill=m.DARK, anchor='mm')
            n += 1
    return out


if __name__ == '__main__':
    board().convert('RGB').save('design/copa/propostas/2-insignias-novas.png')
