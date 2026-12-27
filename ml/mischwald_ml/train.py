"""Train a model with ultralytics, export it to ONNX and copy it to public/models for the app."""
import json
import shutil
import sys

import yaml

from .common import CLS_SIZE, DATA, ML, MODELS, PARTS
from .real import DATASETS

RUNS, WEIGHTS = DATA / "runs", DATA / "weights"
KINDS = ("detector", "species", "symbol")


def train(kind: str, epochs: int | None = None) -> None:
    from ultralytics import YOLO

    cfg = yaml.safe_load((ML / "configs" / f"{kind}.yaml").read_text())
    data = DATASETS / "det.yaml" if kind == "detector" else DATASETS / "cls" / kind
    if not data.exists():
        sys.exit(f"{data} missing; run `uv run mwml dataset` first")
    WEIGHTS.mkdir(parents=True, exist_ok=True)
    model = YOLO(str(WEIGHTS / cfg.pop("model")))
    if epochs:
        cfg["epochs"] = epochs
    model.train(data=str(data), project=str(RUNS), name=kind, exist_ok=True, **cfg)
    export(kind)


def export(kind: str) -> None:
    from ultralytics import YOLO

    best = RUNS / kind / "weights" / "best.pt"
    model = YOLO(str(best))
    imgsz = 640 if kind == "detector" else CLS_SIZE
    onnx = model.export(format="onnx", imgsz=imgsz, simplify=True)
    MODELS.mkdir(parents=True, exist_ok=True)
    shutil.copy(onnx, MODELS / f"{kind}.onnx")
    names = PARTS if kind == "detector" else [model.names[i] for i in sorted(model.names)]
    (MODELS / f"{kind}.json").write_text(json.dumps({"task": model.task, "imgsz": imgsz, "names": names}, indent=1))
    print(f"exported {MODELS / f'{kind}.onnx'} ({len(names)} classes)")
