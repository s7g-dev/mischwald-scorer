"""Paths, card catalog, label format and geometry shared by all steps."""
import json
import os
import re
from functools import cache
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
ML = ROOT / "ml"
DATA = Path(os.environ.get("MISCHWALD_ML_DATA", ROOT / "resources" / "ml"))
MODELS = Path(os.environ.get("MISCHWALD_ML_MODELS", ROOT / "public" / "models"))
SETS = ("base",)  # add "alpin", "waldrand", "entdeckungen" here to train an expansion

# Detector classes, index = class id. A part is a tree card or the visible half of a split card.
PARTS = ["tree", "sapling", "top", "bottom", "left", "right"]
CLS_SIZE = 224  # every part is warped to this square for the classifiers (app must do the same)


@cache
def cards() -> dict[str, dict]:
    """slug -> card data from cards/species/*.json for the sets in SETS."""
    out = {}
    for f in sorted((ROOT / "cards" / "species").glob("*.json")):
        card = json.loads(f.read_text(encoding="utf-8"))
        if card["set"] in SETS:
            out[card["slug"]] = card
    return out


def tree_symbols() -> list[str]:
    return sorted(s for s, c in cards().items() if c["kind"] == "tree")


def parse_label(label: str) -> tuple[str, str | None, str | None]:
    """labelme label 'part[/species[/symbol]]' -> (part, species, symbol). Raises on unknown values."""
    bits = [b.strip() for b in label.strip().lower().split("/")]
    part, species, symbol = (bits + [None, None])[:3]
    if part not in PARTS or len(bits) > 3:
        raise ValueError(f"label {label!r}: part must be one of {PARTS}, format part/species/symbol")
    if species:
        card = cards().get(species)
        if not card:
            raise ValueError(f"label {label!r}: unknown species {species!r} (see cards/species)")
        if part in ("tree", "sapling") and card["kind"] != "tree" or part in ("top", "bottom", "left", "right") and part not in card["slot"]:
            raise ValueError(f"label {label!r}: {species} cannot be a {part}")
        symbol = symbol or (species if card["kind"] == "tree" else None)
    if symbol and symbol not in tree_symbols():
        raise ValueError(f"label {label!r}: unknown tree symbol {symbol!r}, one of {tree_symbols()}")
    return part, species or None, symbol


def order_corners(pts) -> np.ndarray:
    """4 points -> clockwise from top-left in image coords. Valid while the card is within ~±40° of upright."""
    p = np.asarray(pts, dtype=np.float32).reshape(4, 2)
    c = p.mean(0)
    p = p[np.argsort(np.arctan2(p[:, 1] - c[1], p[:, 0] - c[0]))]  # ascending angle = clockwise (y down)
    d = np.abs((np.degrees(np.arctan2(p[:, 1] - c[1], p[:, 0] - c[0])) + 135 + 180) % 360 - 180)
    return np.roll(p, -int(np.argmin(d)), axis=0)  # start at the corner pointing to the top-left


def warp_quad(img: np.ndarray, quad, w: int, h: int) -> np.ndarray:
    dst = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
    src = np.ascontiguousarray(quad, dtype=np.float32)  # OpenCV rejects strided arrays, e.g. torch keypoints
    return cv2.warpPerspective(img, cv2.getPerspectiveTransform(src, dst), (w, h))


def safe_name(s: str) -> str:
    return re.sub(r"[^a-z0-9_.-]+", "_", s.lower())
