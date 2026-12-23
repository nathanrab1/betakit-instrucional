"""Pack every production sheet into one layered OpenRaster file (source/avatar-layers.ora).
Opens in Krita, GIMP, MyPaint, Pinta. Each layer is a full sheet (manifest sheetWidth x sheetHeight), all hidden except
the default avatar. Aseprite users: File > Import Sprite Sheet on any PNG with 32x48 cells."""
import json, os, zipfile, io
from PIL import Image
from compose import ROOT
M = json.load(open(os.path.join(ROOT, "manifest.json")))
order = ["hair/long-back", "hair/braids-back", "body/base", "bottoms/trousers", "bottoms/shorts", "bottoms/skirt",
         "shoes/sneakers", "shoes/boots", "tops/tshirt", "tops/shirt", "tops/overalls", "tops/apron",
         "hair/short", "hair/side-part", "hair/curly", "hair/afro", "hair/long-front", "hair/bun",
         "hair/braids-front", "accessories/glasses"]
visible = {"body/base", "bottoms/trousers", "shoes/sneakers", "tops/tshirt", "hair/short"}
out = os.path.join(ROOT, "source", "avatar-layers.ora")
with zipfile.ZipFile(out, "w") as z:
    z.writestr("mimetype", "image/openraster", compress_type=zipfile.ZIP_STORED)
    stack = ['<?xml version="1.0" encoding="UTF-8"?>', f'<image w="{M["sheetWidth"]}" h="{M["sheetHeight"]}" version="0.0.3"><stack>']
    for name in reversed(order):  # ORA stack: first = top
        src = os.path.join(ROOT, "sprites", name + ".png")
        z.write(src, f"data/{name.replace('/', '_')}.png", compress_type=zipfile.ZIP_DEFLATED)
        vis = "visible" if name in visible else "hidden"
        stack.append(f'<layer name="{name}" src="data/{name.replace("/", "_")}.png" x="0" y="0" visibility="{vis}"/>')
    stack.append("</stack></image>")
    z.writestr("stack.xml", "\n".join(stack))
    comp = Image.new("RGBA", (M["sheetWidth"], M["sheetHeight"]))
    for name in order:
        if name in visible:
            comp.alpha_composite(Image.open(os.path.join(ROOT, "sprites", name + ".png")).convert("RGBA"))
    for fn, im in (("mergedimage.png", comp), ("Thumbnails/thumbnail.png", comp)):
        b = io.BytesIO(); im.save(b, "PNG"); z.writestr(fn, b.getvalue())
print("wrote", out)
