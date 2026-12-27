"""Train a model with ultralytics, export it to ONNX and copy it to public/models for the app."""
import json
import shutil
import sys
from datetime import datetime
from pathlib import Path

import yaml

from .common import CLS_SIZE, DATA, ML, MODELS, PARTS, ROOT
from .real import DATASETS

RUNS, WEIGHTS = DATA / "runs", DATA / "weights"
KINDS = ("detector", "species", "symbol")


def best(kind: str) -> Path:
    return RUNS / kind / "weights" / "best.pt"


def kept_name(kind: str) -> Path:
    """Where the current best model is kept before a new run reuses runs/<kind>/, named by when it was trained."""
    return WEIGHTS / f"{kind}-{datetime.fromtimestamp(best(kind).stat().st_mtime):%Y%m%d-%H%M}.pt"


def start_weights(kind: str, start: str | None) -> Path:
    """None: the pretrained base model from the config (a new model). 'previous': the current best model. Else a file."""
    if start is None:
        return WEIGHTS / yaml.safe_load((ML / "configs" / f"{kind}.yaml").read_text())["model"]
    if start == "previous":
        if not best(kind).exists():
            sys.exit(f"--from previous: no trained {kind} yet ({best(kind)} missing)")
        return kept_name(kind)
    p = Path(start)
    p = p if p.exists() else WEIGHTS / start
    if not p.exists():
        sys.exit(f"--from {start}: file not found (also looked in {WEIGHTS})")
    return p


def rel(p: Path) -> str:
    return str(p.relative_to(ROOT)) if p.is_relative_to(ROOT) else str(p)


def describe(kind: str, start: str | None) -> str:
    w = start_weights(kind, start)
    lines = [f"train {kind}:", f"  start from: {w.name + ' (pretrained base: a NEW model)' if start is None else rel(w)}"]
    if best(kind).exists():
        lines.append(f"  overwrites: {rel(RUNS / kind)}/ and {rel(MODELS / kind)}.onnx")
        lines.append(f"  keeps the current model as {rel(kept_name(kind))}")
    elif (MODELS / f"{kind}.onnx").exists():
        lines.append(f"  overwrites: {rel(MODELS / kind)}.onnx")
    return "\n".join(lines)


def train(kind: str, epochs: int | None = None, start: str | None = None) -> None:
    from ultralytics import YOLO

    cfg = yaml.safe_load((ML / "configs" / f"{kind}.yaml").read_text())
    data = DATASETS / "det.yaml" if kind == "detector" else DATASETS / "cls" / kind
    if not data.exists():
        sys.exit(f"{data} missing; run `uv run mwml dataset` first")
    WEIGHTS.mkdir(parents=True, exist_ok=True)
    weights = start_weights(kind, start)
    if best(kind).exists():  # the run folder is reused: keep the current model (it is also the start for --from previous)
        shutil.copy2(best(kind), kept_name(kind))
    cfg.pop("model")
    if epochs:
        cfg["epochs"] = epochs
    YOLO(str(weights)).train(data=str(data), project=str(RUNS), name=kind, exist_ok=True, **cfg)
    export(kind)


def copy_model(src: str | Path, dst: Path) -> None:
    """Copy an ONNX model without the local dataset path that ultralytics writes into its description."""
    import onnx

    model = onnx.load(src)
    for p in model.metadata_props:
        if p.key == "description":
            p.value = p.value.split(" trained on ")[0]
    onnx.save(model, dst)


def export(kind: str) -> None:
    from ultralytics import YOLO

    model = YOLO(str(best(kind)))
    imgsz = 640 if kind == "detector" else CLS_SIZE
    onnx = model.export(format="onnx", imgsz=imgsz, simplify=True)
    MODELS.mkdir(parents=True, exist_ok=True)
    copy_model(onnx, MODELS / f"{kind}.onnx")
    names = PARTS if kind == "detector" else [model.names[i] for i in sorted(model.names)]
    (MODELS / f"{kind}.json").write_text(json.dumps({"task": model.task, "imgsz": imgsz, "names": names}, indent=1))
    print(f"exported {MODELS / f'{kind}.onnx'} ({len(names)} classes)")
