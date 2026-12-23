# -*- coding: utf-8 -*-
"""Draws `10-telescopio-jogos.png`: four numbered ideas for the telescope's game, for the owner to choose from.

Each panel is a mock-up of the game screen, a night sky seen through the telescope, with a short pt-BR caption of
how it is played. Run from the repository root with Pillow:
    python design/jardim/propostas/telescopio-jogos.py
"""
import math
import random

from PIL import Image, ImageDraw, ImageFont

OUT = 'design/jardim/propostas/10-telescopio-jogos.png'
PW, PH = 320, 240
S = 2
INK = (13, 14, 18)
NIGHT, NIGHT2 = (16, 24, 60), (40, 52, 110)
STAR, DIM = (250, 226, 122), (190, 196, 230)
YEL, PURPLE, WHITE = (250, 208, 29), (109, 24, 255), (255, 255, 255)

# The Southern Cross and Orion's belt and shoulders, roughly, in panel coordinates.
CRUZEIRO = [(160, 40), (160, 170), (110, 100), (205, 92), (178, 128)]
CRUZEIRO_LINES = [(0, 1), (2, 3)]


def font(size, bold=False):
    name = 'Arial Bold.ttf' if bold else 'Arial.ttf'
    try:
        return ImageFont.truetype('/System/Library/Fonts/Supplemental/' + name, size)
    except OSError:
        return ImageFont.load_default()


def sky(d, seed):
    for y in range(PH):
        t = y / PH
        d.line([(0, y), (PW, y)], fill=tuple(round(NIGHT[i] * (1 - t) + NIGHT2[i] * t) for i in range(3)))
    rnd = random.Random(seed)
    for _ in range(70):
        x, y = rnd.randrange(PW), rnd.randrange(PH)
        d.point((x, y), fill=DIM)


def star(d, x, y, r=3, c=STAR):
    d.polygon([(x, y - r - 2), (x + 1, y - 1), (x + r + 2, y), (x + 1, y + 1), (x, y + r + 2), (x - 1, y + 1), (x - r - 2, y), (x - 1, y - 1)], fill=c)


def panel(n):
    im = Image.new('RGB', (PW, PH))
    d = ImageDraw.Draw(im)
    sky(d, n)
    if n == 1:  # connect the stars in order
        for k, (a, b) in enumerate(CRUZEIRO_LINES[:1]):
            d.line([CRUZEIRO[a], CRUZEIRO[b]], fill=YEL, width=2)
        for k, (x, y) in enumerate(CRUZEIRO):
            star(d, x, y)
            d.text((x + 7, y - 14), str(k + 1), font=font(12, True), fill=WHITE)
        d.text((8, 8), 'Cruzeiro do Sul', font=font(14, True), fill=WHITE)
        d.text((8, 26), 'toque na estrela 3', font=font(11), fill=DIM)
    elif n == 2:  # find the constellation with the telescope's circle
        rnd = random.Random(9)
        for _ in range(14):
            star(d, rnd.randrange(20, 300), rnd.randrange(20, 220), 2)
        d.rectangle([0, 0, PW, PH], outline=None)
        mask = Image.new('L', (PW, PH), 160)
        ImageDraw.Draw(mask).ellipse([150, 50, 270, 170], fill=0)
        im.paste((0, 0, 0), (0, 0), mask)
        d = ImageDraw.Draw(im)
        d.ellipse([150, 50, 270, 170], outline=WHITE, width=2)
        for x, y in [(190, 80), (205, 110), (230, 100), (215, 140)]:
            star(d, x, y)
        d.text((8, 8), 'Ache: Escorpião', font=font(14, True), fill=WHITE)
    elif n == 3:  # draw your own constellation and name it
        pts = [(60, 160), (100, 110), (150, 120), (190, 70), (240, 100), (260, 160)]
        for a, b in zip(pts, pts[1:]):
            d.line([a, b], fill=PURPLE, width=2)
        for x, y in pts:
            star(d, x, y)
        d.rectangle([90, 196, 230, 222], fill=WHITE, outline=INK)
        d.text((100, 201), 'Constelação do Gato', font=font(12, True), fill=INK)
    else:  # catch shooting stars
        rnd = random.Random(4)
        for _ in range(10):
            star(d, rnd.randrange(20, 300), rnd.randrange(20, 220), 1, DIM)
        for x, y in [(60, 50), (220, 130)]:
            d.line([(x - 40, y - 20), (x, y)], fill=WHITE, width=2)
            star(d, x, y, 3, YEL)
        d.ellipse([190, 100, 250, 160], outline=WHITE, width=2)
        d.line([(220, 92), (220, 168)], fill=WHITE)
        d.line([(182, 130), (258, 130)], fill=WHITE)
        star(d, 14, 16, 3, YEL)
        d.text((24, 8), '4', font=font(14, True), fill=YEL)
    d.rectangle([0, 0, PW - 1, PH - 1], outline=INK, width=2)
    return im.resize((PW * S, PH * S), Image.NEAREST)


TITLES = [
    ('1. Ligue as estrelas', 'Toque nas estrelas na ordem dos números para desenhar uma constelação de verdade (Cruzeiro do Sul, Órion, Escorpião...). No fim aparece o nome e o desenho do que ela representa.'),
    ('2. Ache a constelação', 'Você vê o céu pelo círculo do telescópio e arrasta para procurar. O jogo pede uma constelação; quando ela entra no círculo, você acha e ganha a próxima.'),
    ('3. Crie sua constelação', 'Ligue as estrelas que quiser e dê um nome para o seu desenho. Ele fica no céu do telescópio, para ver de novo.'),
    ('4. Estrelas cadentes', 'Estrelas cadentes cruzam o céu; mire o telescópio e toque para pegar. Elas ficam mais rápidas a cada nível.'),
]

GAP = 30
W = GAP + 2 * (PW * S + GAP)
H = 110 + 2 * (PH * S + 130)
board = Image.new('RGB', (W, H), (246, 244, 238))
d = ImageDraw.Draw(board)
d.text((GAP, 24), 'Telescópio: qual jogo?', font=font(36, True), fill=(30, 30, 30))
d.text((GAP, 70), 'O céu de noite visto pelo telescópio do jardim da laser. Pode misturar ideias.', font=font(20), fill=(70, 70, 70))
for i in range(4):
    x = GAP + (i % 2) * (PW * S + GAP)
    y = 110 + (i // 2) * (PH * S + 130)
    board.paste(panel(i + 1), (x, y))
    title, text = TITLES[i]
    d.text((x, y + PH * S + 10), title, font=font(24, True), fill=(30, 30, 30))
    words, lines, cur = text.split(), [], ''
    for w in words:
        if d.textlength(cur + ' ' + w, font=font(17)) > PW * S:
            lines.append(cur)
            cur = w
        else:
            cur = (cur + ' ' + w).strip()
    lines.append(cur)
    for k, ln in enumerate(lines):
        d.text((x, y + PH * S + 42 + k * 22), ln, font=font(17), fill=(60, 60, 60))
board.save(OUT)
print('wrote', OUT)
