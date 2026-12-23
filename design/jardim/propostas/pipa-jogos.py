"""Draws `7-pipa-jogos.png`: four numbered ideas for the kite-flying game, for the owner to choose from.

Each panel is a mock-up of the game screen (a sky over the garden, the participant's avatar holding the line at the
bottom and the diamond kite with its tail, option 13 of `5-jardim-novos.png`) with a short pt-BR caption of how it is
played. Run from the repository root with Pillow:
    python design/jardim/propostas/pipa-jogos.py
"""
from PIL import Image, ImageDraw, ImageFont

OUT = 'design/jardim/propostas/7-pipa-jogos.png'
PW, PH = 320, 240
S = 2
INK = (13, 14, 18)
SKY, SKY2 = (150, 205, 245), (190, 228, 250)
GRASS, GRASS_D = (126, 178, 86), (98, 150, 66)
RED, YEL, BLUE, PURPLE, WHITE = (226, 54, 58), (250, 208, 29), (2, 84, 255), (109, 24, 255), (255, 255, 255)


def font(size, bold=False):
    name = 'Arial Bold.ttf' if bold else 'Arial.ttf'
    try:
        return ImageFont.truetype('/System/Library/Fonts/Supplemental/' + name, size)
    except OSError:
        return ImageFont.load_default()


def sky(d):
    for y in range(PH):
        t = y / PH
        c = tuple(round(SKY[i] * (1 - t) + SKY2[i] * t) for i in range(3))
        d.line([(0, y), (PW, y)], fill=c)
    d.rectangle([0, 214, PW, PH], fill=GRASS)
    for x in range(4, PW, 11):
        d.line([(x, 218 + x % 7), (x + 1, 215 + x % 7)], fill=GRASS_D)


def cloud(d, x, y, w=34):
    for dx, r in ((0, 8), (w * 0.35, 11), (w * 0.7, 8)):
        d.ellipse([x + dx - r, y - r, x + dx + r, y + r], fill=WHITE, outline=INK)
    d.rectangle([x - 6, y, x + w * 0.7 + 6, y + 7], fill=WHITE)
    d.line([(x - 6, y + 7), (x + w * 0.7 + 6, y + 7)], fill=INK)


def kite(d, x, y, tilt=0):
    top, right, bot, left = (x + tilt, y - 14), (x + 10, y - 2), (x - tilt, y + 16), (x - 10, y - 2)
    d.polygon([top, right, (x, y), left], fill=RED)
    d.polygon([left, (x, y), bot], fill=YEL)
    d.polygon([right, (x, y), bot], fill=BLUE)
    d.polygon([top, right, bot, left], outline=INK)
    d.line([top, bot], fill=INK)
    d.line([left, right], fill=INK)
    px, py = bot
    for i in range(6):
        nx, ny = px + (3 if i % 2 else -3), py + 5
        d.line([(px, py), (nx, ny)], fill=INK)
        d.rectangle([nx - 1, ny - 1, nx + 1, ny + 1], fill=PURPLE if i % 2 else YEL)
        px, py = nx, ny
    return (x - tilt, y + 16)


def avatar(d, x, y=228):
    d.rectangle([x - 4, y - 22, x + 4, y - 13], fill=(196, 140, 100), outline=INK)    # head
    d.rectangle([x - 5, y - 24, x + 5, y - 20], fill=(60, 40, 30))                    # hair
    d.rectangle([x - 4, y - 12, x + 4, y - 4], fill=PURPLE, outline=INK)              # shirt
    d.rectangle([x - 3, y - 4, x + 3, y + 2], fill=(40, 60, 110), outline=INK)        # legs
    return (x + 5, y - 10)


def line(d, a, b):
    mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 18
    pts = []
    for i in range(21):
        t = i / 20
        pts.append(((1 - t) ** 2 * a[0] + 2 * (1 - t) * t * mx + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * my + t * t * b[1]))
    d.line(pts, fill=(80, 80, 90))


def bird(d, x, y):
    d.line([(x - 6, y - 3), (x, y), (x + 6, y - 3)], fill=INK, width=2)


def star(d, x, y, c=YEL):
    d.polygon([(x, y - 6), (x + 2, y - 2), (x + 6, y - 2), (x + 3, y + 1), (x + 4, y + 6), (x, y + 3), (x - 4, y + 6), (x - 3, y + 1), (x - 6, y - 2), (x - 2, y - 2)], fill=c, outline=INK)


def meter(d, x, y, w, value, label):
    d.rectangle([x, y, x + w, y + 8], fill=WHITE, outline=INK)
    d.rectangle([x + 1, y + 1, x + 1 + round((w - 2) * value), y + 7], fill=RED if value > 0.8 else YEL)
    d.text((x, y - 11), label, font=font(9, True), fill=INK)


def arrow(d, x, y, dx, dy):
    """A short ink arrow from (x, y) along (dx, dy), with a triangular head."""
    import math
    length = math.hypot(dx, dy)
    ux, uy = dx / length, dy / length
    tip = (x + dx, y + dy)
    base = (tip[0] - ux * 7, tip[1] - uy * 7)
    d.line([(x, y), base], fill=INK, width=3)
    d.polygon([tip, (base[0] - uy * 5, base[1] + ux * 5), (base[0] + uy * 5, base[1] - ux * 5)], fill=INK)


def panel(n):
    im = Image.new('RGB', (PW, PH))
    d = ImageDraw.Draw(im)
    sky(d)
    hand = avatar(d, 160)
    if n == 1:      # keep it flying: hold to pull, release to let out
        cloud(d, 50, 40)
        cloud(d, 240, 70, 28)
        for i, x in enumerate((40, 80, 120, 200, 260)):
            d.text((x, 120 + (i % 2) * 10), '~', font=font(16, True), fill=WHITE)
        k = kite(d, 190, 80, 3)
        line(d, hand, k)
        arrow(d, 210, 70, 0, -24)
        meter(d, 8, 22, 70, 0.55, 'ALTURA')
        d.text((230, 18), '01:12', font=font(12, True), fill=INK)
    elif n == 2:    # dodge birds and branches, collect stars
        cloud(d, 260, 34, 26)
        k = kite(d, 140, 90)
        line(d, hand, k)
        bird(d, 210, 70)
        bird(d, 60, 50)
        bird(d, 250, 130)
        star(d, 110, 40)
        star(d, 220, 30)
        star(d, 180, 120)
        arrow(d, 122, 86, -22, 0)
        arrow(d, 158, 86, 22, 0)
        star(d, 16, 18)
        d.text((27, 10), '7', font=font(14, True), fill=INK)
    elif n == 3:    # wind gusts: tilt into the wind, don't let the line snap
        cloud(d, 60, 36, 26)
        for y in (60, 90, 120):
            d.line([(20, y), (90, y)], fill=WHITE, width=2)
            d.line([(30, y + 6), (70, y + 6)], fill=WHITE)
        arrow(d, 40, 150, 40, 0)
        d.text((22, 156), 'vento', font=font(10, True), fill=INK)
        k = kite(d, 200, 70, 6)
        line(d, hand, k)
        meter(d, 210, 22, 100, 0.85, 'LINHA ESTICADA')
    else:           # follow the letters / rings: fly through the yellow rings in order
        cloud(d, 250, 40, 26)
        for i, (x, y) in enumerate(((70, 120), (120, 60), (200, 50), (260, 110))):
            d.ellipse([x - 13, y - 13, x + 13, y + 13], outline=YEL, width=4)
            d.ellipse([x - 15, y - 15, x + 15, y + 15], outline=INK)
            d.text((x - 3, y - 7), str(i + 1), font=font(12, True), fill=INK)
        k = kite(d, 145, 85, -3)
        line(d, hand, k)
        d.text((8, 10), 'argola 2 de 4', font=font(12, True), fill=INK)
    d.rectangle([0, 0, PW - 1, PH - 1], outline=INK, width=2)
    return im.resize((PW * S, PH * S), Image.NEAREST)


TITLES = [
    ('1. Segura no ar', 'Segure para puxar a linha (a pipa sobe), solte para dar linha (ela desce). O vento muda: quanto tempo você mantém a pipa no céu sem cair?'),
    ('2. Desvia e pega', 'Arraste ou use ← → para guiar a pipa no céu. Pegue estrelas e desvie dos passarinhos. Fica mais rápido a cada nível.'),
    ('3. Rajadas de vento', 'O vento sopra de lados diferentes. Incline a pipa contra o vento para ela não cair, sem esticar demais a linha (senão ela arrebenta).'),
    ('4. Argolas no céu', 'Passe a pipa pelas argolas na ordem. Cada fase tem argolas em outro desenho; a rabiola não pode encostar nelas.'),
]

GAP = 30
W = GAP + 2 * (PW * S + GAP)
H = 110 + 2 * (PH * S + 110)
board = Image.new('RGB', (W, H), (246, 244, 238))
d = ImageDraw.Draw(board)
d.text((GAP, 24), 'Pipa: qual jogo de controlar?', font=font(36, True), fill=(30, 30, 30))
d.text((GAP, 70), 'A pipa losango com rabiola (opção 13) e o avatar segurando a linha. Pode misturar ideias.', font=font(20), fill=(70, 70, 70))
for i in range(4):
    x = GAP + (i % 2) * (PW * S + GAP)
    y = 110 + (i // 2) * (PH * S + 110)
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
