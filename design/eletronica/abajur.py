# -*- coding: utf-8 -*-
"""Paints the Eletrônica's programmable floor lamp (design 2 of design/eletronica/propostas/1-abajur.png) into
furniture tiles 336–339, the first row 21 of the tileset (grown from 672 to 704 px tall).

A tall floor lamp, one tile wide and two tall: a dark pole on a round foot, a wide white shade with a pull chain (the
participant asked for a white shade that lights up light yellow). Off: tiles 336 (top) and 337 (bottom); on: 338 and
339, the shade painted near white so the game can tint it with the colour the lamp's program lights (light yellow
unless the participant mixes another). Run from the repository root with Pillow.
"""
import importlib.util
from PIL import Image

PATH = 'design/tiled/production/tilesets/furniture.png'
HEIGHT = 704
spec = importlib.util.spec_from_file_location('proposal', 'design/eletronica/propostas/abajur.py')
proposal = importlib.util.module_from_spec(spec)
spec.loader.exec_module(proposal)

sheet = Image.open(PATH).convert('RGBA')
if sheet.height < HEIGHT:
    grown = Image.new('RGBA', (sheet.width, HEIGHT), (0, 0, 0, 0))
    grown.paste(sheet, (0, 0))
    sheet = grown

for first, on in ((336, False), (338, True)):
    lamp = proposal.floor_lamp(on, tintable=True)
    for k in range(2):
        tile = first + k
        x, y = (tile % 16) * 32, (tile // 16) * 32
        sheet.paste((0, 0, 0, 0), (x, y, x + 32, y + 32))
        sheet.alpha_composite(lamp.crop((0, k * 32, 32, k * 32 + 32)), (x, y))

sheet.save(PATH, optimize=True)
print('painted tiles 336 to 339')
