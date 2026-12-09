"""Reference compositor: recolour layers by exact colour match and stack them
in manifest order. This mirrors what the runtime implementation must do."""
import json
import os
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
_cache = {}


def load_json(name):
    with open(os.path.join(ROOT, name)) as f:
        return json.load(f)


def sheet(rel):
    if rel not in _cache:
        _cache[rel] = Image.open(os.path.join(ROOT, rel)).convert("RGBA")
    return _cache[rel]


def _rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def recolor(img, group, option, palette):
    pal = palette["palettes"][group]
    ref, dst = pal["reference"], pal["options"][option]["ramp"]
    mapping = {_rgb(ref[t]): _rgb(dst[t]) for t in ref}
    out = img.copy()
    px = out.load()
    w, h = out.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a and (r, g, b) in mapping:
                px[x, y] = mapping[(r, g, b)] + (a,)
    return out


def layers_for(config, manifest):
    """Resolve an avatar config into an ordered list of (sheet path, group, option)."""
    cats = manifest["categories"]
    rules = manifest["compositionRules"]
    out = []
    for layer in sorted(manifest["layers"], key=lambda l: l["order"]):
        lid = layer["id"]
        if "fixedAsset" in layer:
            path = layer["fixedAsset"]
        else:
            cat = layer["styleCategory"]
            if cat == "bottom" and config["top"] in rules["hidesBottom"]:
                continue
            opt = next(o for o in cats[cat]["options"] if o["id"] == config[cat])
            path = opt["assets"].get(lid)
            if not path:
                continue
        colour = config[layer["colorFrom"]] if layer.get("colorFrom") else None
        out.append((path, layer.get("paletteGroup"), colour))
    return out


def compose(config, manifest, palette):
    img = Image.new("RGBA", (manifest["sheetWidth"], manifest["sheetHeight"]), (0, 0, 0, 0))
    for path, group, colour in layers_for(config, manifest):
        s = sheet(path)
        if group:
            s = recolor(s, group, colour, palette)
        img.alpha_composite(s)
    return img


def frame(img, idx, fw=32, fh=48, cols=None):
    cols = cols or img.width // fw
    x, y = (idx % cols) * fw, (idx // cols) * fh
    return img.crop((x, y, x + fw, y + fh))
