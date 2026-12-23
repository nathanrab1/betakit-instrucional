"""Cleans the Copa's counter's left end (furniture tile 50) and the fridge's doors (tiles 31 and 47).

The counter used to run plant, cups, coffee machine, sink. Since 2026-12-23 the cups (tile 190) are gone, the machine
and the sink moved one tile left and the fridge stands where the sink was. Tile 50 ended in a sliver of the first cup
(three ink pixels at its right edge), which now showed beside the coffee machine; this paints it over with the
counter's cream. The fridge's doors carried three magnets (a blue dot, a yellow and a pink square); they are painted
over with the door's white, since the game now draws a pixel on the top door for each badge earned. Run from the
repository root with Pillow; running it again changes nothing.
"""
from PIL import Image

PATH = 'design/tiled/production/tilesets/furniture.png'
CREAM = (0xF4, 0xEE, 0xE2, 255)
DOOR = (0xF6, 0xF6, 0xF8, 255)
INK = (0x0D, 0x0E, 0x12, 255)
HANDLE = (0x3E, 0x3C, 0x44, 255)


def origin(tile):
    return (tile % 16) * 32, (tile // 16) * 32


image = Image.open(PATH).convert('RGBA')

x0, y0 = origin(50)
for y in (14, 15, 16):
    image.putpixel((x0 + 31, y0 + y), CREAM)

# The fridge, its two tiles one above the other: every pixel inside a door that is neither the door's white nor its
# handle (the magnets and their outlines) becomes white.
top, bottom = origin(31), origin(47)
for tile_y, (x0, y0) in ((0, top), (32, bottom)):
    for y in range(32):
        fy = tile_y + y
        inside_door = 5 <= fy <= 23 or 26 <= fy <= 57
        if not inside_door:
            continue
        for x in range(6, 24):
            if image.getpixel((x0 + x, y0 + y)) not in (DOOR, HANDLE):
                image.putpixel((x0 + x, y0 + y), DOOR)

image.save(PATH)
