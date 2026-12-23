"""beta kit avatars v1 — procedural pixel-art sprite generator.

All art is authored here, pixel by pixel, at native resolution (32x48 frames).
Each layer is drawn from one shared pose model, so every part follows exactly
the same anchor, bob and limb positions in all 36 frames: per direction, idle,
four walk frames, two petting frames (kneeling, side views only) and two swing
frames (sitting on a swing seat, side views only).

Coordinates are local to a frame. Anchor = (16, 44): ground contact between
the feet (pixel columns 15|16, bottom row 44).
"""
from palettes import FIXED, reference_ramp, TONE_KEYS

FW, FH = 32, 48
COLS, ROWS = 9, 4
WALK_COLS = 5            # idle + 4 walk frames; columns 5 and 6 are the petting frames
SIT_COLS = 7             # columns 7 and 8 are the swing frames
DIRS = ["down", "left", "right", "up"]
ANCHOR = (16, 44)

# ---------------------------------------------------------------- primitives

def rect(x0, y0, x1, y1):
    return {(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)}


def spans(y0, rows):
    """rows: list of (x0, x1) or None, starting at y0."""
    m = set()
    for i, r in enumerate(rows):
        if r is None:
            continue
        for seg in (r if isinstance(r[0], tuple) else [r]):
            for x in range(seg[0], seg[1] + 1):
                m.add((x, y0 + i))
    return m


def ellipse(cx, cy, rx, ry):
    m = set()
    for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
        for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
            dx, dy = (x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry
            if dx * dx + dy * dy <= 1.0:
                m.add((x, y))
    return m


def limb(x_top, y_top, x_bot, y_bot, x0off, x1off):
    """Vertical-ish limb: for each row, a span [cx+x0off, cx+x1off], cx lerped."""
    m = set()
    n = max(1, y_bot - y_top)
    for y in range(y_top, y_bot + 1):
        t = (y - y_top) / n
        cx = round(x_top + (x_bot - x_top) * t)
        for x in range(cx + x0off, cx + x1off + 1):
            m.add((x, y))
    return m


def path(points, x0, x1, y0, y1):
    """A thick polyline: a (x0..x1, y0..y1) brush stamped along each segment."""
    m = set()
    for a, b in zip(points, points[1:]):
        n = max(abs(b[0] - a[0]), abs(b[1] - a[1]), 1)
        for i in range(n + 1):
            cx = round(a[0] + (b[0] - a[0]) * i / n)
            cy = round(a[1] + (b[1] - a[1]) * i / n)
            m |= rect(cx + x0, cy + y0, cx + x1, cy + y1)
    return m


def rows_of(mask, y0, y1):
    return {p for p in mask if y0 <= p[1] <= y1}


def mirror(mask):
    return {(FW - 1 - x, y) for x, y in mask}


N4 = ((1, 0), (-1, 0), (0, 1), (0, -1))


class Canvas:
    """A frame of tokens. token = (group, tone) e.g. ('skin','b') or ('fix','eye')."""

    def __init__(self):
        self.px = {}

    def put(self, p, tok):
        x, y = p
        if 0 <= x < FW and 0 <= y < FH:
            self.px[p] = tok

    def fill(self, mask, tok, clip=()):
        for p in mask:
            if p not in clip:
                self.put(p, tok)

    def part(self, mask, group, merge=(), clip=(), hl=True, sh=True, outline=True):
        """Paint a shaded part: outline on silhouette edge, shadow on bottom/right
        rim, highlight on top rim. `merge` pixels count as inside (no outline
        against them). `clip` pixels are never painted."""
        inside = set(mask) | set(merge)
        edge = {p for p in mask if any((p[0] + dx, p[1] + dy) not in inside for dx, dy in N4)}
        if not outline:
            edge = set()
        interior = set(mask) - edge
        for p in mask:
            if p in clip:
                continue
            x, y = p
            if p in edge:
                t = "o"
            elif sh and ((x, y + 1) not in interior and (x, y + 1) not in merge
                         or (x + 1, y) not in interior and (x + 1, y) not in merge):
                t = "s"
            elif hl and (x, y - 1) not in interior:
                t = "h"
            else:
                t = "b"
            self.put(p, (group, t))

    def erase(self, mask):
        for p in mask:
            self.px.pop(p, None)


# ---------------------------------------------------------------- pose model
# Walk cycle (8 fps, 4 frames = 500 ms): contact A, passing, contact B, passing.

class Pose:
    def __init__(self, d, f):
        self.d, self.f = d, f
        side = d in ("left", "right")
        self.side = side
        self.b = -1 if f in (2, 4) else 0          # body bob (up on passing)
        b = self.b
        self.hy = 10 + b                             # head top row
        self.shoulder = 25 + b
        self.hip = 34 + b

        if not side:
            # foot bottoms (screen-left leg A, screen-right leg B)
            # front view: forward foot sits 1px lower (closer to camera)
            fwd = 1 if d == "down" else -1
            footA = {0: 44, 1: 44 - fwd, 2: 42, 3: 44 + fwd, 4: 44}[f]
            footB = {0: 44, 1: 44 + fwd, 2: 44, 3: 44 - fwd, 4: 42}[f]
            handA = {0: 0, 1: fwd, 2: 0, 3: -fwd, 4: 0}[f]
            handB = -handA
            self.feet = [footA, footB]
            self.hands = [handA, handB]
            self.head = spans(self.hy, [(11, 20), (9, 22)] + [(8, 23)] * 11 + [(9, 22), (11, 20)])
            self.torso = spans(24 + b, [(11, 20)] + [(10, 21)] * 10)       # y 24..34
            self.armA = limb(9, self.shoulder, 9, 33 + b + handA, -1, 1)    # x 8..10
            self.armA -= {(8, self.shoulder)}
            self.armB = limb(22, self.shoulder, 22, 33 + b + handB, -1, 1)  # x 21..23
            self.armB -= {(23, self.shoulder)}
            self.handA = rows_of(self.armA, 32 + b + handA, 33 + b + handA)
            self.handB = rows_of(self.armB, 32 + b + handB, 33 + b + handB)
            self.legA = rect(11, self.hip, 15, footA)
            self.legB = rect(16, self.hip, 20, footB)
            self.front_arms = self.armA | self.armB
        else:
            # drawn facing RIGHT; 'left' is produced by mirroring the whole frame
            near_x = {0: 16, 1: 18, 2: 16, 3: 14, 4: 16}[f]
            far_x = {0: 16, 1: 14, 2: 15, 3: 18, 4: 16}[f]
            near_bot = {0: 44, 1: 44, 2: 44, 3: 44, 4: 42}[f]
            far_bot = {0: 44, 1: 44, 2: 42, 3: 44, 4: 44}[f]
            swing = {0: 0, 1: -1, 2: 0, 3: 1, 4: 0}[f]   # near arm, opposite near leg
            self.near_fx, self.far_fx = near_x, far_x
            self.feet = [far_bot, near_bot]
            self.head = spans(self.hy, [(11, 20), (10, 21)] + [(9, 22)] * 11 + [(10, 22), (12, 20)])
            self.torso = spans(24 + b, [(13, 18)] + [(12, 19)] * 10)
            self.armNear = limb(16, self.shoulder, 16 + 2 * swing, 33 + b, -1, 1)
            self.armFar = limb(16, self.shoulder, 16 - 3 * swing, 33 + b, -1, 1)
            self.handNear = rows_of(self.armNear, 32 + b, 33 + b)
            self.legFar = limb(16, self.hip, far_x, far_bot, -2, 1)
            self.legNear = limb(16, self.hip, near_x, near_bot, -2, 1)
            self.front_arms = set(self.armNear)

    kneel = False

    # shoe masks -------------------------------------------------------------
    def shoes(self, h):
        """List of (mask, is_far) for shoe/foot of height h rows."""
        out = []
        if not self.side:
            for x0, bot in ((10, self.feet[0]), (16, self.feet[1])):
                m = rect(x0, bot - h + 1, x0 + 5, bot)
                m -= {(x0, bot - h + 1), (x0 + 5, bot - h + 1)}
                out.append((m, False))
        else:
            for fx, bot, far in ((self.far_fx, self.feet[0], True), (self.near_fx, self.feet[1], False)):
                m = rect(fx - 2, bot - h + 1, fx + 3, bot)
                m -= {(fx + 3, bot - h + 1)}
                out.append((m, far))
        return out


class KneelPose(Pose):
    """Petting pose, side view facing right ('left' is mirrored): down on the far
    knee, the near knee bent in front, the near arm reaching forward and down to
    stroke something small on the floor in front (the house cat). Everything above
    the hips is the idle pose lowered by DROP rows, so hair, tops and glasses follow
    through `b`. `stroke` 0/1 moves the hand 3 px forward and 1 px up."""
    DROP = 6
    NEAR = [(22, 40), (22, 44)]          # knee, foot (from the hip at x 16)
    FAR = [(15, 44), (9, 44)]            # knee on the floor, foot lying behind
    HANDS = [(25, 37), (28, 36)]
    FAR_HAND = (20, 40)                  # far hand rests on the near knee

    kneel = True

    def __init__(self, stroke):
        super().__init__("right", 0)
        self.f = WALK_COLS + stroke
        self.b = b = self.DROP
        self.hy = 10 + b
        self.shoulder = 25 + b
        self.hip = 34 + b
        self.head = spans(self.hy, [(11, 20), (10, 21)] + [(9, 22)] * 11 + [(10, 22), (12, 20)])
        self.torso = spans(24 + b, [(13, 18)] + [(12, 19)] * 10)
        self.near_path = [(16, self.hip)] + self.NEAR
        self.far_path = [(16, self.hip)] + self.FAR
        self.near_fx, near_bot = self.NEAR[-1]
        self.far_fx, far_bot = self.FAR[-1]
        self.feet = [far_bot, near_bot]
        below_hip = rect(0, self.hip, FW - 1, ANCHOR[1])
        self.legNear = path(self.near_path, -2, 1, -1, 1) & below_hip
        self.legFar = path(self.far_path, -2, 1, -1, 1) & below_hip
        hx, hy = self.HANDS[stroke]
        self.armNear = (path([(16, self.shoulder), (hx, hy)], -1, 1, 0, 2) | rect(hx - 1, hy, hx + 2, hy + 2)) & rect(0, self.shoulder, FW - 1, ANCHOR[1])
        self.armFar = path([(15, self.shoulder), self.FAR_HAND], -1, 1, 0, 1)
        self.handNear = rect(hx - 1, hy, hx + 2, hy + 2)
        self.front_arms = set(self.armNear)


class SitPose(Pose):
    """Swing pose, side view facing right ('left' is mirrored): sitting on a seat
    under the thighs, both hands holding the rope in front of the chest. Everything
    above the hips is the idle pose lowered by DROP rows. `kick` 0 hangs the shins
    under the seat, 1 stretches the legs forward. The rope passes through the hands
    at x = SEAT[0] and meets the seat at SEAT (the game hangs the frame there)."""
    DROP = 4
    SEAT = (20, 39)
    LEGS = [
        ([(16, 1), (23, 1), (22, 7)], [(15, 1), (22, 1), (20, 7)]),   # knees bent
        ([(16, 1), (23, 1), (26, 4)], [(15, 1), (22, 1), (24, 5)]),   # legs stretched
    ]

    kneel = True        # legs and sleeves follow paths, as in the kneeling pose

    def __init__(self, kick):
        super().__init__("right", 0)
        self.f = SIT_COLS + kick
        self.b = b = self.DROP
        self.hy = 10 + b
        self.shoulder = s = 25 + b
        self.hip = h = 34 + b
        self.head = spans(self.hy, [(11, 20), (10, 21)] + [(9, 22)] * 11 + [(10, 22), (12, 20)])
        self.torso = spans(24 + b, [(13, 18)] + [(12, 19)] * 10)
        near, far = ([(x, h + dy) for x, dy in leg] for leg in self.LEGS[kick])
        self.near_path, self.far_path = near, far
        self.near_fx, near_bot = near[-1]
        self.far_fx, far_bot = far[-1]
        self.feet = [far_bot, near_bot]
        below_hip = rect(0, h, FW - 1, FH - 1)
        self.legNear = path(near, -2, 1, -1, 1) & below_hip
        self.legFar = path(far, -2, 1, -1, 1) & below_hip
        hx, hy = self.SEAT[0], s + 3
        self.armNear = path([(16, s), (17, s + 5), (hx, hy)], -1, 1, 0, 1)
        self.armFar = path([(15, s), (16, s + 5), (hx - 1, hy - 1)], -1, 1, 0, 1)
        self.handNear = rect(hx - 1, hy, hx + 1, hy + 1)
        self.front_arms = set(self.armNear)


def frame_pose(d, f):
    """Pose for column f of direction d. Petting and swing frames exist for side
    views only; front and back views repeat the idle pose there."""
    if f < WALK_COLS:
        return Pose(d, f)
    if d not in ("left", "right"):
        return Pose(d, 0)
    if f < SIT_COLS:
        return KneelPose(f - WALK_COLS)
    return SitPose(f - SIT_COLS)


# ---------------------------------------------------------------- layers

def draw_body(p):
    c = Canvas()
    if not p.side:
        c.part(p.legA, "skin", hl=False)
        c.part(p.legB, "skin", hl=False)
        for m, _ in p.shoes(2):
            c.part(m, "skin", hl=False)
        c.part(p.torso, "skin")
        c.part(p.head, "skin")
        c.part(p.armA, "skin")
        c.part(p.armB, "skin")
        if p.d == "down":
            ey = p.hy + 8
            for x in (12, 19):
                c.fill({(x, ey), (x, ey + 1)}, ("fix", "eye"))
            c.fill({(15, p.hy + 12), (16, p.hy + 12)}, ("skin", "s"))  # mouth
    else:
        c.part(p.armFar, "skin", hl=False)
        c.part(p.legFar, "skin", hl=False)
        c.part(p.legNear, "skin", hl=False)
        for m, _ in p.shoes(2):
            c.part(m, "skin", hl=False)
        c.part(p.torso, "skin")
        c.part(p.head, "skin")
        # nose bump + eye
        c.fill({(23, p.hy + 9), (23, p.hy + 10)}, ("skin", "o"))     # nose bump
        c.fill({(22, p.hy + 9), (22, p.hy + 10)}, ("skin", "b"))
        c.fill({(20, p.hy + 8), (20, p.hy + 9)}, ("fix", "eye"))
        c.fill({(21, p.hy + 12)}, ("skin", "s"))
        c.part(p.armNear, "skin")
    return c


# ---- bottoms ---------------------------------------------------------------

def pant_legs(p, length, stop_above=None):
    """Pant leg masks. length: rows below hip (None = full). Returns list of
    (mask, far)."""
    out = []
    if p.kneel:
        for pts, bot, far in ((p.far_path, p.feet[0], True), (p.near_path, p.feet[1], False)):
            end = bot - 2 if stop_above is None else bot - stop_above
            m = path(pts, -3, 1, -1, 1) & rect(0, p.hip, FW - 1, ANCHOR[1])
            # leave the shoe free at the foot end of the leg
            m = {q for q in m if not (q[1] > end and abs(q[0] - pts[-1][0]) <= 3)}
            if length is not None:
                # shorts: only the thigh, `length` rows from the hip
                m = path(pts[:2], -3, 1, -1, 1) & rect(0, p.hip, FW - 1, ANCHOR[1])
                m = {q for q in m if abs(q[0] - pts[0][0]) <= length + 1 and q[1] <= p.hip + length}
            out.append((m, far))
    elif not p.side:
        for (x0, x1), bot in (((10, 15), p.feet[0]), ((16, 21), p.feet[1])):
            end = bot - 2 if stop_above is None else bot - stop_above
            if length is not None:
                end = min(end, p.hip + length)
            out.append((rect(x0, p.hip, x1, end), False))
    else:
        for fx, bot, far in ((p.far_fx, p.feet[0], True), (p.near_fx, p.feet[1], False)):
            end = bot - 2 if stop_above is None else bot - stop_above
            if length is not None:
                end = min(end, p.hip + length)
            m = limb(16, p.hip, fx, bot, -3, 1)
            out.append(({q for q in m if q[1] <= end}, far))
    return out


def hip_band(p):
    if not p.side:
        return rect(10, p.hip - 1, 21, p.hip + 1)
    return rect(12, p.hip - 1, 19, p.hip + 1)


def draw_bottoms(p, style, group="bottoms", canvas=None, stop_above=None):
    c = canvas or Canvas()
    clip = p.front_arms
    if style in ("trousers", "shorts"):
        length = None if style == "trousers" else 4
        legs = pant_legs(p, length, stop_above)
        band = hip_band(p)
        if p.side:
            far = [m for m, f in legs if f][0]
            near = [m for m, f in legs if not f][0]
            c.part(far, group, hl=False, clip=clip)
            c.part(near | band, group, clip=clip)
        else:
            for m, _ in legs:
                c.part(m, group, merge=band, clip=clip, hl=False)
            c.part(band, group, merge=legs[0][0] | legs[1][0], clip=clip)
            # inner seam between legs
            seam_bot = min(max(y for _, y in legs[0][0]), max(y for _, y in legs[1][0]))
            for y in range(p.hip + 2, seam_bot + 1):
                for x in (15, 16):
                    if (x, y) not in clip:
                        c.put((x, y), (group, "o"))
        if style == "shorts":
            pass
    elif style == "skirt":
        # A-line skirt, hem 6 rows below hip, swings 1px with the walk
        sw = {1: 1, 3: -1}.get(p.f, 0)
        if not p.side:
            rows = [(10, 21), (10, 21), (10, 21), (9, 22), (9, 22), (9, 22), (8, 23)]
        else:
            rows = [(12, 19), (12, 20), (11, 20), (11, 21), (11, 21), (10, 21), (10, 22)]
            rows = [(a + (sw if i > 3 else 0), b2 + (sw if i > 3 else 0)) for i, (a, b2) in enumerate(rows)]
        m = spans(p.hip - 1, rows)
        c.part(m, group, clip=clip)
        # pleats
        if not p.side:
            for x in (12, 15, 16, 19):
                for y in (p.hip + 3, p.hip + 4):
                    if (x, y) not in clip:
                        c.put((x, y), (group, "s"))
        else:
            for y in (p.hip + 3, p.hip + 4):
                c.put((15 + sw, y), (group, "s"))
    return c


# ---- shoes -----------------------------------------------------------------

def draw_shoes(p, style):
    c = Canvas()
    h = 3 if style == "sneakers" else 4
    for m, far in p.shoes(h):
        bot = max(y for _, y in m)
        upper = {q for q in m if q[1] < bot}
        sole = {q for q in m if q[1] == bot}
        c.part(upper, "shoes", merge=sole, hl=not far)
        if style == "sneakers":
            c.part(sole, "fix", outline=False)
            for q in sole:
                c.put(q, ("fix", "sole-light"))
            xs = sorted(x for x, _ in sole)
            c.put((xs[0], bot), ("fix", "sole-light-edge"))
            c.put((xs[-1], bot), ("fix", "sole-light-edge"))
            if not p.side and p.d == "down":
                mid = (xs[0] + xs[-1]) // 2
                c.put((mid, bot - 2), ("fix", "button-light"))     # lace
                c.put((mid + 1, bot - 2), ("fix", "button-light"))
        else:
            for q in sole:
                c.put(q, ("fix", "sole-dark"))
            top = min(y for _, y in m)
            xs = sorted(x for x, y in m if y == top + 1)
            for x in xs[1:-1]:
                c.put((x, top + 1), ("shoes", "s"))                 # boot cuff line
            if p.side:
                c.put((xs[-1] - 1 if far else xs[-1] - 1, bot - 1), ("shoes", "h"))
    return c


# ---- tops ------------------------------------------------------------------

def sleeves(p, rows):
    """Sleeve masks covering the top `rows` rows of each arm. Returns (front, far)."""
    y1 = p.shoulder + rows - 1
    if p.kneel:
        # the near arm reaches forward: the sleeve covers its first `rows` px from the shoulder
        near = {q for q in p.armNear if (q[0] - 16) ** 2 + (q[1] - p.shoulder) ** 2 <= (rows + 1) ** 2}
        return [near], [rows_of(p.armFar, 0, y1)]
    if not p.side:
        return [rows_of(p.armA, 0, y1), rows_of(p.armB, 0, y1)], []
    return [rows_of(p.armNear, 0, y1)], [rows_of(p.armFar, 0, y1)]


def top_torso(p):
    return set(p.torso)


def draw_shirt_base(c, p, group, sleeve_rows, collar=None):
    front, far = sleeves(p, sleeve_rows)
    for m in far:
        c.part(m, group, hl=False)
    c.part(top_torso(p), group, merge=p.head, clip=p.front_arms)
    for m in front:
        c.part(m, group, merge=set())
    return front


def draw_top(p, style):
    c = Canvas()
    b = p.b
    if style == "tshirt":
        draw_shirt_base(c, p, "clothing", 4)
        if p.d == "down":
            c.fill({(14, 25 + b), (15, 26 + b), (16, 26 + b), (17, 25 + b)}, ("clothing", "o"))
        elif p.side:
            c.fill({(18, 25 + b)}, ("clothing", "o"))
    elif style == "shirt":
        draw_shirt_base(c, p, "clothing", 7)
        if p.d == "down":
            # collar points + placket + buttons
            for q in ((13, 24 + b), (14, 25 + b), (18, 24 + b), (17, 25 + b)):
                c.put(q, ("clothing", "h"))
            c.fill({(13, 25 + b), (18, 25 + b), (15, 26 + b), (16, 26 + b)}, ("clothing", "o"))
            for y in range(27 + b, 34 + b):
                c.put((15, y), ("clothing", "o"))
            for y in (28 + b, 31 + b):
                c.put((16, y), ("fix", "button-light"))
            # breast pocket
            c.fill({(18, 28 + b), (19, 28 + b)}, ("clothing", "o"))
            c.fill({(18, 29 + b), (19, 29 + b)}, ("clothing", "s"))
        elif p.side:
            c.fill({(17, 24 + b), (18, 24 + b), (18, 25 + b)}, ("clothing", "h"))
            c.fill({(17, 25 + b)}, ("clothing", "o"))
            for y in (28 + b, 31 + b):
                if (19, y) not in p.front_arms:
                    c.put((19, y), ("fix", "button-light"))
        else:  # up: collar band
            for x in range(12, 20):
                c.put((x, 24 + b), ("clothing", "h"))
            c.fill({(11, 24 + b), (20, 24 + b)}, ("clothing", "o"))
            for y in range(28 + b, 33 + b):
                c.put((15, y), ("clothing", "s"))       # back yoke pleat
    elif style == "overalls":
        # fixed neutral tee underneath
        draw_shirt_base(c, p, "tee", 4)
        # trousers part (selected clothing colour), drawn over shoes' top edge? no:
        # stops 1 row above the shoe so selected shoes stay fully visible.
        sneaker_h = 3
        draw_bottoms(p, "trousers", group="clothing", canvas=c, stop_above=sneaker_h)
        clip = p.front_arms
        if not p.side:
            if p.d == "down":
                bib = rect(12, 28 + b, 19, 34 + b)
                c.part(bib, "clothing", merge=hip_band(p), clip=clip)
                for x in (12, 19):
                    c.part(rect(x, 24 + b, x, 27 + b) if False else set(), "clothing")
                for x in (12, 19):
                    for y in range(24 + b, 28 + b):
                        c.put((x, y), ("clothing", "o"))
                    for y in range(25 + b, 28 + b):
                        c.put((x + (1 if x == 12 else -1), y), ("clothing", "b"))
                c.put((13, 28 + b), ("fix", "button-gold"))
                c.put((18, 28 + b), ("fix", "button-gold"))
                c.fill(rect(14, 30 + b, 17, 30 + b), ("clothing", "o"))   # bib pocket
                c.fill(rect(14, 31 + b, 17, 31 + b), ("clothing", "s"))
            else:  # up: straps cross on the back + back panel at waist
                for i, y in enumerate(range(24 + b, 31 + b)):
                    for x in (12 + i, 19 - i):
                        c.put((x, y), ("clothing", "o"))
                        c.put((x + (1 if x < 16 else -1), y), ("clothing", "b"))
                c.part(rect(11, 31 + b, 20, 34 + b), "clothing", merge=hip_band(p), clip=clip)
        else:
            bib = rect(16, 28 + b, 19, 34 + b)
            c.part(bib | rect(12, 31 + b, 19, 34 + b), "clothing", merge=hip_band(p), clip=clip)
            for i, y in enumerate(range(24 + b, 28 + b)):
                for q in ((14 + i, y), (15 + i, y)):
                    if q not in clip:
                        c.put(q, ("clothing", "o" if q[0] == 14 + i else "b"))
            if (18, 28 + b) not in clip:
                c.put((18, 28 + b), ("fix", "button-gold"))
    elif style == "apron":
        draw_shirt_base(c, p, "clothing", 4)
        if p.d == "down":
            c.fill({(14, 25 + b), (15, 26 + b), (16, 26 + b), (17, 25 + b)}, ("clothing", "o"))
        clip = p.front_arms
        if not p.side:
            if p.d == "down":
                panel = spans(27 + b, [(12, 19)] * 3 + [(11, 20)] * 9)       # y 27..38
                c.part(panel, "apron", clip=clip)
                # neck strap
                for y in range(24 + b, 27 + b):
                    c.put((12, y), ("apron", "o"))
                    c.put((19, y), ("apron", "o"))
                # waist ties poking out at the sides
                c.put((10, 30 + b), ("apron", "o")) if (10, 30 + b) not in clip else None
                c.put((21, 30 + b), ("apron", "o")) if (21, 30 + b) not in clip else None
                # front pocket
                c.fill(rect(13, 33 + b, 18, 33 + b), ("apron", "o"))
                c.fill({(13, 34 + b), (18, 34 + b), (13, 35 + b), (18, 35 + b)}, ("apron", "o"))
                c.fill(rect(14, 34 + b, 17, 35 + b), ("apron", "s"))
                c.put((15, 34 + b), ("apron", "o"))
                c.put((15, 35 + b), ("apron", "o"))
            else:  # up: neck strap + waist tie bow
                for y in range(24 + b, 27 + b):
                    c.put((15, y), ("apron", "o"))
                    c.put((16, y), ("apron", "o"))
                for x in range(10, 22):
                    if (x, 30 + b) not in clip:
                        c.put((x, 30 + b), ("apron", "s"))
                bow = {(14, 29 + b), (17, 29 + b), (14, 31 + b), (17, 31 + b), (15, 30 + b), (16, 30 + b)}
                c.part(bow | {(14, 30 + b), (17, 30 + b)}, "apron", hl=False)
                c.fill({(15, 31 + b), (16, 32 + b)}, ("apron", "o"))
        else:
            panel = spans(27 + b, [(18, 20)] * 4 + [(18, 21)] * 8)
            c.part(panel, "apron", clip=clip)
            for i, y in enumerate(range(24 + b, 27 + b)):
                q = (17 + (1 if i == 2 else 0), y)
                if q not in clip:
                    c.put(q, ("apron", "o"))
            for x in range(12, 18):
                if (x, 30 + b) not in clip:
                    c.put((x, 30 + b), ("apron", "s"))
            if (12, 31 + b) not in clip:
                c.put((11, 31 + b), ("apron", "o"))
                c.put((11, 30 + b), ("apron", "o"))
    return c


# ---- hair ------------------------------------------------------------------

def head_face(p, x0, x1, from_row):
    """Face area of the head (pixels hair must leave free) — front view."""
    return {(x, y) for (x, y) in p.head if x0 <= x <= x1 and y >= p.hy + from_row}


def scallop(mask, phase=0):
    """Remove every third edge pixel on the outer rim for a curly silhouette."""
    edge = {q for q in mask if any((q[0] + dx, q[1] + dy) not in mask for dx, dy in N4)}
    return mask - {q for q in edge if (q[0] * 2 + q[1] + phase) % 5 == 0 and q[1] < max(y for _, y in mask) - 1}


def texture(c, mask, group, step=3, tone="s", phase=0):
    for (x, y) in mask:
        if (x + 2 * y + phase) % step == 0 and c.px.get((x, y), (None, "o"))[1] != "o":
            c.put((x, y), (group, tone))


def draw_hair(p, style):
    """Returns (front_canvas, back_canvas)."""
    F, B = Canvas(), Canvas()
    hy, d = p.hy, p.d
    clipF = p.front_arms if p.side else set()

    def cap_short(extra_top=0):
        if d == "down":
            return spans(hy - 2 - extra_top, [(11, 20)] * extra_top + [(11, 20), (9, 22), (7, 24), (7, 24), (7, 24), (7, 24)]
                         + [((7, 10), (13, 18), (21, 24))] + [((7, 9), (22, 24))] * 3)
        if d == "up":
            return spans(hy - 2 - extra_top, [(11, 20)] * extra_top + [(11, 20), (9, 22)] + [(7, 24)] * 10 + [(8, 23), (9, 22)])
        # side (facing right)
        return spans(hy - 2 - extra_top, [(11, 19)] * extra_top + [(11, 19), (9, 21), (8, 22), (8, 22), (8, 22), (8, 22),
                                          (8, 21), (8, 16), (8, 15), (8, 15), (8, 15), (8, 14), (9, 13)])

    if style == "short":
        m = cap_short()
        F.part(m, "hair", merge=p.head if d != "down" else ())
        if d == "down":
            texture(F, rows_of(m, hy, hy + 2), "hair", step=4)
    elif style == "side-part":
        if d == "down":
            m = spans(hy - 3, [(12, 20), (10, 22), (8, 23), (7, 24), (7, 24), (7, 24), (7, 24),
                               (7, 19), (7, 15), ((7, 12), (22, 24)), ((7, 9), (22, 24)), ((7, 9), (22, 24))])
            F.part(m, "hair")
            for y in range(hy - 2, hy + 1):
                F.put((11, y), ("hair", "o"))                       # parting
            for x in range(13, 19):
                F.put((x, hy + 2), ("hair", "s"))                   # swoop line
        elif d == "up":
            m = cap_short(1)
            F.part(m, "hair")
            for y in range(hy - 2, hy + 3):
                F.put((11, y), ("hair", "o"))
        else:
            m = spans(hy - 3, [(11, 19), (9, 21), (8, 22), (8, 23), (8, 23), (8, 23), (8, 23),
                               (8, 22), (8, 16), (8, 15), (8, 15), (8, 15), (8, 14), (9, 13)])
            F.part(m, "hair")
            for x in range(15, 22):
                F.put((x, hy + 1), ("hair", "s"))
    elif style in ("curly", "afro"):
        if style == "curly":
            rx, ry, cy, low = 10.5, 8.5, hy + 4, hy + 11
        else:
            rx, ry, cy, low = 12.5, 11.0, hy + 4, hy + 13
        if d in ("down", "up"):
            m = ellipse(15.5 + 0.5, cy, rx, ry)
            m = {q for q in m if q[1] <= low}
            if d == "down":
                m -= head_face(p, 9, 22, 5)
                m -= {(x, y) for x in range(10, 22) for y in range(hy + 4, hy + 5)} if style == "curly" else set()
        else:
            m = ellipse(14.0, cy, rx - 0.5, ry)
            m = {q for q in m if q[1] <= low}
            m -= {(x, y) for (x, y) in p.head if x >= 16 and y >= hy + 5}
            m -= {(x, y) for x in range(18, 30) for y in range(hy + 5, hy + 20)}
        m = scallop(m, 0 if style == "curly" else 2)
        F.part(m, "hair")
        # sparse curl marks: short 2px strokes instead of a dot grid
        inner = {q for q in m if F.px.get(q, (None, "o"))[1] != "o"}
        for (x, y) in sorted(inner):
            if (x * 3 + y * 5) % (11 if style == "curly" else 13) == 0 and (x + 1, y + 1) in inner:
                F.put((x, y), ("hair", "s"))
                F.put((x + 1, y + 1), ("hair", "s"))
            elif (x * 7 + y * 3) % 17 == 0 and (x, y) in inner:
                F.put((x, y), ("hair", "h"))
    elif style == "long":
        if d == "down":
            cap = spans(hy - 2, [(11, 20), (9, 22), (7, 24), (7, 24), (7, 24), (7, 24),
                                 ((7, 13), (18, 24)), ((7, 11), (20, 24))])
            strands = spans(hy + 6, [((7, 9), (22, 24))] * 11 + [((7, 8), (23, 24))])
            F.part(cap | strands, "hair")
            F.put((15, hy - 1), ("hair", "o"))
            F.put((15, hy), ("hair", "o"))
            back = spans(hy + 4, [(6, 25)] * 17 + [(7, 24)])
            B.part(back, "hair", hl=False)
        elif d == "up":
            m = spans(hy - 2, [(11, 20), (9, 22)] + [(7, 24)] * 10 + [(8, 23), (9, 22)]
                      + [(10, 21)] * 3 + [(11, 20)] * 2 + [(12, 19)])
            F.part(m, "hair")
            for y in range(hy + 3, hy + 18):
                F.put((15 + (y % 2), y), ("hair", "s"))
        else:
            m = spans(hy - 2, [(11, 19), (9, 21), (8, 22), (8, 22), (8, 22), (8, 22), (8, 21), (8, 16)]
                      + [(7, 14)] * 9 + [(7, 13)] * 3 + [(8, 12)] * 2 + [(9, 11)])
            F.part(m, "hair", clip=clipF)
    elif style == "bun":
        if d == "down":
            cap = spans(hy - 1, [(10, 21), (8, 23), (7, 24), (7, 24), (7, 24), ((7, 9), (22, 24)), ((7, 9), (22, 24))])
            bun = ellipse(16.0, hy - 3.0, 3.6, 3.2)
            F.part(bun, "hair")
            F.part(cap, "hair")
            F.fill({(14, hy - 1), (15, hy - 1), (16, hy - 1), (17, hy - 1)}, ("fix", "hair-tie"))
        elif d == "up":
            cap = spans(hy - 1, [(10, 21), (8, 23)] + [(7, 24)] * 10 + [(8, 23), (9, 22)])
            F.part(cap, "hair")
            bun = ellipse(16.0, hy + 1.5, 3.6, 3.4)
            F.part(bun, "hair")
            F.fill({(14, hy + 5), (15, hy + 5), (16, hy + 5), (17, hy + 5)}, ("fix", "hair-tie"))
        else:
            cap = spans(hy - 1, [(10, 20), (8, 21), (8, 22), (8, 22), (8, 22), (8, 21), (8, 16), (8, 15), (8, 15), (8, 14), (9, 13)])
            bun = ellipse(10.0, hy - 0.5, 3.4, 3.4)
            F.part(bun, "hair")
            F.part(cap, "hair")
            F.fill({(12, hy - 1), (12, hy), (12, hy + 1)}, ("fix", "hair-tie"))
    elif style == "braids":
        def braid(x0, y0, n):
            m = rect(x0, y0, x0 + 2, y0 + n - 1)
            return m
        if d == "down":
            cap = spans(hy - 2, [(11, 20), (9, 22), (7, 24), (7, 24), (7, 24), (7, 24),
                                 ((7, 13), (18, 24)), ((7, 10), (21, 24))])
            F.part(cap, "hair")
            F.put((15, hy - 1), ("hair", "o"))
            F.put((15, hy), ("hair", "o"))
            for x0 in (7, 22):
                m = braid(x0, hy + 8, 13)
                F.part(m, "hair", merge=cap)
                for y in range(hy + 9, hy + 20, 2):
                    F.put((x0 + 1, y), ("hair", "o"))
                F.fill({(x0, hy + 20), (x0 + 1, hy + 20), (x0 + 2, hy + 20)}, ("fix", "hair-tie"))
                F.part({(x0 + 1, hy + 21), (x0, hy + 22), (x0 + 1, hy + 22), (x0 + 2, hy + 22)}, "hair", hl=False)
        elif d == "up":
            cap = spans(hy - 2, [(11, 20), (9, 22)] + [(7, 24)] * 10 + [(8, 23), (9, 22)])
            F.part(cap, "hair")
            for y in range(hy - 1, hy + 11):
                F.put((15, y), ("hair", "o"))
            for x0 in (11, 18):
                m = braid(x0, hy + 12, 10)
                F.part(m, "hair", merge=cap)
                for y in range(hy + 13, hy + 21, 2):
                    F.put((x0 + 1, y), ("hair", "o"))
                F.fill({(x0, hy + 21), (x0 + 1, hy + 21), (x0 + 2, hy + 21)}, ("fix", "hair-tie"))
                F.part({(x0 + 1, hy + 22), (x0, hy + 23), (x0 + 1, hy + 23), (x0 + 2, hy + 23)}, "hair", hl=False)
        else:
            cap = spans(hy - 2, [(11, 19), (9, 21), (8, 22), (8, 22), (8, 22), (8, 22), (8, 21), (8, 16),
                                 (8, 15), (8, 15), (8, 15), (8, 14), (9, 13)])
            F.part(cap, "hair")
            # near braid hangs down the back (front layer, clipped by near arm)
            m = braid(9, hy + 11, 10)
            F.part(m, "hair", merge=cap, clip=clipF)
            for y in range(hy + 12, hy + 20, 2):
                if (10, y) not in clipF:
                    F.put((10, y), ("hair", "o"))
            F.fill({(9, hy + 21), (10, hy + 21), (11, hy + 21)}, ("fix", "hair-tie"))
            F.part({(10, hy + 22), (9, hy + 23), (10, hy + 23), (11, hy + 23)}, "hair", hl=False)
            # far braid peeks out behind the body (back layer)
            mb = braid(11, hy + 11, 9)
            B.part(mb, "hair", hl=False)
            B.fill({(11, hy + 20), (12, hy + 20), (13, hy + 20)}, ("fix", "hair-tie"))
    return F, B


# ---- glasses -----------------------------------------------------------------

def draw_glasses(p):
    c = Canvas()
    y = p.hy + 7
    k = ("fix", "glasses-frame")
    if p.d == "down":
        for x0 in (10, 17):
            ring = rect(x0, y, x0 + 4, y + 3) - rect(x0 + 1, y + 1, x0 + 3, y + 2)
            c.fill(ring, k)
            c.put((x0 + 3, y + 1), ("fix", "glasses-glint"))
        c.fill({(15, y + 1), (16, y + 1)}, k)
        c.fill({(8, y + 1), (9, y + 1), (22, y + 1), (23, y + 1)}, k)
    elif p.d == "up":
        c.fill({(7, y + 1), (24, y + 1)}, k)
    else:
        ring = rect(19, y, 22, y + 3) - rect(20, y + 1, 21, y + 2)
        c.fill(ring, k)
        c.put((21, y + 1), ("fix", "glasses-glint"))
        c.fill({(x, y + 1) for x in range(14, 19)}, k)
        c.put((13, y + 2), k)
    return c


# ---------------------------------------------------------------- sheets

def frame_canvases(draw_fn):
    """Run draw_fn(pose) for all 36 frames. 'left' frames are mirrored 'right'."""
    out = []
    for d in DIRS:
        for f in range(COLS):
            src = "right" if d == "left" else d
            res = draw_fn(frame_pose(src, f))
            if d == "left":
                res = _mirror_res(res)
            out.append(res)
    return out


def _mirror_res(res):
    if isinstance(res, tuple):
        return tuple(_mirror_res(r) for r in res)
    c = Canvas()
    c.px = {(FW - 1 - x, y): t for (x, y), t in res.px.items()}
    return c


def token_color(tok):
    g, t = tok
    if g == "fix":
        return FIXED[t]
    if g in ("apron", "tee"):
        return FIXED[f"{g}-{TONE_KEYS[t]}"]
    return reference_ramp(g)[TONE_KEYS[t]]
