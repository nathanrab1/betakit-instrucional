"""Write manifest.json and palette.json."""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from palettes import GROUPS, FIXED, TONES, option_ramps, reference_ramp
from sprites import FW, FH, COLS, ROWS, DIRS, ANCHOR, WALK_COLS, SIT_COLS

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ASSET_VERSION = "1.0.0"

LABELS = {
    "skin": "Skin tone", "hair": "Hair style", "hairColor": "Hair colour", "top": "Top",
    "topColor": "Top colour", "bottom": "Bottom", "bottomColor": "Bottom colour",
    "shoes": "Shoes", "shoeColor": "Shoe colour", "glasses": "Glasses",
}


def palette_json():
    applies = {
        "skin": ["body"], "hair": ["hair-back", "hair-front"], "clothing": ["top"],
        "bottoms": ["bottom"], "shoes": ["shoes"],
    }
    pal = {
        "schemaVersion": "1.0",
        "assetVersion": ASSET_VERSION,
        "method": {
            "type": "exact-rgb-match",
            "pass": "single",
            "description": ("For each layer, build a map {referenceColour -> targetColour} from the "
                            "layer's palette group and replace pixels whose RGB equals a key, in ONE pass "
                            "(read from the original sheet, never from already-replaced pixels). Alpha is "
                            "always 0 or 255. Colours listed in fixedColors must never be replaced."),
            "tones": TONES,
        },
        "palettes": {},
        "fixedColors": {k: v for k, v in FIXED.items()},
        "fixedColorUsage": {
            "eye": "body (eyes)",
            "glasses-frame": "glasses", "glasses-glint": "glasses (lens glint)",
            "apron-outline": "tops/apron fabric (fixed natural canvas #BFA27B)",
            "apron-shadow": "tops/apron", "apron-base": "tops/apron", "apron-highlight": "tops/apron",
            "tee-outline": "tops/overalls (fixed neutral tee under the overalls)",
            "tee-shadow": "tops/overalls", "tee-base": "tops/overalls", "tee-highlight": "tops/overalls",
            "button-gold": "tops/overalls buttons", "button-light": "tops/shirt buttons, sneaker laces",
            "sole-light": "shoes/sneakers sole", "sole-light-edge": "shoes/sneakers sole ends",
            "sole-dark": "shoes/boots sole", "hair-tie": "hair/bun, hair/braids ties",
        },
    }
    for g, (opts, kind, ref) in GROUPS.items():
        ramps = option_ramps(g)
        pal["palettes"][g] = {
            "appliesToLayers": applies[g],
            "referenceOption": ref,
            "reference": reference_ramp(g),
            "options": {k: {"main": opts[k].upper(), "ramp": ramps[k]} for k in opts},
        }
    return pal


def manifest_json():
    frames = {}
    for i, d in enumerate(DIRS):
        first = i * COLS
        frames[d] = {"idle": first, "walk": [first + 1, first + 2, first + 3, first + 4],
                     "pet": [first + WALK_COLS, first + WALK_COLS + 1],
                     "sit": [first + SIT_COLS, first + SIT_COLS + 1]}

    def palette_opts(group, label_fn=lambda k: k):
        return [{"id": k, "label": label_fn(k), "paletteOption": k} for k in GROUPS[group][0]]

    hair_opts = []
    for s, lab in (("short", "Short"), ("side-part", "Side part"), ("curly", "Curly"), ("afro", "Afro"),
                   ("long", "Long"), ("bun", "Bun"), ("braids", "Braids"), ("bald", "Bald")):
        if s == "bald":
            assets = {}
        elif s in ("long", "braids"):
            assets = {"hair-back": f"sprites/hair/{s}-back.png", "hair-front": f"sprites/hair/{s}-front.png"}
        else:
            assets = {"hair-front": f"sprites/hair/{s}.png"}
        o = {"id": s, "label": lab, "assets": assets}
        if s == "bald":
            o["noImage"] = True
        hair_opts.append(o)

    tops = [
        {"id": "tshirt", "label": "T-shirt", "assets": {"top": "sprites/tops/tshirt.png"}},
        {"id": "shirt", "label": "Shirt", "assets": {"top": "sprites/tops/shirt.png"}},
        {"id": "overalls", "label": "Overalls", "assets": {"top": "sprites/tops/overalls.png"},
         "hidesLayers": ["bottom"],
         "colorRegions": {"topColor": "overalls fabric (bib, straps, legs)",
                          "fixed": "neutral tee underneath (fixedColors tee-*), gold buttons"}},
        {"id": "apron", "label": "Workshop apron", "assets": {"top": "sprites/tops/apron.png"},
         "colorRegions": {"topColor": "t-shirt worn under the apron",
                          "fixed": "apron canvas (fixedColors apron-*, base #BFA27B)"}},
    ]
    bottoms = [{"id": s, "label": l, "assets": {"bottom": f"sprites/bottoms/{s}.png"}}
               for s, l in (("trousers", "Trousers"), ("shorts", "Shorts"), ("skirt", "Skirt"))]
    shoes = [{"id": s, "label": l, "assets": {"shoes": f"sprites/shoes/{s}.png"}}
             for s, l in (("sneakers", "Sneakers"), ("boots", "Work boots"))]
    glasses = [{"id": "none", "label": "No glasses", "assets": {}, "noImage": True},
               {"id": "glasses", "label": "Glasses", "assets": {"glasses": "sprites/accessories/glasses.png"}}]

    cats = {
        "skin": {"kind": "palette", "paletteGroup": "skin", "options": palette_opts("skin")},
        "hair": {"kind": "style", "options": hair_opts},
        "hairColor": {"kind": "palette", "paletteGroup": "hair", "options": palette_opts("hair")},
        "top": {"kind": "style", "options": tops},
        "topColor": {"kind": "palette", "paletteGroup": "clothing", "options": palette_opts("clothing")},
        "bottom": {"kind": "style", "options": bottoms},
        "bottomColor": {"kind": "palette", "paletteGroup": "bottoms", "options": palette_opts("bottoms")},
        "shoes": {"kind": "style", "options": shoes},
        "shoeColor": {"kind": "palette", "paletteGroup": "shoes", "options": palette_opts("shoes")},
        "glasses": {"kind": "toggle", "options": glasses},
    }
    for k, v in cats.items():
        v["label"] = LABELS[k]

    layers = [
        {"id": "hair-back", "order": 1, "styleCategory": "hair", "paletteGroup": "hair", "colorFrom": "hairColor",
         "note": "Hair mass that sits behind the body (long, braids). Empty frames where not needed."},
        {"id": "body", "order": 2, "fixedAsset": "sprites/body/base.png", "paletteGroup": "skin", "colorFrom": "skin",
         "note": "Universal base body incl. eyes. Never hidden."},
        {"id": "bottom", "order": 3, "styleCategory": "bottom", "paletteGroup": "bottoms", "colorFrom": "bottomColor"},
        {"id": "shoes", "order": 4, "styleCategory": "shoes", "paletteGroup": "shoes", "colorFrom": "shoeColor"},
        {"id": "top", "order": 5, "styleCategory": "top", "paletteGroup": "clothing", "colorFrom": "topColor",
         "note": "Includes garment overlays (overall bib/straps/legs, apron) in the same sheet."},
        {"id": "hair-front", "order": 6, "styleCategory": "hair", "paletteGroup": "hair", "colorFrom": "hairColor"},
        {"id": "glasses", "order": 7, "styleCategory": "glasses", "paletteGroup": None, "colorFrom": None},
    ]

    return {
        "schemaVersion": "1.0",
        "assetVersion": ASSET_VERSION,
        "name": "beta kit — modular pixel art avatars",
        "frameWidth": FW, "frameHeight": FH,
        "sheetWidth": FW * COLS, "sheetHeight": FH * ROWS,
        "columns": COLS, "rows": ROWS,
        "frameCount": COLS * ROWS,
        "anchor": {"x": ANCHOR[0], "y": ANCHOR[1], "space": "frame-local pixels",
                   "meaning": "ground contact between the feet; set sprite origin to (16/32, 44/48)",
                   "originNormalized": {"x": ANCHOR[0] / FW, "y": ANCHOR[1] / FH}},
        "directionOrder": DIRS,
        "frameOrder": ["idle", "walk1", "walk2", "walk3", "walk4", "pet1", "pet2", "sit1", "sit2"],
        "animations": {
            "frames": frames,
            "definitions": {
                **{f"idle-{d}": {"frames": [frames[d]["idle"]], "frameRate": 1, "repeat": 0} for d in DIRS},
                **{f"walk-{d}": {"frames": frames[d]["walk"], "frameRate": 8, "repeat": -1,
                                 "cycleMs": 500} for d in DIRS},
                **{f"pet-{d}": {"frames": frames[d]["pet"], "frameRate": 4, "repeat": -1} for d in DIRS},
                **{f"sit-{d}": {"frames": frames[d]["sit"], "frameRate": 1, "repeat": 0} for d in DIRS},
            },
            "notes": "left frames are an exact horizontal mirror of right frames (already baked into the sheets; do not flip at runtime). pet1/pet2: kneeling on one knee, the near hand reaching forward and down to stroke the house cat; drawn for the side views only, the front and back rows repeat idle there. sit1/sit2: sitting on a swing seat, hands on the rope in front of the chest, the shins hanging (sit1) or the legs stretched forward (sit2); the rope meets the seat at frame pixel (20, 39); side views only, the front and back rows repeat idle there.",
        },
        "layers": layers,
        "categories": cats,
        "paletteFile": "palette.json",
        "compositionRules": {
            "layerOrder": [l["id"] for l in layers],
            "hidesBottom": ["overalls"],
            "rules": [
                "Draw layers in layerOrder, every layer using the same frame index and the same anchor.",
                "A layer is skipped when the selected option has no asset for it (e.g. hair 'bald', glasses 'none', hair-back for short styles).",
                "top = overalls: do not draw the bottom layer, but keep the bottom and bottomColor selections in the saved config.",
                "top = overalls: topColor recolours the overall fabric; the tee underneath is a fixed neutral (#DAD5C9).",
                "top = apron: the apron canvas is fixed (#BFA27B); topColor recolours the t-shirt under it; bottom and shoes stay visible.",
                "Shoes are always drawn (no barefoot option). Overall legs stop above the shoe.",
                "No per-direction or per-frame order exceptions are needed: occlusion is baked into the sheets (e.g. in the 'up' direction long hair and braids are in hair-front because they fall over the back; arms are pre-cut out of bottoms/tops where the hand passes in front).",
                "Recolour each layer only with its own paletteGroup (see palette.json), single pass, exact RGB match.",
            ],
            "unusedSuggestedLayers": {
                "garment-overlay": "merged into 'top' — overalls/apron details are pre-occluded around the arms",
                "hands-front": "not needed — clothing sheets already leave hand pixels uncovered",
            },
        },
        "defaultAvatar": {
            "skin": "skin-03", "hair": "short", "hairColor": "hair-dark-brown", "top": "tshirt",
            "topColor": "clothing-purple", "bottom": "trousers", "bottomColor": "bottoms-denim",
            "shoes": "sneakers", "shoeColor": "ink", "glasses": "none",
        },
    }


def main():
    with open(os.path.join(ROOT, "palette.json"), "w") as f:
        json.dump(palette_json(), f, indent=2, ensure_ascii=False)
    with open(os.path.join(ROOT, "manifest.json"), "w") as f:
        json.dump(manifest_json(), f, indent=2, ensure_ascii=False)
    print("wrote manifest.json, palette.json")


if __name__ == "__main__":
    main()
