"""Reference card photos: crop cards out of overview photos, read and check references/cards.csv."""
import csv
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np

from .common import DATA, cards, order_corners, tree_symbols, warp_quad

REF = DATA / "references"
CSV = REF / "cards.csv"
FIELDS = ["file", "a", "a_symbol", "b", "b_symbol", "note"]
CARD_W, CARD_H = 640, 1000  # crop size, card aspect 0.64


def find_cards(img: np.ndarray) -> list[np.ndarray]:
    """Card quads in a photo of separated cards on a plain background."""
    s = 1600 / max(img.shape[:2])
    small = cv2.resize(img, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    gray = cv2.GaussianBlur(cv2.cvtColor(small, cv2.COLOR_BGR2GRAY), (5, 5), 0)
    edges = cv2.dilate(cv2.Canny(gray, 30, 90), np.ones((5, 5), np.uint8))
    contours, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    quads = []
    for c in contours:
        hull = cv2.convexHull(c)
        rect = cv2.minAreaRect(hull)
        (w, h) = rect[1]
        if w * h < 0.01 * gray.size or cv2.contourArea(hull) < 0.85 * w * h:
            continue
        if not 0.55 <= min(w, h) / max(w, h) <= 0.75:
            continue
        quads.append(order_corners(cv2.boxPoints(rect)) / s)
    h, w = img.shape[:2]
    portrait = [q for q in quads if np.linalg.norm(q[1] - q[0]) < np.linalg.norm(q[3] - q[0])]
    if not portrait and 0.55 <= min(w, h) / max(w, h) <= 0.75:  # photo already cropped to one card (or a scan)
        quads = [np.float32([[0, 0], [w, 0], [w, h], [0, h]])]
    return sorted(quads, key=lambda q: (round(q[:, 1].min() / (img.shape[0] / 6)), q[:, 0].min()))  # reading order


def read_image(path: Path) -> np.ndarray:
    if path.suffix.lower() == ".heic":  # iPhone default; macOS can convert it
        jpg = path.with_suffix(".jpg")
        if not jpg.exists():
            subprocess.run(["sips", "-s", "format", "jpeg", str(path), "--out", str(jpg)], check=True, capture_output=True)
        path = jpg
    img = cv2.imread(str(path))  # applies EXIF rotation
    if img is None:
        raise ValueError(f"cannot read {path}")
    return img


def crop() -> None:
    """references/raw/* -> references/cards/<photo>_<n>.jpg + empty rows in cards.csv."""
    raw, out = REF / "raw", REF / "cards"
    out.mkdir(parents=True, exist_ok=True)
    rows = read_rows()
    known = {r["file"] for r in rows}
    photos = sorted(p for p in raw.glob("*") if p.suffix.lower() in (".jpg", ".jpeg", ".png", ".heic"))
    if not photos:
        sys.exit(f"no photos in {raw}")
    for photo in photos:
        if photo.suffix.lower() == ".jpg" and any(photo.with_suffix(s).exists() for s in (".heic", ".HEIC")):
            continue  # converted copy of a HEIC photo
        img = read_image(photo)
        quads = find_cards(img)
        landscape = 0
        for i, q in enumerate(quads, 1):
            if np.linalg.norm(q[1] - q[0]) > np.linalg.norm(q[3] - q[0]):
                landscape += 1  # lying sideways: we cannot know which way is up
                continue
            name = f"cards/{photo.stem}_{i:02d}.jpg"
            cv2.imwrite(str(REF / name), warp_quad(img, q, CARD_W, CARD_H), [cv2.IMWRITE_JPEG_QUALITY, 95])
            if name not in known:
                rows.append({"file": name})
        print(f"{photo.name}: {len(quads) - landscape} cards" + (f", {landscape} skipped (lying sideways)" if landscape else ""))
    write_rows(rows)
    print(f"now fill in {CSV} (see ml/README.md), then run: uv run mwml check")


def read_rows() -> list[dict]:
    if not CSV.exists():
        return []
    with CSV.open(newline="") as f:
        return [{k: (v or "").strip() for k, v in r.items()} for r in csv.DictReader(f)]


def write_rows(rows: list[dict]) -> None:
    with CSV.open("w", newline="") as f:
        w = csv.DictWriter(f, FIELDS)
        w.writeheader()
        w.writerows({k: r.get(k, "") for k in FIELDS} for r in rows)


def references() -> list[dict]:
    """Checked reference rows: {file, kind: tree|sapling|tb|lr, a, a_symbol, b, b_symbol}. Raises with all problems found."""
    errors, out = [], []
    syms = set(tree_symbols())
    for n, r in enumerate(read_rows(), 2):
        where = f"cards.csv line {n} ({r['file']})"
        if not r["a"]:
            continue  # not labelled yet
        if not (REF / r["file"]).exists():
            errors.append(f"{where}: file missing")
            continue
        if r["a"] == "sapling":
            out.append({**r, "kind": "sapling"})
            continue
        a, b = cards().get(r["a"]), cards().get(r["b"]) if r["b"] else None
        if not a or (r["b"] and not b):
            errors.append(f"{where}: unknown species {r['a'] if not a else r['b']!r}")
            continue
        if a["kind"] == "tree":
            sym = r["a_symbol"] or r["a"]
            if r["b"] or sym != r["a"]:
                errors.append(f"{where}: a tree card has one species and its own symbol, leave b empty")
            out.append({**r, "kind": "tree", "a_symbol": sym})
            continue
        kind = "tb" if "top" in a["slot"] else "lr"
        if not b or (kind == "tb" and "bottom" not in b["slot"]) or (kind == "lr" and "right" not in b["slot"]):
            errors.append(f"{where}: {r['a']} is a {'top' if kind == 'tb' else 'left'} half, b must be the matching {'bottom' if kind == 'tb' else 'right'} half")
            continue
        for k in ("a_symbol", "b_symbol"):
            if r[k] not in syms:
                errors.append(f"{where}: {k} {r[k]!r} must be one of {sorted(syms)}")
        out.append({**r, "kind": kind})
    if errors:
        raise ValueError("\n".join(errors))
    return out


def coverage(refs: list[dict]) -> dict[str, int]:
    n = {s: 0 for s in cards()}
    for r in refs:
        for k in ("a", "b"):
            if r.get(k) in n:
                n[r[k]] += 1
    return n
