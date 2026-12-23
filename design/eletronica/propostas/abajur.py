# -*- coding: utf-8 -*-
"""Draws the board of the programmable lamp: design/eletronica/propostas/1-abajur.png.

The spot (the Eletrônica's bottom-right corner, right of the bench, tile 8 × 14–15, marked on the room's photo
abajur-foto.png), four lamp designs of one tile by two (32 × 64 px), each off and on, and two layouts of the block
editor. Run from the repository root with Pillow.
"""
from PIL import Image, ImageDraw, ImageFont, ImageFilter

INK = (13, 14, 18, 255)
WHITE = (246, 246, 248, 255)
LIGHT = (214, 212, 222, 255)
GRAY = (142, 138, 153, 255)
DARK = (58, 56, 66, 255)
PURPLE = (109, 24, 255, 255)
LILAC = (155, 107, 224, 255)
YELLOW = (250, 208, 29, 255)
WARM = (255, 236, 150, 255)
BLUE = (2, 84, 255, 255)
WOOD = (201, 150, 96, 255)
WOOD_DARK = (150, 104, 62, 255)
PCB = (30, 120, 70, 255)
COPPER = (214, 160, 70, 255)
RED = (226, 54, 58, 255)
FLOOR = (240, 226, 160, 255)
FLOOR_LINE = (222, 200, 120, 255)
W, H = 32, 64


def font(size, bold=False):
    path = '/System/Library/Fonts/Supplemental/Arial Bold.ttf' if bold else '/System/Library/Fonts/Supplemental/Arial.ttf'
    return ImageFont.truetype(path, size)


def outline(im):
    px = im.load()
    out = im.copy()
    o = out.load()
    for y in range(im.height):
        for x in range(im.width):
            if px[x, y][3] > 60:
                continue
            if any(0 <= x + dx < im.width and 0 <= y + dy < im.height and px[x + dx, y + dy][3] > 60 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                o[x, y] = INK
    return out


def canvas():
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    return im, ImageDraw.Draw(im)


def side_table(on):
    """1. A small wooden side table with a lamp: a round purple shade on a white base."""
    im, d = canvas()
    d.rectangle((5, 40, 26, 43), fill=WOOD)
    d.rectangle((5, 44, 26, 45), fill=WOOD_DARK)
    d.rectangle((7, 46, 9, 61), fill=WOOD_DARK)
    d.rectangle((22, 46, 24, 61), fill=WOOD_DARK)
    d.rectangle((11, 34, 20, 39), fill=WHITE)
    d.rectangle((15, 26, 16, 33), fill=GRAY)
    d.polygon([(9, 26), (22, 26), (19, 14), (12, 14)], fill=WARM if on else PURPLE)
    d.line((10, 25, 21, 25), fill=YELLOW if on else LILAC)
    return outline(im)


def floor_lamp(on, tintable=False):
    """2. A tall floor lamp: a dark pole on a round foot and a wide white shade on top, glowing light yellow when on.

    `tintable`: the lit shade painted near white, for the game to tint it with the colour the lamp lights."""
    im, d = canvas()
    d.ellipse((8, 58, 23, 62), fill=DARK)
    d.rectangle((15, 20, 16, 58), fill=DARK)
    shade, rim, shine = (WARM, YELLOW, (255, 248, 205, 255)) if on else (WHITE, LIGHT, (255, 255, 255, 255))
    if on and tintable:
        shade, rim, shine = (255, 253, 244, 255), (232, 226, 200, 255), (255, 255, 255, 255)
    d.polygon([(6, 20), (25, 20), (21, 4), (10, 4)], fill=shade)
    d.line((7, 19, 24, 19), fill=rim)
    d.line((8, 18, 11, 6), fill=shine)
    d.line((22, 14, 22, 30), fill=GRAY)
    d.rectangle((21, 30, 23, 32), fill=GRAY)
    return outline(im)


def kit_lamp(on):
    """3. A lamp made from the beta kit on a stool: a green board base, wires and a big LED bulb in a purple holder."""
    im, d = canvas()
    d.rectangle((6, 44, 25, 47), fill=WOOD)
    d.rectangle((8, 48, 10, 61), fill=WOOD_DARK)
    d.rectangle((21, 48, 23, 61), fill=WOOD_DARK)
    d.rectangle((7, 37, 24, 43), fill=PCB)
    for x in range(9, 24, 3):
        d.point((x, 39), fill=COPPER)
    d.rectangle((19, 40, 22, 42), fill=DARK)
    d.point((20, 41), fill=(120, 255, 120, 255) if on else GRAY)
    d.rectangle((12, 30, 19, 36), fill=PURPLE)
    d.rectangle((13, 31, 13, 35), fill=LILAC)
    d.ellipse((9, 13, 22, 29), fill=WARM if on else WHITE)
    d.line((13, 22, 15, 18), fill=YELLOW if on else LIGHT)
    d.line((15, 18, 16, 22), fill=YELLOW if on else LIGHT)
    d.line((16, 22, 18, 18), fill=YELLOW if on else LIGHT)
    d.line((8, 41, 5, 34), fill=RED)
    d.line((5, 34, 11, 32), fill=RED)
    d.line((24, 38, 26, 33), fill=BLUE)
    d.line((26, 33, 20, 32), fill=BLUE)
    return outline(im)


def arm_lamp(on):
    """4. A desk lamp with a jointed arm on a small purple cabinet."""
    im, d = canvas()
    d.rectangle((5, 38, 26, 61), fill=PURPLE)
    d.rectangle((6, 39, 6, 60), fill=LILAC)
    d.line((5, 49, 26, 49), fill=INK)
    d.rectangle((14, 43, 17, 44), fill=WHITE)
    d.rectangle((14, 54, 17, 55), fill=WHITE)
    d.rectangle((8, 34, 17, 37), fill=DARK)
    d.line((12, 33, 8, 22), fill=GRAY, width=2)
    d.line((8, 22, 18, 14), fill=GRAY, width=2)
    d.polygon([(17, 10), (25, 15), (22, 21), (14, 16)], fill=YELLOW)
    d.line((22, 21, 14, 16), fill=WARM if on else DARK, width=2)
    return outline(im)


def lit(sprite, on):
    """The lamp on its piece of floor; when on, a warm round light on the floor and the wall around it."""
    tile = Image.new('RGBA', (W + 32, H + 16), FLOOR)
    d = ImageDraw.Draw(tile)
    for y in range(0, tile.height, 16):
        d.line((0, y, tile.width, y), fill=FLOOR_LINE)
    for x in range(0, tile.width, 32):
        d.line((x, 0, x, tile.height), fill=FLOOR_LINE)
    if on:
        layer = Image.new('RGBA', tile.size, (0, 0, 0, 0))
        ImageDraw.Draw(layer).ellipse((-6, 0, tile.width + 6, tile.height - 4), fill=(255, 220, 90, 120))
        tile.alpha_composite(layer.filter(ImageFilter.GaussianBlur(8)))
    tile.alpha_composite(sprite, (16, 8))
    return tile


LAMPS = [('Abajur na mesinha', 'cúpula roxa, mesinha de madeira', side_table),
         ('Luminária de chão', 'alta, cúpula branca que acende amarelinha', floor_lamp),
         ('Abajur do beta kit', 'placa, fios e LED grande', kit_lamp),
         ('Luminária articulada', 'braço móvel no gaveteiro roxo', arm_lamp)]


def block(d, x, y, text, color, hat=False, w=None):
    f = font(17, True)
    w = w or int(d.textlength(text, font=f)) + 30
    h = 40
    top = y - (10 if hat else 0)
    if hat:
        d.pieslice((x, top, x + 80, top + 30), 180, 360, fill=color, outline=INK, width=2)
    d.rectangle((x, y, x + w, y + h), fill=color, outline=INK, width=2)
    if hat:
        d.rectangle((x + 2, y - 1, x + 78, y + 3), fill=color)
    d.rectangle((x + 16, y + h - 1, x + 34, y + h + 4), fill=color, outline=INK, width=2)
    d.rectangle((x + 18, y + h - 3, x + 32, y + h + 1), fill=color)
    d.text((x + 14, y + h // 2), text, font=f, fill=WHITE if color != YELLOW else INK, anchor='lm')
    return w


def editor_stack():
    """5. Scratch-like: drag blocks from the left into the program; each 'quando' block holds what to do."""
    im = Image.new('RGBA', (560, 300), WHITE)
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 559, 299), outline=INK, width=3)
    d.rectangle((0, 0, 186, 299), fill=(236, 234, 244, 255), outline=INK, width=3)
    d.text((46, 12), 'blocos', font=font(15, True), fill=DARK)
    block(d, 14, 50, 'quando ficar dia', BLUE, hat=True, w=164)
    block(d, 14, 112, 'quando ficar noite', DARK, hat=True, w=164)
    block(d, 14, 166, 'acender', YELLOW, w=100)
    block(d, 14, 220, 'apagar', GRAY, w=100)
    d.text((204, 12), 'programa do abajur', font=font(15, True), fill=DARK)
    block(d, 200, 60, 'quando ficar dia', BLUE, hat=True, w=170)
    block(d, 224, 100, 'apagar', GRAY, w=110)
    block(d, 200, 180, 'quando ficar noite', DARK, hat=True, w=170)
    block(d, 224, 220, 'acender', YELLOW, w=110)
    d.rectangle((420, 250, 545, 286), fill=PURPLE, outline=INK, width=2)
    d.text((482, 268), 'testar', font=font(16, True), fill=WHITE, anchor='mm')
    return im


def editor_sentence():
    """6. Sentences with slots: each line reads 'quando ficar [dia] → [apagar]', picked by tapping the slot."""
    im = Image.new('RGBA', (560, 300), WHITE)
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 559, 299), outline=INK, width=3)
    d.text((50, 14), 'programa do abajur', font=font(15, True), fill=DARK)
    for i, (when, what, wc, ac) in enumerate((('dia', 'apagar', BLUE, GRAY), ('noite', 'acender', DARK, YELLOW))):
        y = 56 + i * 76
        d.rectangle((20, y, 540, y + 56), fill=(236, 234, 244, 255), outline=INK, width=2)
        d.text((36, y + 28), 'quando ficar', font=font(18, True), fill=INK, anchor='lm')
        d.rectangle((160, y + 10, 260, y + 46), fill=wc, outline=INK, width=2)
        d.text((210, y + 28), when + '  v', font=font(17, True), fill=WHITE, anchor='mm')
        d.text((290, y + 28), '→', font=font(24, True), fill=INK, anchor='mm')
        d.rectangle((320, y + 10, 440, y + 46), fill=ac, outline=INK, width=2)
        d.text((380, y + 28), what + '  v', font=font(17, True), fill=INK if ac == YELLOW else WHITE, anchor='mm')
        d.text((505, y + 28), 'x', font=font(18, True), fill=DARK, anchor='mm')
    d.rectangle((20, 214, 200, 250), fill=WHITE, outline=INK, width=2)
    d.text((110, 232), '+ nova regra', font=font(16, True), fill=INK, anchor='mm')
    d.rectangle((420, 250, 545, 286), fill=PURPLE, outline=INK, width=2)
    d.text((482, 268), 'testar', font=font(16, True), fill=WHITE, anchor='mm')
    return im


def spot():
    photo = Image.open('design/eletronica/propostas/abajur-foto.png').convert('RGBA')
    crop = photo.crop((130, 100, 600, 500))
    d = ImageDraw.Draw(crop)
    # Tile 8 × 14–15 on the photo (camera at zoom ≈1.97): x 505–568, y 400–490 in the photo.
    d.rectangle((505 - 130, 400 - 100 - 63, 566 - 130, 490 - 100), outline=RED, width=4)
    d.text((505 - 130 - 8, 400 - 100 - 40), 'aqui', font=font(20, True), fill=RED, anchor='rm')
    return crop


def board():
    out = Image.new('RGBA', (1260, 1280), (244, 244, 246, 255))
    d = ImageDraw.Draw(out)
    d.text((20, 16), 'Abajur programável da Eletrônica', font=font(28, True), fill=INK)
    d.text((20, 62), 'Lugar: canto direito embaixo, à direita da bancada (lajota 8 × 14–15)', font=font(17, True), fill=INK)
    out.alpha_composite(spot(), (20, 92))
    d.text((520, 92), 'Desenho do abajur (apagado / aceso):', font=font(17, True), fill=INK)
    scale = 3
    for i, (name, how, draw) in enumerate(LAMPS):
        x = 520 + (i % 2) * 370
        y = 126 + (i // 2) * 300
        for j, on in enumerate((False, True)):
            img = lit(draw(on), on).resize(((W + 32) * scale // 1, (H + 16) * scale // 1), Image.NEAREST)
            img = img.resize((img.width * 3 // 4, img.height * 3 // 4), Image.NEAREST)
            out.alpha_composite(img, (x + j * (img.width + 8), y))
        d.rectangle((x, y, x + 30, y + 30), fill=WHITE)
        d.text((x + 15, y + 15), str(i + 1), font=font(22, True), fill=RED, anchor='mm')
        d.text((x, y + 190), name, font=font(17, True), fill=INK)
        d.text((x, y + 214), how, font=font(14), fill=DARK)
    d.text((20, 720), 'Janela de programar:', font=font(17, True), fill=INK)
    for i, (name, how, draw) in enumerate((('Blocos de encaixar', 'arrasta da esquerda e encaixa embaixo do "quando"', editor_stack),
                                           ('Frases com escolhas', 'cada regra é uma frase; toca para trocar dia/noite e acender/apagar', editor_sentence))):
        x = 20 + i * 620
        out.alpha_composite(draw(), (x, 754))
        d.rectangle((x + 6, 760, x + 36, 790), fill=(255, 255, 255, 255), outline=INK)
        d.text((x + 21, 775), str(5 + i), font=font(22, True), fill=RED, anchor='mm')
        d.text((x, 1066), name, font=font(17, True), fill=INK)
        d.text((x, 1090), how, font=font(14), fill=DARK)
    return out


if __name__ == '__main__':
    board().convert('RGB').save('design/eletronica/propostas/1-abajur.png')
