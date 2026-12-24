# -*- coding: utf-8 -*-
"""Draws the board of the lamp's two new blocks, loop and wait: design/eletronica/propostas/4-blocos-controle.png.

Three loop blocks (1–3) and two ways of setting the wait's time (4–5), all in the chosen round style (style 3 of
3-blocos.png), each inside a small night program. Run from the repository root with Pillow.
"""
import importlib.util
import math
from PIL import Image, ImageDraw

spec = importlib.util.spec_from_file_location('blocos', 'design/eletronica/propostas/blocos.py')
b = importlib.util.module_from_spec(spec)
spec.loader.exec_module(b)
S, INK, WHITE = b.S, b.INK, b.WHITE
ORANGE = (242, 138, 46, 255)
TEAL = (22, 150, 140, 255)
W = 196


def loop_icon(d, x, y, color):
    x, y = x * S, y * S
    d.arc((x + 1 * S, y + 1 * S, x + 15 * S, y + 15 * S), 40, 330, fill=color, width=3 * S)
    tx, ty = x + 14 * S, y + 4 * S
    d.polygon([(tx - 4 * S, ty - 3 * S), (tx + 3 * S, ty - 3 * S), (tx + 1 * S, ty + 5 * S)], fill=color)


def clock_icon(d, x, y, color, behind):
    x, y = x * S, y * S
    d.ellipse((x + 1 * S, y + 1 * S, x + 15 * S, y + 15 * S), fill=color)
    d.line((x + 8 * S, y + 8 * S, x + 8 * S, y + 4 * S), fill=behind, width=2 * S)
    d.line((x + 8 * S, y + 8 * S, x + 11 * S, y + 9 * S), fill=behind, width=2 * S)


def shadow(d, box):
    x0, y0, x1, y1 = box
    d.rounded_rectangle(((x0 + 2) * S, (y0 + 4) * S, (x1 + 2) * S, (y1 + 4) * S), radius=10 * S, fill=(0, 0, 0, 40))


def pill(d, x, y, text, w=44):
    d.rounded_rectangle((x * S, (y + 9) * S, (x + w) * S, (y + 31) * S), radius=11 * S, fill=WHITE)
    d.text(((x + w / 2) * S, (y + 20) * S), text, font=b.font(14), fill=INK, anchor='mm')


def flat(d, x, y, kind, swatch=None, label=None, extra=None):
    """One plain block (hat or action) of the old set, or the wait block (`extra` draws its value)."""
    if kind == 'wait':
        h = 40
        shadow(d, (x, y, x + W, y + h))
        d.rounded_rectangle((x * S, y * S, (x + W) * S, (y + h) * S), radius=10 * S, fill=TEAL)
        d.ellipse(((x + 18) * S, (y + h - 6) * S, (x + 34) * S, (y + h + 6) * S), fill=TEAL)
        clock_icon(d, x + 12, y + 12, WHITE, TEAL)
        d.text(((x + 36) * S, (y + 20) * S), label or 'esperar', font=b.font(15), fill=WHITE, anchor='lm')
        if extra:
            extra(d, x, y)
        return h
    b.block_round(d, x, y, W, kind, b.COLORS[kind], b.LABEL[kind], hat=kind in ('day', 'night'), swatch=swatch, text_color=b.TEXT[kind])
    return 40


def wait_pill(value):
    def draw(d, x, y):
        d.text(((x + 104) * S, (y + 20) * S), '', font=b.font(15))
        pill(d, x + 104, y, value, 48)
        d.text(((x + 158) * S, (y + 20) * S), 's', font=b.font(15), fill=WHITE, anchor='lm')
    return draw


def c_block(d, x, y, inner_h, label, value=None, forever=False):
    """A C-shaped loop: a top arm with its label, a spine on the left, the blocks inside, and a bottom arm."""
    top, spine, bottom = 40, 16, 24
    h = top + inner_h + bottom
    shadow(d, (x, y, x + W, y + h))
    d.rounded_rectangle((x * S, y * S, (x + W) * S, (y + top) * S), radius=10 * S, fill=ORANGE)
    d.rectangle((x * S, (y + 10) * S, (x + spine) * S, (y + h - 10) * S), fill=ORANGE)
    d.rounded_rectangle((x * S, (y + h - bottom) * S, (x + W) * S, (y + h) * S), radius=10 * S, fill=ORANGE)
    d.ellipse(((x + 18) * S, (y + h - 6) * S, (x + 34) * S, (y + h + 6) * S), fill=ORANGE)
    loop_icon(d, x + 12, y + 12, WHITE)
    d.text(((x + 36) * S, (y + 20) * S), label, font=b.font(15), fill=WHITE, anchor='lm')
    if value:
        pill(d, x + 104, y, value, 30)
        d.text(((x + 140) * S, (y + 20) * S), 'vezes', font=b.font(15), fill=WHITE, anchor='lm')
    if forever:
        d.text(((x + W - 12) * S, (y + h - bottom / 2) * S), '∞', font=b.font(16), fill=WHITE, anchor='rm')
    return h


def program_c(d, x, y, label, value=None, forever=False):
    inner = [('on', (255, 226, 122, 255)), ('wait', None), ('off', None), ('wait', None)]
    inner_h = 40 * len(inner)
    blocks_y = y + 20 + 40 + 40
    # Bottom up: the loop first (its arms under), then the blocks inside it from the last, then the hat.
    c_block(d, x, y + 20 + 40, inner_h, label, value, forever)
    for i, (kind, sw) in reversed(list(enumerate(inner))):
        flat(d, x + 16, blocks_y + i * 40, kind, sw, extra=wait_pill('0,5'))
    flat(d, x, y + 20, 'night')


def program_end(d, x, y):
    seq = [('on', (255, 226, 122, 255)), ('wait', None), ('off', None), ('wait', None)]
    end_y = y + 20 + 40 + 40 * len(seq)
    h = 40
    shadow(d, (x, end_y, x + W, end_y + h))
    d.rounded_rectangle((x * S, end_y * S, (x + W) * S, (end_y + h) * S), radius=10 * S, fill=ORANGE)
    loop_icon(d, x + 12, end_y + 12, WHITE)
    d.text(((x + 36) * S, (end_y + 20) * S), 'repetir do começo', font=b.font(15), fill=WHITE, anchor='lm')
    for i, (kind, sw) in reversed(list(enumerate(seq))):
        flat(d, x, y + 60 + i * 40, kind, sw, extra=wait_pill('0,5'))
    flat(d, x, y + 20, 'night')
    # an arrow back up the right side, to the first action
    ax = (x + W + 12) * S
    d.line((ax - 8 * S, (end_y + 20) * S, ax, (end_y + 20) * S, ax, (y + 80) * S, ax - 8 * S, (y + 80) * S), fill=ORANGE, width=3 * S)
    d.polygon([(ax - 12 * S, (y + 80) * S), (ax - 5 * S, (y + 75) * S), (ax - 5 * S, (y + 85) * S)], fill=ORANGE)


def wait_inline(d, x, y):
    """The wait block with its own slider: label and value on top, the track below inside the block."""
    h = 60
    shadow(d, (x, y, x + W, y + h))
    d.rounded_rectangle((x * S, y * S, (x + W) * S, (y + h) * S), radius=10 * S, fill=TEAL)
    d.ellipse(((x + 18) * S, (y + h - 6) * S, (x + 34) * S, (y + h + 6) * S), fill=TEAL)
    clock_icon(d, x + 12, y + 10, WHITE, TEAL)
    d.text(((x + 36) * S, (y + 18) * S), 'esperar 0,5 s', font=b.font(15), fill=WHITE, anchor='lm')
    t0, t1, ty = x + 16, x + W - 16, y + 42
    d.rounded_rectangle((t0 * S, (ty - 3) * S, t1 * S, (ty + 3) * S), radius=3 * S, fill=(255, 255, 255, 110))
    k = t0 + (t1 - t0) * (0.5 - 0.1) / 0.9
    d.rounded_rectangle((t0 * S, (ty - 3) * S, k * S, (ty + 3) * S), radius=3 * S, fill=WHITE)
    d.ellipse(((k - 8) * S, (ty - 8) * S, (k + 8) * S, (ty + 8) * S), fill=WHITE, outline=INK, width=2 * S)
    return h


def popover(d, x, y):
    """The pill's slider, opened under the block like the colour mixer: 0,1 to 1,0 s in steps of 0,1."""
    pw, ph = 220, 74
    d.polygon([((x + 120) * S, (y - 8) * S), ((x + 112) * S, y * S), ((x + 128) * S, y * S)], fill=WHITE)
    d.rounded_rectangle((x * S, y * S, (x + pw) * S, (y + ph) * S), radius=10 * S, fill=WHITE, outline=INK, width=2 * S)
    d.text(((x + 14) * S, (y + 18) * S), 'tempo: 0,5 s', font=b.font(13), fill=INK, anchor='lm')
    t0, t1, ty = x + 18, x + pw - 18, y + 44
    d.rounded_rectangle((t0 * S, (ty - 3) * S, t1 * S, (ty + 3) * S), radius=3 * S, fill=(214, 212, 222, 255))
    k = t0 + (t1 - t0) * (0.5 - 0.1) / 0.9
    d.rounded_rectangle((t0 * S, (ty - 3) * S, k * S, (ty + 3) * S), radius=3 * S, fill=TEAL)
    for i in range(10):
        tx = t0 + (t1 - t0) * i / 9
        d.line((tx * S, (ty + 8) * S, tx * S, (ty + 11) * S), fill=(142, 138, 153, 255), width=S)
    d.ellipse(((k - 8) * S, (ty - 8) * S, (k + 8) * S, (ty + 8) * S), fill=WHITE, outline=INK, width=2 * S)
    d.text((t0 * S, (ty + 20) * S), '0,1', font=b.font(10, False), fill=INK, anchor='mm')
    d.text((t1 * S, (ty + 20) * S), '1,0', font=b.font(10, False), fill=INK, anchor='mm')


def board():
    cw, ch = 300, 380
    cols = 3
    H = 60 + ch + 90 + 40 + 260 + 90
    out = Image.new('RGBA', ((40 + cols * cw) * S, H * S), (180, 180, 199, 255))
    d = ImageDraw.Draw(out)
    d.text((20 * S, 16 * S), 'Blocos novos: repetir e esperar', font=b.font(22), fill=INK)

    def card(i, x, y, h, n, name, how):
        d.rectangle((x * S, y * S, (x + cw - 20) * S, (y + h) * S), fill=WHITE, outline=INK, width=3 * S)
        d.rectangle(((x + 8) * S, (y + 8) * S, (x + 36) * S, (y + 36) * S), fill=WHITE, outline=INK, width=2 * S)
        d.text(((x + 22) * S, (y + 22) * S), str(n), font=b.font(18), fill=(226, 54, 58, 255), anchor='mm')
        d.text((x * S, (y + h + 14) * S), name, font=b.font(16), fill=INK)
        d.text((x * S, (y + h + 38) * S), how, font=b.font(12, False), fill=(40, 40, 48, 255))

    loops = [
        ('repetir N vezes', 'abraça os blocos; número de 2 a 10', lambda d, x, y: program_c(d, x, y, 'repetir', '3')),
        ('repetir sempre', 'abraça os blocos; até virar dia/noite', lambda d, x, y: program_c(d, x, y, 'repetir sempre', forever=True)),
        ('repetir do começo', 'vai no fim da pilha, sem abraçar', program_end),
    ]
    for i, (name, how, draw) in enumerate(loops):
        x = 20 + i * cw
        card(i, x, 60, ch, i + 1, name, how)
        draw(d, x + 40, 90)

    y2 = 60 + ch + 90 + 40
    d.text((20 * S, (y2 - 34) * S), 'Esperar: como escolher o tempo (0,1 a 1,0 s, de 0,1 em 0,1)', font=b.font(16), fill=INK)
    x = 20
    card(3, x, y2, 260, 4, 'número que abre um slider', 'toca no número, abre embaixo como a cor')
    flat(d, x + 40, y2 + 50, 'wait', extra=wait_pill('0,5'))
    popover(d, x + 30, y2 + 110)
    x = 20 + cw
    card(4, x, y2, 260, 5, 'slider dentro do bloco', 'sempre à vista; bloco mais alto')
    wait_inline(d, x + 40, y2 + 60)
    return out


if __name__ == '__main__':
    board().convert('RGB').save('design/eletronica/propostas/4-blocos-controle.png')
