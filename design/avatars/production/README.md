# beta kit — modular pixel-art avatars · v1.0.0

**Data:** 01/12/2026
**Document:** beta kit — um livro instrucional habitável
**Role:** Pixel Art Designer & Character System Designer
**Page:** Modular Avatar Assets

A paper-doll sprite system for the beta kit virtual makerspace. Every option
(skin, hair, top, bottom, shoes, glasses) is its own layer, and every colour is a
palette swap, so no full-character images are pre-rendered.

> This package contains **assets and documentation only**. It has no editor, Svelte UI or Phaser code.

---

## 1. Package contents

```
beta-kit-avatars-v1/
├── manifest.json            machine-readable contract (read this first)
├── palette.json             colour-swap system
├── README.md                this file
├── LICENSE.md               provenance & licensing status
├── VALIDATION.md            human-readable validation report
├── validation-report.json   same, machine-readable
├── sprites/
│   ├── body/base.png
│   ├── hair/   short, side-part, curly, afro, bun,
│   │           long-front, long-back, braids-front, braids-back
│   ├── tops/   tshirt, shirt, overalls, apron
│   ├── bottoms/ trousers, shorts, skirt
│   ├── shoes/  sneakers, boots
│   └── accessories/glasses.png
├── source/
│   ├── build_all.sh         regenerates everything + runs validation
│   ├── generator/*.py       procedural source of every pixel
│   └── avatar-layers.ora    all sheets as layers (Krita / GIMP / Pinta)
└── previews/                review boards (Canva-ready, upscaled, with labels)
    ├── character-collection.png   12 composed avatars
    ├── customization-options.png  every option + id + colour ramp
    ├── four-directions.png
    ├── walk-cycle.gif             4 avatars × 4 directions
    ├── map-scale-comparison.png   real map, native 1:1 + 4× details
    ├── map-scale-full-native.png  full 2048×1536 map with avatars (extra)
    └── composition-test.png       layer stacks for the risky combinations
```

## 2. Sprite contract

| Property | Value |
|---|---|
| Frame | 32 × 48 px |
| Sheet | 288 × 192 px (9 columns × 4 rows, 36 frames, no padding) |
| Format | PNG RGBA, alpha strictly 0 or 255, transparent background |
| Anchor | **x = 16, y = 44**, local to each frame. This is the ground contact between the feet. In Phaser: `setOrigin(16/32, 44/48)` = `(0.5, 0.9167)` |
| Visible avatar | body 16 × 35 px (bald); 18–24 px wide and 37–42 px tall with hair (afro is the largest) |
| Rows | 0 down · 1 left · 2 right · 3 up |
| Columns | 0 idle · 1–4 walk · 5–6 pet · 7–8 sit |
| Walk | 8 fps, 4 frames, 500 ms loop |
| Pet | 4 fps, 2 frames, looped: kneeling, the hand strokes the house cat (side views only) |
| Sit | 2 frames, shown by the game one at a time: sitting on a swing seat, the shins hanging (`sit1`) or the legs stretched forward (`sit2`) (side views only) |

Frame indices (0-based): down 0 / 1-4 / 5-6 / 7-8 · left 9 / 10-13 / 14-15 / 16-17 · right 18 / 19-22 / 23-24 / 25-26 · up 27 / 28-31 / 32-33 / 34-35 (idle / walk / pet / sit).

The petting frames (added 2026-12-09) kneel on the far knee with the near knee bent in front;
everything above the hips is the idle pose 6 px lower, and the near arm reaches forward and
down, the hand 3 px further out in the second frame. They are drawn for the side views only:
the front and back rows repeat idle in columns 5–6.

The swing frames (added 2026-12-23, `SitPose`) sit on a seat under the thighs, both hands
holding the rope in front of the chest; everything above the hips is the idle pose 4 px lower.
The rope passes through the hands at x = 20 and meets the seat at (20, 39): the game hangs the
frame from that point and turns it with the rope, so these frames are not held to the feet
anchor. They are drawn for the side views only: the front and back rows repeat idle in
columns 7–8.

The walk cycle goes contact → passing → contact → passing. The body rises 1 px on
passing frames. Legs alternate with the opposite arm swinging. In front and back
views the forward foot is drawn 1 px lower (or higher) for depth. Every layer is drawn
from the same pose model, so hair, clothes and glasses follow the body exactly.

The left row is an exact pixel mirror of the right row. It is already baked into the
sheet, so **do not flip sprites at runtime.**

## 3. Layer order (composition)

| Order | Layer | Source | Recoloured by |
|---|---|---|---|
| 1 | `hair-back` | hair option → `assets["hair-back"]` | hair palette ← `hairColor` |
| 2 | `body` | `sprites/body/base.png` (always) | skin palette ← `skin` |
| 3 | `bottom` | bottom option | bottoms palette ← `bottomColor` |
| 4 | `shoes` | shoes option | shoes palette ← `shoeColor` |
| 5 | `top` | top option | clothing palette ← `topColor` |
| 6 | `hair-front` | hair option → `assets["hair-front"]` | hair palette ← `hairColor` |
| 7 | `glasses` | glasses option | none (fixed colours) |

* If the selected option has no asset for a layer, skip that layer. This covers `bald`, glasses `none`, and `hair-back` for short styles.
* **Overalls** (`top = overalls`): do not draw the `bottom` layer, but keep `bottom` and `bottomColor` in the saved config. `topColor` recolours the overall fabric (bib, straps, legs). The tee underneath is a fixed neutral (#DAD5C9).
* **Apron** (`top = apron`): the apron canvas is fixed (#BFA27B). `topColor` recolours the t-shirt under it. Bottom and shoes stay visible below and beside the apron.
* **No per-direction or per-frame order exceptions are needed.** Occlusion is baked into the sheets:
  - In the `up` direction, long hair and braids fall over the back, so they live in `hair-front`.
  - In side views, the far braid sits in `braids-back` behind the body.
  - Tops and bottoms are pre-cut around the arm and hand that pass in front of them.
  - The suggested `garment-overlay` and `hands-front` layers were not needed. The overall bib, straps, legs and the apron are part of the `top` sheet.
* `long-back` only has pixels in the `down` row. `braids-back` only has pixels in the `left`/`right` rows. All other frames are transparent by design.

## 4. Colour system (`palette.json`)

Each recolourable group uses a 4-tone ramp: **outline, shadow, base, highlight**.

| Group | Applies to layers | Reference ramp drawn in the PNGs |
|---|---|---|
| `skin` | body | skin-03 |
| `hair` | hair-back, hair-front | hair-dark-brown |
| `clothing` | top | clothing-purple |
| `bottoms` | bottom | bottoms-denim |
| `shoes` | shoes | **brown** (the ink ramp is too dark to keep 4 distinct tones, so brown is the reference; the default *config* is still `ink`) |

How to recolour a layer:

1. Take `palettes[group].reference` (tone → hex) and `palettes[group].options[id].ramp` (tone → hex).
2. Build `map[referenceHex[tone]] = targetHex[tone]`.
3. Replace pixels by exact RGB match, **in a single pass from the original sheet**. Some destinations equal other groups' references, so never chain replacements.

The 20 reference colours are unique across all groups and never collide with
`fixedColors`. Fixed colours are never replaced. They cover eyes, glasses, apron canvas,
overalls tee, buttons, soles and hair ties.

Pseudocode for an offscreen canvas, done once per (sheet, option) and cached:

```
for each pixel (r,g,b,a) with a == 255:
    key = hex(r,g,b)
    if key in map: pixel = map[key]
```

## 5. Default avatar

```json
{ "skin": "skin-03", "hair": "short", "hairColor": "hair-dark-brown",
  "top": "tshirt", "topColor": "clothing-purple", "bottom": "trousers",
  "bottomColor": "bottoms-denim", "shoes": "sneakers", "shoeColor": "ink",
  "glasses": "none" }
```

The ten config keys are the same as the `categories` in `manifest.json`.

## 6. Regenerating / extending

```sh
pip install pillow
sh source/build_all.sh path/to/betakit-instrucional/design/tiled/production/preview.png
```

All art is drawn pixel by pixel at native resolution in `source/generator/sprites.py`.
Nothing is downscaled.

To add a new hair style or garment:

1. Write a draw function that uses the shared `Pose`.
2. Register it in `build_sprites.py` and `build_data.py`.
3. Run the build. Validation fails if the new asset breaks the contract.

`source/avatar-layers.ora` holds every sheet as a layer for hand editing in Krita, GIMP or Pinta.
In Aseprite, use *File → Import Sprite Sheet* on any PNG with a 32×48 grid.

## 7. Known limitations (stated explicitly)

* **No native `.aseprite` file.** The editable sources are the procedural generator (Python) plus a layered OpenRaster (`.ora`). If you edit pixels by hand, keep every colour inside the documented palettes, or validation will flag it.
* The left row is a mirror of the right row. Asymmetric details flip with it, such as the side-part parting and the shirt pocket.
* From the back, glasses show only as 1 px temple tips at the sides of the head. This is intentional, and the only isolated pixels in the package.
* Overall legs stop one row above the sneaker. With boots, the top row of the boot is hidden under the overall leg (trousers tucked over the boot).
* The base body is a neutral mannequin with no underwear. A top and a bottom (or overalls) are always selected, so the bare body is never shown.
* The map comparison uses `design/tiled/production/preview.png` from the public repository, because no map image was attached to the brief. The map itself was not modified.
* GIF timing uses 120/130 ms alternating frames. GIFs store centiseconds, so 125 ms is not possible. The average is 125 ms, or 8 fps.
* Validation covers format, anchor, palette, composition and preview generation programmatically (see `VALIDATION.md`). The art has been reviewed visually at native and zoomed scale, but **not yet play-tested inside the running Phaser scene.**
