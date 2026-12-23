# -*- coding: utf-8 -*-
"""Paints the day/night switch (design 1 of design/jardim/propostas/11-interruptor.png) into furniture tiles 334 and 335.

A white wall plate hung from the wall's line beside the entrance, with a purple rocker (interactive purple): up, with a
small sun under the plate, for day (tile 334); down, with a small moon, for night (tile 335). The game swaps the tiles
as the switch is used. Run from the repository root with Pillow.
"""
import importlib.util
from PIL import Image, ImageDraw

PATH = 'design/tiled/production/tilesets/furniture.png'
spec = importlib.util.spec_from_file_location('proposal', 'design/jardim/propostas/interruptor.py')
proposal = importlib.util.module_from_spec(spec)
spec.loader.exec_module(proposal)

image = Image.open(PATH).convert('RGBA')

for tile, night in ((334, False), (335, True)):
    x0, y0 = (tile % 16) * 32, (tile // 16) * 32
    cell = Image.new('RGBA', (32, 32), (0, 0, 0, 0))
    proposal.plate(ImageDraw.Draw(cell, 'RGBA'), night)
    image.paste((0, 0, 0, 0), (x0, y0, x0 + 32, y0 + 32))
    image.alpha_composite(cell, (x0, y0))

image.save(PATH)
