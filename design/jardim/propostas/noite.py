# -*- coding: utf-8 -*-
"""Draws the board of night details: design/jardim/propostas/12-noite.png.

Over a night screenshot of the garden (12-noite-foto.png, map at 2×), six numbered options: two for the fountain,
two for the tree, two for the birds. Run from the repository root with Pillow.
"""
from PIL import Image, ImageDraw, ImageFont, ImageFilter

PHOTO = Image.open('design/jardim/propostas/12-noite-foto.png').convert('RGBA')
INK = (13, 14, 18, 255)
RED = (226, 54, 58, 255)
P = 2  # one map pixel, on the photo


def font(size, bold=False):
    path = '/System/Library/Fonts/Supplemental/Arial Bold.ttf' if bold else '/System/Library/Fonts/Supplemental/Arial.ttf'
    return ImageFont.truetype(path, size)


def px(d, x, y, color, w=1, h=1):
    d.rectangle((x, y, x + w * P - 1, y + h * P - 1), fill=color)


def glow(im, box, color, radius):
    layer = Image.new('RGBA', im.size, (0, 0, 0, 0))
    ImageDraw.Draw(layer).ellipse(box, fill=color)
    im.alpha_composite(layer.filter(ImageFilter.GaussianBlur(radius)))


FOUNTAIN = (760, 340, 940, 500)
TREE = (320, 280, 610, 610)
BIRDS = (60, 380, 300, 610)


def fountain_lit():
    """1. The water glows: a soft blue halo round the basin and a brighter jet."""
    im = PHOTO.copy()
    glow(im, (790, 395, 905, 470), (110, 190, 255, 120), 10)
    d = ImageDraw.Draw(im)
    for x, y in ((846, 372), (852, 378), (842, 386), (856, 390), (848, 398), (840, 380), (858, 382)):
        px(d, x, y, (190, 235, 255, 255))
    d.ellipse((806, 426, 890, 452), outline=(150, 215, 255, 255), width=2)
    return im.crop(FOUNTAIN)


def fountain_lamps():
    """2. Little yellow lamps round the basin's rim, each with a warm glow."""
    im = PHOTO.copy()
    spots = ((800, 440), (822, 456), (848, 462), (874, 456), (896, 440), (848, 424))
    for x, y in spots:
        glow(im, (x - 9, y - 9, x + 9, y + 9), (255, 210, 80, 150), 4)
    d = ImageDraw.Draw(im)
    for x, y in spots:
        px(d, x - 1, y - 1, (255, 232, 120, 255))
    return im.crop(FOUNTAIN)


def tree_lights(colors):
    im = PHOTO.copy()
    # A string drooping across the canopy in three swags.
    points = []
    for x0, x1, y in ((356, 470, 380), (420, 560, 430), (370, 520, 480)):
        for k in range(9):
            t = k / 8
            points.append((int(x0 + (x1 - x0) * t), int(y + 18 * (1 - (2 * t - 1) ** 2))))
    for i, (x, y) in enumerate(points):
        c = colors[i % len(colors)]
        glow(im, (x - 7, y - 7, x + 7, y + 7), c[:3] + (140,), 3)
    d = ImageDraw.Draw(im)
    for i, (x, y) in enumerate(points):
        px(d, x - 1, y - 1, colors[i % len(colors)])
    return im.crop(TREE)


def birds_sleep():
    """5. The birds stay on the grass, eyes closed, with a little z over the flock."""
    im = PHOTO.copy()
    d = ImageDraw.Draw(im)
    for x, y in ((92, 461), (141, 449), (128, 483), (270, 468), (134, 587)):
        d.rectangle((x - 10, y - 5, x + 10, y + 5), fill=(28, 44, 110, 255))
    for i, (x, y, s) in enumerate(((150, 432, 14), (166, 416, 18), (186, 398, 22))):
        d.text((x, y), 'z', font=font(s, True), fill=(220, 225, 255, 255))
    return im.crop(BIRDS)


def birds_tree():
    """6. The birds fly up to sleep in the tree: the grass is empty and small z's rise from the canopy."""
    im = PHOTO.copy()
    d = ImageDraw.Draw(im)
    for x, y in ((92, 461), (141, 449), (128, 483), (267, 470), (132, 588)):
        im.alpha_composite(PHOTO.crop((x - 16 + 180, y - 12 + 190, x + 16 + 180, y + 12 + 190)), (x - 16, y - 12))
    im2 = im.crop((60, 280, 610, 610))
    d2 = ImageDraw.Draw(im2)
    for (x, y) in ((340, 70), (440, 56), (390, 120)):
        d2.text((x, y), 'z', font=font(16, True), fill=(220, 225, 255, 255))
        d2.text((x + 12, y - 14), 'z', font=font(12, True), fill=(220, 225, 255, 255))
    return im2


OPTIONS = [
    ('Fonte', [('água acesa', 'brilho azul na água e no jato', fountain_lit()),
               ('lampadinhas', 'luzinhas amarelas na borda', fountain_lamps())]),
    ('Árvore', [('cordão colorido', 'luzinhas de festa nas cores do kit', tree_lights([(250, 208, 29, 255), (226, 54, 58, 255), (127, 200, 248, 255), (155, 107, 224, 255)])),
                ('cordão amarelo', 'só luzinhas quentes, tipo fada', tree_lights([(255, 222, 110, 255)]))]),
    ('Passarinhos', [('dormem na grama', 'viram bolinhas encolhidas, com zzz', birds_sleep()),
                     ('dormem na árvore', 'somem da grama, zzz na copa', birds_tree())]),
]


def board():
    gap, top = 30, 70
    rows = []
    for title, pair in OPTIONS:
        h = max(img.height for _, _, img in pair)
        w = sum(img.width for _, _, img in pair) + gap
        rows.append((title, pair, w, h))
    width = max(w for *_, w, h in rows) + 220
    height = top + sum(h + 90 for *_, h in rows)
    out = Image.new('RGBA', (width, height), (244, 244, 246, 255))
    d = ImageDraw.Draw(out)
    d.text((20, 18), 'Noite mais viva: escolha uma de cada (ou nenhuma)', font=font(26, True), fill=INK)
    y, n = top, 1
    for title, pair, w, h in rows:
        d.text((20, y + h // 2), title, font=font(22, True), fill=INK, anchor='lm')
        x = 200
        for name, how, img in pair:
            out.alpha_composite(img, (x, y))
            d.rectangle((x - 1, y - 1, x + img.width, y + img.height), outline=INK, width=2)
            d.rectangle((x + 6, y + 6, x + 38, y + 40), fill=(255, 255, 255, 255))
            d.text((x + 22, y + 23), str(n), font=font(24, True), fill=RED, anchor='mm')
            d.text((x, y + h + 12), name, font=font(18, True), fill=INK)
            d.text((x, y + h + 38), how, font=font(14), fill=(58, 56, 66, 255))
            x += img.width + gap
            n += 1
        y += h + 90
    return out


if __name__ == '__main__':
    board().convert('RGB').save('design/jardim/propostas/12-noite.png')
