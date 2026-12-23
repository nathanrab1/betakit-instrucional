# -*- coding: utf-8 -*-
"""Draws the board of the new "Costura" magnet: design/copa/propostas/3-insignia-costura.png.

A spool of thread with a needle, in three options, drawn with the badge sheet's own helpers (26 px, die-cut ink edge,
shown at 5×), beside the current T-shirt magnet. Run from the repository root with Pillow.
"""
import importlib.util
from PIL import Image, ImageDraw

spec = importlib.util.spec_from_file_location('magnets', 'design/copa/insignias.py')
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

THREAD = m.PINK
THREAD_DARK = (232, 112, 160, 255)
STEEL = m.LIGHT_GRAY


def spool(d, x0, x1, y0, y1):
    """A wooden spool from (x0, y0) to (x1, y1): rims top and bottom, pink thread wound between them."""
    d.rectangle((x0, y0, x1, y0 + 2), fill=m.CARAMEL)
    d.rectangle((x0, y1 - 2, x1, y1), fill=m.CARAMEL)
    d.rectangle((x0 + 2, y0 + 3, x1 - 2, y1 - 3), fill=THREAD)
    for y in range(y0 + 4, y1 - 3, 2):
        d.line((x0 + 2, y, x1 - 2, y), fill=THREAD_DARK)
    d.line((x0 + 3, y0 + 3, x0 + 3, y1 - 3), fill=(250, 200, 222, 255))


def needle(d, top, bottom):
    """A straight needle from `top` (the eye) to `bottom` (the point), two px wide."""
    d.line((*top, *bottom), fill=STEEL, width=2)


def upright():
    """A: the spool standing, the needle stuck through its thread, a loose end of thread to the eye."""
    im, d = m.canvas()
    spool(d, 3, 15, 5, 23)
    needle(d, (22, 2), (12, 18))
    d.point((21, 3), fill=(0, 0, 0, 0))
    d.line((15, 12, 18, 9), fill=THREAD)
    d.line((18, 9, 21, 4), fill=THREAD)
    return im


def threaded():
    """B: the spool tilted back, a long thread curling up to a needle standing beside it."""
    im, d = m.canvas()
    spool(d, 2, 13, 9, 24)
    needle(d, (21, 1), (21, 21))
    d.rectangle((21, 2, 21, 4), fill=(0, 0, 0, 0))
    d.line((13, 14, 16, 10), fill=THREAD)
    d.line((16, 10, 17, 5), fill=THREAD)
    d.line((17, 5, 20, 3), fill=THREAD)
    return im


def crossed():
    """C: the spool lying down, the needle crossing in front of it, a stitch of thread from its eye."""
    im, d = m.canvas()
    d.rectangle((3, 6, 5, 20), fill=m.CARAMEL)
    d.rectangle((20, 6, 22, 20), fill=m.CARAMEL)
    d.rectangle((6, 8, 19, 18), fill=THREAD)
    for x in range(8, 19, 2):
        d.line((x, 8, x, 18), fill=THREAD_DARK)
    d.line((6, 9, 19, 9), fill=(250, 200, 222, 255))
    needle(d, (3, 24), (23, 1))
    d.point((5, 22), fill=(0, 0, 0, 0))
    d.line((4, 23, 1, 20), fill=m.RED)
    d.line((1, 20, 2, 15), fill=m.RED)
    return im


OPTIONS = [
    ('agora', 'camiseta', m.shirt),
    ('A', 'carretel em pé', upright),
    ('B', 'linha até a agulha', threaded),
    ('C', 'carretel deitado', crossed),
]


def board():
    scale, cell = 5, 210
    out = Image.new('RGBA', (40 + len(OPTIONS) * cell, 300), (244, 244, 246, 255))
    d = ImageDraw.Draw(out)
    d.text((20, 18), 'Costura: rolo de linha e agulha', font=m.font(26, True), fill=m.INK)
    for i, (key, label, draw) in enumerate(OPTIONS):
        x, y = 20 + i * cell, 70
        magnet = m.die_cut(draw()).resize(((m.SIZE + 2) * scale, (m.SIZE + 2) * scale), Image.NEAREST)
        out.alpha_composite(magnet, (x + 20, y))
        d.text((x + 4, y), 'agora' if key == 'agora' else str(i), font=m.font(22, True), fill=m.DARK if key == 'agora' else m.RED)
        d.text((x + 20 + magnet.width // 2, y + magnet.height + 16), label, font=m.font(15), fill=m.DARK, anchor='mm')
    return out


if __name__ == '__main__':
    board().convert('RGB').save('design/copa/propostas/3-insignia-costura.png')
