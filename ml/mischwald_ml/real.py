"""Real photos/videos: extract frames, read labelme labels, build the training datasets, pre-label new frames."""
import json
import shutil
import subprocess
import sys
from pathlib import Path

import cv2
import yaml

from .common import CLS_SIZE, DATA, MODELS, PARTS, order_corners, parse_label, warp_quad
from .synth import OUT as SYNTH, yolo_line

REAL = DATA / "real"
DATASETS = DATA / "datasets"
SPLITS = {"train": "train", "test": "val"}  # real/<folder> -> dataset split; real/test is never trained on
VIDEO = (".mp4", ".mov", ".m4v", ".webm")
IMAGE = (".jpg", ".jpeg", ".png")


def frames(fps: float) -> None:
    """real/<split>/videos/* -> real/<split>/frames/<video>_0001.jpg (longest side 1920, like the phone stream)."""
    for split in SPLITS:
        out = REAL / split / "frames"
        out.mkdir(parents=True, exist_ok=True)
        for v in sorted((REAL / split / "videos").glob("*")):
            if v.suffix.lower() not in VIDEO or any(out.glob(f"{v.stem}_*.jpg")):
                continue
            scale = "scale='if(gt(iw,ih),1920,-2)':'if(gt(iw,ih),-2,1920)'"
            subprocess.run(["ffmpeg", "-v", "error", "-i", str(v), "-vf", f"fps={fps},{scale}", "-q:v", "3", str(out / f"{v.stem}_%04d.jpg")], check=True)
            print(f"{split}/{v.name}: {len(list(out.glob(f'{v.stem}_*.jpg')))} frames")


def labelled(split: str):
    """(image path, [(part, species, symbol, corners 4x2)]) for every frame of real/<split> that has a labelme file."""
    for js in sorted((REAL / split / "frames").glob("*.json")):
        d = json.loads(js.read_text())
        img = js.parent / Path(d["imagePath"]).name
        shapes = []
        for s in d["shapes"]:
            if s.get("shape_type") != "polygon" or len(s["points"]) != 4:
                raise ValueError(f"{js.name}: shape {s['label']!r} must be a polygon with exactly 4 points")
            shapes.append((*parse_label(s["label"]), order_corners(s["points"])))
        yield img, shapes


def check_real() -> dict[str, int]:
    """Number of labelled frames per real folder; raises on the first bad label."""
    return {split: sum(1 for _ in labelled(split)) for split in SPLITS}


def dataset() -> None:
    """Merge synth + real into datasets/det.yaml (detector) and datasets/cls/{species,symbol} (classifiers)."""
    if not (SYNTH / "det").exists():
        sys.exit("run `uv run mwml synth` first")
    shutil.rmtree(DATASETS, ignore_errors=True)
    n_real = {"train": 0, "val": 0}
    for folder, split in SPLITS.items():
        img_dir, lbl_dir = DATASETS / "real/images" / split, DATASETS / "real/labels" / split
        img_dir.mkdir(parents=True)
        lbl_dir.mkdir(parents=True)
        for path, shapes in labelled(folder):
            img = cv2.imread(str(path))
            ih, iw = img.shape[:2]
            shutil.copy(path, img_dir / path.name)  # copy, not link: ultralytics finds labels via the image path
            (lbl_dir / f"{path.stem}.txt").write_text("\n".join(yolo_line(p, q, [2] * 4, iw, ih) for p, _, _, q in shapes))
            for j, (part, species, symbol, q) in enumerate(shapes):
                for task, label in (("species", species), ("symbol", symbol)):
                    if label:
                        d = DATASETS / "cls" / task / split / label
                        d.mkdir(parents=True, exist_ok=True)
                        cv2.imwrite(str(d / f"real_{path.stem}_{j}.jpg"), warp_quad(img, q, CLS_SIZE, CLS_SIZE))
            n_real[split] += 1
    for task in ("species", "symbol"):
        for split in ("train", "val"):
            for f in (SYNTH / "cls" / task / split).glob("*/*.jpg"):
                d = DATASETS / "cls" / task / split / f.parent.name
                d.mkdir(parents=True, exist_ok=True)
                (d / f.name).symlink_to(f)
    det = {
        "path": str(DATA),
        "train": [str(SYNTH / "det/images/train")] + ([str(DATASETS / "real/images/train")] if n_real["train"] else []),
        "val": [str(SYNTH / "det/images/val")] + ([str(DATASETS / "real/images/val")] if n_real["val"] else []),
        "kpt_shape": [4, 3],
        "names": dict(enumerate(PARTS)),
    }
    (DATASETS / "det.yaml").write_text(yaml.safe_dump(det, sort_keys=False))
    print(f"datasets ready in {DATASETS}: real frames train {n_real['train']}, test (val) {n_real['val']}")


def prelabel(conf: float, overwrite: bool) -> None:
    """Run the current models on unlabelled frames and write labelme files to correct, instead of labelling from scratch."""
    from ultralytics import YOLO

    if not (MODELS / "detector.onnx").exists():
        sys.exit(f"no model in {MODELS}; train one first (uv run mwml train detector)")
    det = YOLO(str(MODELS / "detector.onnx"), task="pose")
    cls = {t: YOLO(str(MODELS / f"{t}.onnx"), task="classify") for t in ("species", "symbol") if (MODELS / f"{t}.onnx").exists()}
    for split in SPLITS:
        for img_path in sorted((REAL / split / "frames").glob("*")):
            js = img_path.with_suffix(".json")
            if img_path.suffix.lower() not in IMAGE or (js.exists() and not overwrite):
                continue
            img = cv2.imread(str(img_path))
            r = det.predict(img, conf=conf, verbose=False)[0]
            shapes = []
            for c, kp in zip(r.boxes.cls.tolist(), r.keypoints.xy.cpu().numpy()):
                label = [PARTS[int(c)]]
                crop = warp_quad(img, kp, CLS_SIZE, CLS_SIZE)
                for t in ("species", "symbol"):
                    if t in cls and label[0] != "sapling" and len(label) == (1 if t == "species" else 2):
                        p = cls[t].predict(crop, verbose=False)[0]
                        label.append(p.names[int(p.probs.top1)])
                shapes.append({"label": "/".join(label), "points": kp.tolist(), "group_id": None, "description": "", "shape_type": "polygon", "flags": {}, "mask": None})
            js.write_text(json.dumps({"version": "5.5.0", "flags": {}, "shapes": shapes, "imagePath": img_path.name, "imageData": None, "imageHeight": img.shape[0], "imageWidth": img.shape[1]}, indent=1))
            print(f"{split}/{img_path.name}: {len(shapes)} parts")

