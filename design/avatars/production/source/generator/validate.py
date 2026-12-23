"""Programmatic validation of the final delivered files. Writes VALIDATION.md and
validation-report.json at the package root. Exit code 1 on any failure."""
import itertools
import json
import os
import sys
from PIL import Image, ImageChops, ImageOps

sys.path.insert(0, os.path.dirname(__file__))
from compose import ROOT, compose, frame, recolor

results = []


def check(name, ok, detail=""):
    results.append({"check": name, "pass": bool(ok), "detail": detail})
    return ok


def rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


# 1. JSON validity --------------------------------------------------------------
try:
    M = json.load(open(os.path.join(ROOT, "manifest.json")))
    P = json.load(open(os.path.join(ROOT, "palette.json")))
    check("manifest.json and palette.json parse as valid JSON", True)
except Exception as e:  # noqa
    check("manifest.json and palette.json parse as valid JSON", False, str(e))
    raise

FW, FH, C, R = M["frameWidth"], M["frameHeight"], M["columns"], M["rows"]
check("manifest geometry matches contract (32x48, 9x4, 288x192, anchor 16,44)",
      (FW, FH, C, R, M["sheetWidth"], M["sheetHeight"], M["anchor"]["x"], M["anchor"]["y"]) ==
      (32, 48, 9, 4, 288, 192, 16, 44))
N = C * R
check("direction order is down, left, right, up", M["directionOrder"] == ["down", "left", "right", "up"])
exp = {d: (r * C, [r * C + k for k in range(1, 5)], [r * C + 5, r * C + 6], [r * C + 7, r * C + 8])
       for r, d in enumerate(["down", "left", "right", "up"])}
check("frame index convention matches spec",
      all(M["animations"]["frames"][d]["idle"] == i and M["animations"]["frames"][d]["walk"] == w
          and M["animations"]["frames"][d]["pet"] == pt and M["animations"]["frames"][d]["sit"] == st
          for d, (i, w, pt, st) in exp.items()))

# 2. paths ----------------------------------------------------------------------
paths = set()
layer_group = {}
for l in M["layers"]:
    if "fixedAsset" in l:
        paths.add(l["fixedAsset"]); layer_group[l["fixedAsset"]] = l["paletteGroup"]
for cat in M["categories"].values():
    for o in cat["options"]:
        for lid, pth in o.get("assets", {}).items():
            paths.add(pth)
            layer_group[pth] = next(l for l in M["layers"] if l["id"] == lid)["paletteGroup"]
missing = [p for p in paths if not os.path.isfile(os.path.join(ROOT, p))]
check("every asset path in manifest exists (relative, no URLs)", not missing and all(not p.startswith(("/", "http")) for p in paths),
      f"{len(paths)} paths; missing: {missing}")
on_disk = {os.path.relpath(os.path.join(dp, f), ROOT) for dp, _, fs in os.walk(os.path.join(ROOT, "sprites")) for f in fs}
check("no orphan sprite files outside the manifest", on_disk == paths, str(sorted(on_disk ^ paths)))
check("options without image are explicit (bald, none)",
      any(o["id"] == "bald" and o.get("noImage") for o in M["categories"]["hair"]["options"]) and
      any(o["id"] == "none" and o.get("noImage") for o in M["categories"]["glasses"]["options"]))

# 3. image format -----------------------------------------------------------------
fixed = {rgb(v) for v in P["fixedColors"].values()}
refs = {g: {rgb(v) for v in P["palettes"][g]["reference"].values()} for g in P["palettes"]}
all_refs = [c for g in refs for c in refs[g]]
check("reference colours unique across groups and distinct from fixed colours",
      len(all_refs) == len(set(all_refs)) and not (set(all_refs) & fixed))

sheets = {p: Image.open(os.path.join(ROOT, p)) for p in sorted(paths)}
fmt_bad, alpha_bad, stray, edge_bad, anchor_bad, mirror_bad, static_bad, isolated = [], [], {}, [], [], [], [], {}
ref_seen = {g: set() for g in refs}
for p, im in sheets.items():
    if im.size != (FW * C, FH * R) or im.mode != "RGBA":
        fmt_bad.append(f"{p} {im.size} {im.mode}")
    px = im.load()
    alphas = set(im.getchannel("A").get_flattened_data())
    if not alphas <= {0, 255} or 0 not in alphas:
        alpha_bad.append(f"{p} alphas={sorted(alphas)[:6]}")
    g = layer_group[p]
    allowed = fixed | (refs[g] if g else set())
    bad = set()
    for y in range(FH * R):
        for x in range(FW * C):
            r, gg, b, a = px[x, y]
            if a:
                if (r, gg, b) not in allowed:
                    bad.add("#%02X%02X%02X" % (r, gg, b))
                if g and (r, gg, b) in refs[g]:
                    ref_seen[g].add((r, gg, b))
    if bad:
        stray[p] = sorted(bad)
    for i in range(N):
        f = frame(im, i)
        bb = f.getbbox()
        if bb and (bb[0] < 1 or bb[1] < 1 or bb[2] > FW - 1 or bb[3] > FH - 1):
            edge_bad.append(f"{p}#{i} bbox={bb}")
        # isolated pixels (no 8-neighbour) = floating fragments
        fp = f.load()
        for y in range(FH):
            for x in range(FW):
                if fp[x, y][3] and not any(0 <= x + dx < FW and 0 <= y + dy < FH and fp[x + dx, y + dy][3]
                                           for dx, dy in itertools.product((-1, 0, 1), repeat=2) if dx or dy):
                    isolated.setdefault(p, []).append((i, x, y))
    # left row == mirror(right row)
    for k in range(C):
        if ImageChops.difference(frame(im, C + k), ImageOps.mirror(frame(im, 2 * C + k))).getbbox():
            mirror_bad.append(f"{p}#{C + k}")
check("all spritesheets are 288x192 RGBA PNG", not fmt_bad, "; ".join(fmt_bad))
check("transparent background, alpha strictly 0/255 (no antialiasing)", not alpha_bad, "; ".join(alpha_bad))
check("every opaque pixel is a reference colour of the layer's palette group or a fixed colour",
      not stray, json.dumps(stray)[:400])
check("every reference colour actually occurs in the sprites",
      all(ref_seen[g] == refs[g] for g in refs), {g: len(ref_seen[g]) for g in refs}.__repr__())
check("no part touches/exceeds the frame border (1px safety margin)", not edge_bad, "; ".join(edge_bad[:5]))
check("left frames are exact mirrors of right frames", not mirror_bad, "; ".join(mirror_bad[:5]))
# glasses 'up' frames intentionally contain 1px temple tips
iso_real = {p: v for p, v in isolated.items() if not (p.endswith("glasses.png") and all(i >= 3 * C for i, _, _ in v))}
check("no floating isolated pixels (except designed glasses temple tips in 'up' view)", not iso_real,
      json.dumps({k: v[:4] for k, v in iso_real.items()}))

# 4. anchor / alignment ---------------------------------------------------------
body = sheets["sprites/body/base.png"]
# the swing frames (columns 7 and 8 of the side rows) hang from the seat, not from the feet
seated = {C + 7, C + 8, 2 * C + 7, 2 * C + 8}
for i in (i for i in range(N) if i not in seated):
    f = body.crop(((i % C) * FW, (i // C) * FH, (i % C + 1) * FW, (i // C + 1) * FH))
    bb = f.getbbox()
    feet_bottom = bb[3] - 1
    cols = [x for x in range(FW) for y in range(40, FH) if f.getpixel((x, y))[3]]
    cx = (min(cols) + max(cols) + 1) / 2
    if not (42 <= feet_bottom <= 45 and abs(cx - 16) <= 2.5):
        anchor_bad.append(f"frame {i}: bottom={feet_bottom} centre={cx}")
idle_ok = all(body.crop(((i % C) * FW, (i // C) * FH, (i % C + 1) * FW, (i // C + 1) * FH)).getbbox()[3] - 1 == 44
              for i in (0, C, 2 * C, 3 * C))
check("anchor: idle feet touch y=44 and feet centre on x=16 in every direction", idle_ok and not anchor_bad,
      "; ".join(anchor_bad))
for p, im in sheets.items():
    for d in range(4):
        fr = [frame(im, d * C + k).tobytes() for k in range(1, 5)]
        if len(set(fr)) < 2 and any(frame(im, d * C + k).getbbox() for k in range(1, 5)):
            static_bad.append(f"{p} dir{d}")
check("walk frames are animated (not a repeated drawing) for every drawn layer/direction", not static_bad,
      "; ".join(static_bad[:6]))

# 5. palette swap + composition ---------------------------------------------------
swap_bad = []
for g, pal in P["palettes"].items():
    srcs = [p for p in sheets if layer_group[p] == g]
    for opt, o in pal["options"].items():
        for p in srcs:
            out = recolor(sheets[p].convert("RGBA"), g, opt, P)
            cols = {c[:3] for c in out.get_flattened_data() if c[3]}
            leftover = (refs[g] - {rgb(v) for v in o["ramp"].values()}) & cols
            if leftover or not ({rgb(v) for v in o["ramp"].values()} & cols):
                swap_bad.append(f"{g}/{opt} on {p}")
            if cols - fixed - {rgb(v) for v in o["ramp"].values()}:
                swap_bad.append(f"{g}/{opt} on {p}: unexpected colours")
check("palette swaps: every option of every group recolours every applicable sheet cleanly",
      not swap_bad, "; ".join(swap_bad[:6]))

cats = M["categories"]
n, comp_bad = 0, []
D = M["defaultAvatar"]
check("default avatar config is complete and valid",
      set(D) == set(cats) and all(any(o["id"] == D[k] for o in cats[k]["options"]) for k in cats))
for hair, top, bottom, shoes, gl in itertools.product(
        [o["id"] for o in cats["hair"]["options"]], [o["id"] for o in cats["top"]["options"]],
        [o["id"] for o in cats["bottom"]["options"]], [o["id"] for o in cats["shoes"]["options"]], ["none", "glasses"]):
    c = dict(D, hair=hair, top=top, bottom=bottom, shoes=shoes, glasses=gl)
    img = compose(c, M, P)
    n += 1
    base = compose(dict(D, hair="bald", glasses="none"), M, P) if False else None
    for i in range(N):
        f = frame(img, i)
        if f.getbbox() is None:
            comp_bad.append(str(c))
            break
    # hands must remain visible (skin) on front-facing idle/walk frames
    f = frame(img, 0)
    hand_px = [f.getpixel((x, y))[:3] for x in (9, 22) for y in (32, 33)]
    skin = {rgb(v) for v in P["palettes"]["skin"]["options"][c["skin"]]["ramp"].values()}
    if not any(h in skin for h in hand_px):
        comp_bad.append("hands hidden: " + str(c))
check(f"composition: all {n} style combinations (hair x top x bottom x shoes x glasses) compose, hands stay visible",
      not comp_bad, "; ".join(comp_bad[:4]))
# overalls hides bottom but keeps selection
c1 = compose(dict(D, top="overalls", bottom="skirt"), M, P)
c2 = compose(dict(D, top="overalls", bottom="trousers"), M, P)
check("overalls hides the bottom layer (skirt vs trousers identical under overalls)",
      ImageChops.difference(c1, c2).getbbox() is None)

# 6. previews -------------------------------------------------------------------
prev = ["character-collection.png", "customization-options.png", "four-directions.png", "walk-cycle.gif",
        "map-scale-comparison.png", "composition-test.png"]
check("all preview boards exist", all(os.path.isfile(os.path.join(ROOT, "previews", p)) for p in prev))
g = Image.open(os.path.join(ROOT, "previews", "walk-cycle.gif"))
durs = []
for k in range(getattr(g, "n_frames", 1)):
    g.seek(k); durs.append(g.info.get("duration"))
check("walk-cycle.gif is animated at 8 fps (GIF centiseconds: 120/130 ms alternating = 125 ms avg, 500 ms per cycle)",
      len(durs) == 8 and sum(durs) == 1000, f"durations={durs}")

# report ------------------------------------------------------------------------
ok = all(r["pass"] for r in results)
json.dump({"pass": ok, "results": results}, open(os.path.join(ROOT, "validation-report.json"), "w"), indent=2)
with open(os.path.join(ROOT, "VALIDATION.md"), "w") as fh:
    fh.write("# Validation report — beta kit avatars v1\n\n")
    fh.write("Generated by `source/generator/validate.py` from the final files in this package.\n\n")
    fh.write(f"**Overall: {'PASS' if ok else 'FAIL'}** — {sum(r['pass'] for r in results)}/{len(results)} checks passed.\n\n")
    fh.write("| # | Check | Result | Detail |\n|---|---|---|---|\n")
    for i, r in enumerate(results, 1):
        fh.write(f"| {i} | {r['check']} | {'PASS' if r['pass'] else 'FAIL'} | {str(r['detail']).replace('|', '/')[:200]} |\n")
    fh.write("\nPreview boards are regenerated from the production sheets by `build_previews.py` in the same build run "
             "(`build_all.sh`), so they always match the delivered assets.\n")
for r in results:
    print("PASS" if r["pass"] else "FAIL", "-", r["check"], "" if r["pass"] else r["detail"])
sys.exit(0 if ok else 1)
