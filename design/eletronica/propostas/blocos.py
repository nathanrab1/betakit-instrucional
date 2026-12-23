# -*- coding: utf-8 -*-
"""Draws the board of block styles for the lamp's editor: design/eletronica/propostas/3-blocos.png.

Three styles, each showing a small program (a day stack and a night stack), drawn at 2× with Pillow: the notch on
top of a block and the tab under it fit into each other. Run from the repository root with Pillow.
"""
from PIL import Image, ImageDraw, ImageFont

S = 2
INK = (13, 14, 18, 255)
WHITE = (255, 255, 255, 255)
BG = (255, 255, 255, 255)


def font(size, bold=True):
    path = '/System/Library/Fonts/Supplemental/Arial Bold.ttf' if bold else '/System/Library/Fonts/Supplemental/Arial.ttf'
    return ImageFont.truetype(path, size * S)


def shade(c, k):
    return tuple(max(0, min(255, int(v * k))) for v in c[:3]) + (255,)


def icon(d, kind, x, y, color):
    """A 16 px icon at (x, y): sun, moon, bulb on, bulb off."""
    x, y = x * S, y * S
    u = S
    if kind == 'day':
        d.ellipse((x + 4 * u, y + 4 * u, x + 12 * u, y + 12 * u), fill=color)
        for dx, dy in ((8, 0), (8, 14), (0, 8), (14, 8), (2, 2), (13, 13), (2, 13), (13, 2)):
            d.rectangle((x + dx * u, y + dy * u, x + (dx + 1.6) * u, y + (dy + 1.6) * u), fill=color)
    elif kind == 'night':
        d.ellipse((x + 2 * u, y + 2 * u, x + 14 * u, y + 14 * u), fill=color)
        d.ellipse((x + 6 * u, y, x + 17 * u, y + 11 * u), fill=None)
        return 'moon'
    elif kind == 'on':
        d.ellipse((x + 3 * u, y + 1 * u, x + 13 * u, y + 11 * u), fill=color)
        d.rectangle((x + 6 * u, y + 11 * u, x + 10 * u, y + 15 * u), fill=shade(color, 0.6))
    else:
        d.ellipse((x + 3 * u, y + 1 * u, x + 13 * u, y + 11 * u), outline=color, width=2 * u)
        d.rectangle((x + 6 * u, y + 11 * u, x + 10 * u, y + 15 * u), fill=color)


def moon(d, x, y, color, behind):
    x, y = x * S, y * S
    d.ellipse((x + 2 * S, y + 2 * S, x + 14 * S, y + 14 * S), fill=color)
    d.ellipse((x + 6 * S, y - 1 * S, x + 17 * S, y + 10 * S), fill=behind)


# ---- Style 1: Scratch-like, a notch cut into the top and a matching tab under, a darker bottom edge.
def block_scratch(d, x, y, w, kind, color, text, hat=False, swatch=None, text_color=WHITE):
    h = 40
    nx, nw, nd = 16, 24, 6
    pts = []
    if hat:
        pts += [(x, y + 8)]
        steps = 16
        for i in range(steps + 1):
            t = i / steps
            import math
            pts.append((x + t * 90, y + 8 - math.sin(t * math.pi) * 16))
        pts += [(x + w - 6, y + 8), (x + w, y + 14)]
    else:
        pts += [(x, y + 4), (x + 4, y), (x + nx, y), (x + nx + 6, y + nd), (x + nx + nw - 6, y + nd), (x + nx + nw, y), (x + w - 4, y), (x + w, y + 4)]
    pts += [(x + w, y + h - 4), (x + w - 4, y + h), (x + nx + nw, y + h), (x + nx + nw - 6, y + h + nd), (x + nx + 6, y + h + nd), (x + nx, y + h), (x + 4, y + h), (x, y + h - 4)]
    P = [(px * S, py * S) for px, py in pts]
    d.polygon(P, fill=color)
    # darker bottom edge
    d.line([(px, py) for px, py in P[-8:-1]], fill=shade(color, 0.75), width=3 * S)
    d.polygon(P, outline=shade(color, 0.6), width=S)
    icon_kind = kind
    if kind == 'night':
        moon(d, x + 12, y + 12, (255, 236, 150, 255), color)
    else:
        icon(d, icon_kind, x + 12, y + 12, text_color if kind != 'day' else (255, 226, 90, 255))
    d.text(((x + 36) * S, (y + 20) * S), text, font=font(15), fill=text_color, anchor='lm')
    if swatch:
        d.ellipse(((x + w - 30) * S, (y + 9) * S, (x + w - 8) * S, (y + 31) * S), fill=swatch, outline=WHITE, width=2 * S)


# ---- Style 2: pixel, like the map: ink outline, stepped corners, square notch, a light top line.
def block_pixel(d, x, y, w, kind, color, text, hat=False, swatch=None, text_color=WHITE):
    h = 40
    nx, nw, nd = 14, 20, 5
    top = []
    if hat:
        top = [(x, y + 8), (x + 4, y + 8), (x + 4, y + 2), (x + 10, y + 2), (x + 10, y - 4), (x + 70, y - 4), (x + 70, y + 2), (x + 76, y + 2), (x + 76, y + 8), (x + w, y + 8)]
    else:
        top = [(x, y + 2), (x + 2, y + 2), (x + 2, y), (x + nx, y), (x + nx, y + nd), (x + nx + nw, y + nd), (x + nx + nw, y), (x + w - 2, y), (x + w - 2, y + 2), (x + w, y + 2)]
    bottom = [(x + w, y + h - 2), (x + w - 2, y + h - 2), (x + w - 2, y + h), (x + nx + nw, y + h), (x + nx + nw, y + h + nd), (x + nx, y + h + nd), (x + nx, y + h), (x + 2, y + h), (x + 2, y + h - 2), (x, y + h - 2)]
    P = [(px * S, py * S) for px, py in top + bottom]
    d.polygon(P, fill=color, outline=INK, width=2 * S)
    hi = shade(color, 1.25)
    ty = (y + 10) if hat else (y + 3)
    d.line(((x + 3) * S, ty * S, (x + w - 4) * S, ty * S), fill=hi, width=2 * S)
    if kind == 'night':
        moon(d, x + 10, y + 13, (255, 226, 90, 255), color)
    else:
        icon(d, kind, x + 10, y + 13, text_color if kind != 'day' else (255, 226, 90, 255))
    d.text(((x + 34) * S, (y + 22) * S), text, font=font(15), fill=text_color, anchor='lm')
    if swatch:
        d.rectangle(((x + w - 28) * S, (y + 12) * S, (x + w - 10) * S, (y + 30) * S), fill=swatch, outline=INK, width=2 * S)


# ---- Style 3: soft and round, a round knob on top fitting a round hollow, white text, a soft shadow.
def block_round(d, x, y, w, kind, color, text, hat=False, swatch=None, text_color=WHITE):
    h = 40
    r = 10
    d.rounded_rectangle(((x + 2) * S, (y + 4) * S, (x + w + 2) * S, (y + h + 4) * S), radius=r * S, fill=(0, 0, 0, 40))
    if hat:
        d.pieslice((x * S, (y - 12) * S, (x + 96) * S, (y + 28) * S), 180, 360, fill=color)
    d.rounded_rectangle((x * S, y * S, (x + w) * S, (y + h) * S), radius=r * S, fill=color)
    d.ellipse(((x + 18) * S, (y + h - 6) * S, (x + 34) * S, (y + h + 6) * S), fill=color)
    if kind == 'night':
        moon(d, x + 12, y + 12, (255, 226, 90, 255), color)
    else:
        icon(d, kind, x + 12, y + 12, text_color if kind != 'day' else (255, 226, 90, 255))
    d.text(((x + 36) * S, (y + 20) * S), text, font=font(15), fill=text_color, anchor='lm')
    if swatch:
        d.ellipse(((x + w - 30) * S, (y + 9) * S, (x + w - 8) * S, (y + 31) * S), fill=swatch, outline=WHITE, width=3 * S)


# Colours: events in the kit's blue (day) and deep night blue-purple; actions warm yellow (acender) and slate (apagar).
COLORS = {
    'day': (2, 84, 255, 255),
    'night': (42, 36, 110, 255),
    'on': (250, 208, 29, 255),
    'off': (92, 96, 112, 255),
}
TEXT = {'day': WHITE, 'night': WHITE, 'on': INK, 'off': WHITE}
LABEL = {'day': 'quando ficar dia', 'night': 'quando ficar noite', 'on': 'acender', 'off': 'apagar'}


def program(draw, ox, oy, d):
    # Drawn from the bottom up, so each block's tab lies over the block under it.
    w = 196
    blocks = [('day', None, 0), ('off', None, 40), ('night', None, 124), ('on', (255, 226, 122, 255), 164), ('off', None, 204), ('on', (40, 120, 255, 255), 244)]
    for kind, sw, dy in reversed(blocks):
        draw(d, ox, oy + 20 + dy, w, kind, COLORS[kind], LABEL[kind], hat=kind in ('day', 'night'), swatch=sw, text_color=TEXT[kind])


STYLES = [('Encaixe de quebra-cabeça', 'dente em cima, entalhe embaixo, borda mais escura', block_scratch),
          ('Pixel, como o mapa', 'contorno preto, cantos em degrau, ícones', block_pixel),
          ('Redondinho', 'cantos redondos, bolinha de encaixe, sombra suave', block_round)]


def board():
    cw, ch = 300, 420
    out = Image.new('RGBA', ((40 + len(STYLES) * cw) * S, (ch + 140) * S), (180, 180, 199, 255))
    d = ImageDraw.Draw(out)
    d.text((20 * S, 16 * S), 'Blocos do abajur: escolha um estilo', font=font(22), fill=INK)
    for i, (name, how, draw) in enumerate(STYLES):
        x = 20 + i * cw
        d.rectangle((x * S, 60 * S, (x + cw - 20) * S, (60 + ch) * S), fill=BG, outline=INK, width=3 * S)
        program(draw, x + 30, 80, d)
        d.rectangle(((x + 8) * S, 68 * S, (x + 36) * S, 96 * S), fill=WHITE, outline=INK, width=2 * S)
        d.text(((x + 22) * S, 82 * S), str(i + 1), font=font(18), fill=(226, 54, 58, 255), anchor='mm')
        d.text((x * S, (ch + 76) * S), name, font=font(16), fill=INK)
        d.text((x * S, (ch + 100) * S), how, font=font(12, False), fill=(40, 40, 48, 255))
    return out.resize((out.width // S * 1, out.height // S * 1), Image.LANCZOS) if False else out


if __name__ == '__main__':
    board().convert('RGB').save('design/eletronica/propostas/3-blocos.png')
