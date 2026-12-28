"""Synthetic training images: rows of trees with attached halves on random backgrounds, with exact labels.

Detector labels: YOLO pose, class = PARTS index, 4 keypoints = corners of the visible part (TL, TR, BR, BL of the
upright card). Classifier crops: each part warped to CLS_SIZE², sorted into one folder per species / tree symbol.
"""
import shutil
import sys
from multiprocessing import Pool, cpu_count

import cv2
import numpy as np

from .common import CLS_SIZE, DATA, PARTS, warp_quad
from .references import REF, references

OUT = DATA / "synth"
W = 0.64  # card width, in card heights (world unit)
REF_W, REF_H = 448, 700  # reference crops are kept at this size in memory
VIS = {"tree": (0, 0, 1, 1), "sapling": (0, 0, 1, 1), "top": (0, 0, 1, .5), "bottom": (0, .5, 1, 1), "left": (0, 0, .5, 1), "right": (.5, 0, 1, 1)}
# tree symbol ribbon incl. circle, as x0, y0, x1, y1 fractions of the visible part (measured on the reference cards)
SYMBOL = {"tree": (.80, 0, .93, .13), "top": (.78, 0, .92, .25), "bottom": (.78, 0, .92, .25), "left": (.70, 0, .94, .13), "right": (.62, 0, .87, .13)}
SYMBOL_MIN = .4  # least visible share of the box; it has ~1/4 margin around the ribbon, so this is ~20% of the ribbon
OFFSET = {"top": (0, -.5), "bottom": (0, .5), "left": (-.5 * W, 0), "right": (.5 * W, 0)}  # half card vs its tree: the hidden half lies under the tree
STACKS = {"left": ("feldhase", 4), "right": ("feldhase", 4), "bottom": ("erdkroete", 2)}  # slot -> (species that can pile up there, max cards)
STACK_P = .18  # share of scenes with a stack
FRAMED_P = .7  # share of single-tree stack scenes framed to fill the image
SKIN = [(160, 190, 230), (120, 160, 210), (90, 130, 190), (60, 90, 140), (185, 205, 235)]  # BGR

_pools: dict = {}  # per worker: part -> [(img, species, symbol)], plus backgrounds / occluders


def mat(a, b, c, d, e, f):
    return np.array([[a, b, c], [d, e, f], [0, 0, 1]], float)


def rot(t):
    return mat(np.cos(t), -np.sin(t), 0, np.sin(t), np.cos(t), 0)


def tr(x, y):
    return mat(1, 0, x, 0, 1, y)


def sc(sx, sy=None):
    return mat(sx, 0, 0, 0, sx if sy is None else sy, 0)


def apply(h, pts) -> np.ndarray:
    return cv2.perspectiveTransform(np.float32(pts).reshape(-1, 1, 2), h).reshape(-1, 2)


def visible(part) -> list:
    """Corners of the visible part of a card, in card coordinates (world units)."""
    x0, y0, x1, y1 = VIS[part]
    return [[x0 * W, y0], [x1 * W, y0], [x1 * W, y1], [x0 * W, y1]]


BG_SUFFIXES = (".jpg", ".jpeg", ".png")


def check_backgrounds() -> None:
    files = [p for p in (DATA / "backgrounds").glob("*") if not p.name.startswith(".")]
    usable = {p.stem for p in files if p.suffix.lower() in BG_SUFFIXES}
    skipped = [p for p in files if p.suffix.lower() not in BG_SUFFIXES and p.stem not in usable]
    if skipped:
        print(f"warning: skipping {len(skipped)} files in {DATA / 'backgrounds'}; convert them to JPG")
    if not usable:
        print(f"warning: no usable backgrounds in {DATA / 'backgrounds'}; scenes get noise backgrounds only")


def build_pools(refs: list[dict]) -> dict:
    pools = {p: [] for p in PARTS}
    for r in refs:
        img = cv2.resize(cv2.imread(str(REF / r["file"])), (REF_W, REF_H), interpolation=cv2.INTER_AREA)
        if r["kind"] in ("tree", "sapling"):
            pools[r["kind"]].append((img, r["a"] if r["kind"] == "tree" else None, r.get("a_symbol") or None))
        else:
            first, second = ("top", "bottom") if r["kind"] == "tb" else ("left", "right")
            pools[first].append((img, r["a"], r["a_symbol"]))
            pools[second].append((img, r["b"], r["b_symbol"]))
    pools["bg"] = sorted(p for p in (DATA / "backgrounds").glob("*") if p.suffix.lower() in BG_SUFFIXES)
    pools["occ"] = [cv2.imread(str(p), cv2.IMREAD_UNCHANGED) for p in sorted((DATA / "occluders").glob("*.png"))]
    pools["occ"] = [o for o in pools["occ"] if o is not None and o.shape[2] == 4]
    m = np.zeros((REF_H, REF_W), np.uint8)
    r = int(REF_W * .045)  # rounded card corners
    cv2.rectangle(m, (r, 0), (REF_W - r, REF_H), 255, -1)
    cv2.rectangle(m, (0, r), (REF_W, REF_H - r), 255, -1)
    for x, y in ((r, r), (REF_W - r, r), (r, REF_H - r), (REF_W - r, REF_H - r)):
        cv2.circle(m, (x, y), r, 255, -1)
    pools["mask"] = m
    return pools


def scene(rng, pools) -> list[tuple]:
    """A row of 1–3 trees around the origin. Returns placements (img, part, species, symbol, local→world) in draw order."""
    if not (pools["tree"] or pools["sapling"]):
        return []
    stackable = {slot: cards for slot, (species, _) in STACKS.items() if (cards := [c for c in pools[slot] if c[1] == species])}
    stack = bool(stackable) and rng.random() < STACK_P
    ks = range(-int(rng.integers(0, 2)), int(rng.integers(0, 2)) + 1)
    if stack:
        if rng.random() < .5:  # more single trees, the usual way to scan a stack
            ks = range(1)
        stack = (ks[rng.integers(len(ks))], list(stackable)[rng.integers(len(stackable))])
    gap = rng.uniform(.02, .15) * W
    columns = []  # per tree: (part, card, slot -> cards from the tree outwards)
    for k in ks:
        part = "sapling" if pools["sapling"] and (not pools["tree"] or rng.random() < .1) else "tree"
        slots = {}
        for slot in OFFSET:
            if stack == (k, slot):
                cards, n = stackable[slot], rng.integers(2, STACKS[slot][1] + 1)
            elif pools[slot] and rng.random() < .65:
                cards, n = pools[slot], 1
            else:
                continue
            slots[slot] = [cards[rng.integers(len(cards))] for _ in range(n)]
        columns.append((part, pools[part][rng.integers(len(pools[part]))], slots))

    def reach(slots, side):  # room next to a tree; one half is reserved even if the slot is empty
        return .5 * W * max(1, len(slots.get(side, ())))

    xs = [0]
    for (_, _, a), (_, _, b) in zip(columns, columns[1:]):
        xs.append(xs[-1] + W + reach(a, "right") + gap + reach(b, "left"))
    halves, trees = [], []
    for x, (part, card, slots) in zip(xs, columns):
        x -= xs[-ks[0]]  # the tree with k = 0 stays at the origin
        for slot, cards in slots.items():
            ox, oy = OFFSET[slot]
            for i in reversed(range(len(cards))):  # outermost first: each card covers the hidden half of the next one out
                halves.append((cards[i], slot, x + (i + 1) * ox, (i + 1) * oy))
        trees.append((card, part, x, 0))
    out = []
    for (img, species, symbol), part, x, y in halves + trees:
        j = rng.normal(0, .012, 2)
        local = tr(x + W / 2 + j[0], y + .5 + j[1]) @ rot(np.radians(rng.normal(0, 1.5))) @ tr(-W / 2, -.5)
        out.append((img, part, species, symbol, local))
    return out


def background(rng, pools, iw, ih) -> np.ndarray:
    if pools["bg"] and rng.random() < .85:
        b = cv2.imread(str(pools["bg"][rng.integers(len(pools["bg"]))]))
        s = max(iw / b.shape[1], ih / b.shape[0]) * rng.uniform(1, 1.6)
        b = cv2.resize(b, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
        x, y = rng.integers(0, b.shape[1] - iw + 1), rng.integers(0, b.shape[0] - ih + 1)
        return b[y:y + ih, x:x + iw].copy()
    noise = cv2.resize(rng.normal(0, 25, (6, 8, 3)).astype(np.float32), (iw, ih), interpolation=cv2.INTER_CUBIC)
    return np.clip(rng.integers(0, 256, 3) + noise, 0, 255).astype(np.uint8)


def occlude(rng, img, kpts: list[np.ndarray], pools) -> np.ndarray:
    """Fingers / hands over card corners. Returns the occluder mask."""
    ih, iw = img.shape[:2]
    mask = np.zeros((ih, iw), np.uint8)
    for _ in range(int(rng.integers(1, 4))):
        cx, cy = kpts[rng.integers(len(kpts))][rng.integers(4)] + rng.normal(0, .03 * max(iw, ih), 2)
        layer = np.zeros_like(img)
        alpha = np.zeros((ih, iw), np.uint8)
        if pools["occ"] and rng.random() < .7:
            o = pools["occ"][rng.integers(len(pools["occ"]))]
            s = rng.uniform(.15, .45) * max(iw, ih) / max(o.shape[:2])
            m = cv2.getRotationMatrix2D((o.shape[1] / 2, o.shape[0] / 2), rng.uniform(0, 360), s)
            m[:, 2] += (cx - o.shape[1] / 2, cy - o.shape[0] / 2)
            layer = cv2.warpAffine(o[:, :, :3], m, (iw, ih))
            alpha = cv2.warpAffine(o[:, :, 3], m, (iw, ih))
        else:
            axes = (int(rng.uniform(.03, .06) * max(iw, ih)), int(rng.uniform(.12, .25) * max(iw, ih)))
            col = np.array(SKIN[rng.integers(len(SKIN))]) * rng.uniform(.8, 1.1)
            cv2.ellipse(layer, (int(cx), int(cy)), axes, rng.uniform(0, 360), 0, 360, col.tolist(), -1)
            alpha = (layer.max(2) > 0).astype(np.uint8) * 255
        a = cv2.GaussianBlur(alpha, (5, 5), 0)[..., None] / 255.0
        img[:] = (img * (1 - a) + layer * a).astype(np.uint8)
        mask |= alpha
    return mask


def symbol_visible(occ, part, kp) -> float:
    """Share of the part's symbol box not covered by the occluder mask."""
    x0, y0, x1, y1 = (round(v * CLS_SIZE) for v in SYMBOL[part])
    return float((warp_quad(occ, kp, CLS_SIZE, CLS_SIZE)[y0:y1, x0:x1] == 0).mean())


def augment(rng, img) -> np.ndarray:
    ih, iw = img.shape[:2]
    f = img.astype(np.float32) * rng.uniform(.65, 1.25) * rng.uniform(.9, 1.1, 3) + rng.uniform(-25, 25)
    if rng.random() < .5:  # uneven light
        g = np.linspace(rng.uniform(.6, 1), rng.uniform(.9, 1.2), iw if rng.random() < .5 else ih, dtype=np.float32)
        f *= g[None, :, None] if len(g) == iw else g[:, None, None]
    if rng.random() < .5:
        f += rng.normal(0, rng.uniform(1, 6), f.shape)
    img = np.clip(f, 0, 255).astype(np.uint8)
    if rng.random() < .3:
        img = cv2.GaussianBlur(img, (0, 0), rng.uniform(.8, 2.5))
    if rng.random() < .3:  # motion blur from a moving phone
        k = int(rng.integers(5, 21))
        kern = np.zeros((k, k), np.float32)
        kern[k // 2] = 1
        kern = cv2.warpAffine(kern, cv2.getRotationMatrix2D((k / 2 - .5, k / 2 - .5), rng.uniform(0, 180), 1), (k, k))
        img = cv2.filter2D(img, -1, kern / kern.sum())
    return img


def render(rng, pools):
    """One image -> (img, labels [(part, species, symbol, kpts 4x2, vis 4)]); symbol is None when hidden."""
    iw, ih = (960, 1280) if rng.random() < .6 else (1280, 960)
    img = background(rng, pools, iw, ih)
    placements = scene(rng, pools) if rng.random() > .05 else []  # 5% negatives
    card_px = rng.uniform(.18, .55) * max(iw, ih)  # card height in pixels
    shift = rng.uniform(-.15, .15, 2)
    turn = rot(np.radians(rng.uniform(-20, 20)))
    mid = apply(turn, [W / 2, .5])[0]  # world point that lands near the image centre
    parts = [p[1] for p in placements]
    if parts.count("tree") + parts.count("sapling") == 1 and len(set(parts)) < len(parts) and rng.random() < FRAMED_P:
        pts = np.vstack([apply(turn @ local, visible(part)) for _, part, _, _, local in placements])
        lo, hi = pts.min(0), pts.max(0)
        mid, shift = (lo + hi) / 2, shift * .2
        card_px = rng.uniform(.75, .92) * min((iw, ih) / (hi - lo))
    a = tr(iw / 2 + shift[0] * iw, ih / 2 + shift[1] * ih) @ sc(card_px) @ tr(*-mid) @ turn
    corners = np.float32([[0, 0], [iw, 0], [iw, ih], [0, ih]])
    p = cv2.getPerspectiveTransform(corners, corners + np.float32(rng.uniform(-.07, .07, (4, 2)) * (iw, ih)))
    m = p @ a
    pix = sc(W / REF_W, 1 / REF_H)
    labels = []
    for card, part, species, symbol, local in placements:
        h = m @ local @ pix
        warped = cv2.warpPerspective((card * rng.uniform(.9, 1.1)).clip(0, 255).astype(np.uint8), h, (iw, ih), flags=cv2.INTER_LINEAR)
        alpha = cv2.warpPerspective(pools["mask"], h, (iw, ih))[..., None] / 255.0
        img = (img * (1 - alpha) + warped * alpha).astype(np.uint8)
        kp = apply(m @ local, visible(part))
        labels.append([part, species, symbol, kp])
    if labels and rng.random() < .6:
        occ = occlude(rng, img, [l[3] for l in labels], pools)
    else:
        occ = np.zeros((ih, iw), np.uint8)
    img = augment(rng, img)
    out = []
    for part, species, symbol, kp in labels:
        inside = (kp[:, 0] >= 0) & (kp[:, 0] < iw) & (kp[:, 1] >= 0) & (kp[:, 1] < ih)
        vis = np.where(inside, 2, 0)
        for i in np.flatnonzero(inside):
            if occ[int(kp[i, 1]), int(kp[i, 0])]:
                vis[i] = 1  # labelled but hidden: the model must still predict it
        bx0, by0 = kp.min(0)
        bx1, by1 = kp.max(0)
        full = (bx1 - bx0) * (by1 - by0)
        clipped = (min(bx1, iw) - max(bx0, 0)) * (min(by1, ih) - max(by0, 0))
        if min(bx1, iw) > max(bx0, 0) and min(by1, ih) > max(by0, 0) and clipped >= .4 * full:
            if symbol and symbol_visible(occ, part, kp) < SYMBOL_MIN:
                symbol = None
            out.append((part, species, symbol, kp, vis))
    return img, out


def yolo_line(part, kp, vis, iw, ih) -> str:
    x0, y0 = np.clip(kp.min(0), 0, (iw, ih))
    x1, y1 = np.clip(kp.max(0), 0, (iw, ih))
    v = [f"{PARTS.index(part)} {(x0 + x1) / 2 / iw:.6f} {(y0 + y1) / 2 / ih:.6f} {(x1 - x0) / iw:.6f} {(y1 - y0) / ih:.6f}"]
    for (x, y), s in zip(kp, vis):
        v.append(f"{x / iw:.6f} {y / ih:.6f} {s}" if s else "0 0 0")
    return " ".join(v)


def cls_crops(rng, img, part, species, symbol, kp, vis):
    """Warped crop for the classifiers, with corner jitter like an imperfect detector."""
    if part == "sapling" or not vis.all():
        return None
    side = np.linalg.norm(kp[0] - kp[2])
    q = kp + rng.normal(0, .02 * side, (4, 2))
    return warp_quad(img, q, CLS_SIZE, CLS_SIZE)


def _init(refs):
    global _pools
    _pools = build_pools(refs)


def _work(args):
    i, seed, val_every = args
    rng = np.random.default_rng([seed, i])
    img, labels = render(rng, _pools)
    split = "val" if i % val_every == 0 else "train"
    ih, iw = img.shape[:2]
    name = f"{i:06d}"
    cv2.imwrite(str(OUT / "det/images" / split / f"{name}.jpg"), img, [cv2.IMWRITE_JPEG_QUALITY, int(rng.integers(45, 95))])
    (OUT / "det/labels" / split / f"{name}.txt").write_text("\n".join(yolo_line(p, k, v, iw, ih) for p, _, _, k, v in labels))
    for j, (part, species, symbol, kp, vis) in enumerate(labels):
        crop = cls_crops(rng, img, part, species, symbol, kp, vis)
        if crop is None:
            continue
        for task, label in (("species", species), ("symbol", symbol)):
            if label:
                d = OUT / "cls" / task / split / label
                d.mkdir(parents=True, exist_ok=True)
                cv2.imwrite(str(d / f"{name}_{j}.jpg"), crop, [cv2.IMWRITE_JPEG_QUALITY, 90])
    return len(labels)


def synth(n: int, seed: int = 0, workers: int = 0) -> None:
    refs = references()
    if not refs:
        sys.exit(f"no labelled reference cards in {REF / 'cards.csv'}; run `uv run mwml crop` and fill it in first")
    check_backgrounds()
    shutil.rmtree(OUT, ignore_errors=True)
    for split in ("train", "val"):
        (OUT / "det/images" / split).mkdir(parents=True)
        (OUT / "det/labels" / split).mkdir(parents=True)
    workers = workers or max(1, min(8, cpu_count() - 2))
    parts = 0
    with Pool(workers, _init, (refs,)) as pool:
        for k, c in enumerate(pool.imap_unordered(_work, [(i, seed, 10) for i in range(n)], chunksize=16), 1):
            parts += c
            if k % 500 == 0 or k == n:
                print(f"{k}/{n} images, {parts} parts", flush=True)
    print(f"wrote {OUT}")
