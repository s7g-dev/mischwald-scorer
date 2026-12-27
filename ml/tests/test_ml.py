import json

import numpy as np
import pytest

from mischwald_ml import common, real, synth, train


def test_parse_label():
    assert common.parse_label("tree") == ("tree", None, None)
    assert common.parse_label("tree/linde") == ("tree", "linde", "linde")
    assert common.parse_label("Left/Steinmarder/eiche") == ("left", "steinmarder", "eiche")
    for bad in ("hand", "top/linde", "left/nope", "right/braunbaer/rose", "bottom/maulwurf/ahorn/x"):
        with pytest.raises(ValueError):
            common.parse_label(bad)


@pytest.mark.parametrize("deg", [-35, 0, 20, 35])
def test_order_corners(deg):
    t = np.radians(deg)
    r = np.array([[np.cos(t), -np.sin(t)], [np.sin(t), np.cos(t)]])
    upright = np.array([[0, 0], [64, 0], [64, 100], [0, 100]], float) @ r.T
    shuffled = upright[[2, 0, 3, 1]][::-1]
    assert np.allclose(common.order_corners(shuffled), upright, atol=1e-3)


def test_render_labels_fit_the_image():
    card = np.full((synth.REF_H, synth.REF_W, 3), 200, np.uint8)
    pools = {p: [] for p in common.PARTS} | {"bg": [], "occ": [], "mask": np.full((synth.REF_H, synth.REF_W), 255, np.uint8)}
    pools["tree"].append((card, "linde", "linde"))
    pools["top"].append((card, "buntspecht", "eiche"))
    pools["bottom"].append((card, "igel", "buche"))
    seen = set()
    for i in range(40):
        img, labels = synth.render(np.random.default_rng(i), pools)
        ih, iw = img.shape[:2]
        for part, species, symbol, kp, vis in labels:
            seen.add(part)
            line = synth.yolo_line(part, kp, vis, iw, ih).split()
            assert len(line) == 5 + 12 and all(0 <= float(v) <= 1 for v in line[1:5])
            assert (species, symbol) == {"tree": ("linde", "linde"), "top": ("buntspecht", "eiche"), "bottom": ("igel", "buche")}[part]
            if part == "top" and (vis == 2).all():  # a fully visible top half lies above a tree (rotation <= 20°)
                assert any(abs(t[3][:, 0].mean() - kp[:, 0].mean()) < abs(t[3][1, 0] - t[3][0, 0]) and t[3][:, 1].mean() > kp[:, 1].mean() for t in labels if t[0] == "tree")
    assert {"tree", "top", "bottom"} <= seen


def test_labelme_frames(tmp_path, monkeypatch):
    frames = tmp_path / "train" / "frames"
    frames.mkdir(parents=True)
    pts = [[50, 200], [10, 10], [90, 210], [80, 5]]  # any click order
    (frames / "a.json").write_text(json.dumps({"imagePath": "a.jpg", "shapes": [{"label": "tree/linde", "points": pts, "shape_type": "polygon"}]}))
    monkeypatch.setattr(real, "REAL", tmp_path)
    (img, shapes), = list(real.labelled("train"))
    part, species, symbol, q = shapes[0]
    assert img.name == "a.jpg" and (part, species, symbol) == ("tree", "linde", "linde")
    assert q.tolist() == [[10, 10], [80, 5], [90, 210], [50, 200]]


def test_warp_quad_accepts_strided_corners():
    img = np.zeros((100, 100, 3), np.uint8)
    kp = np.array([[10, 10, 1], [90, 10, 1], [90, 90, 1], [10, 90, 1]], np.float32)[:, :2]  # strided, like torch keypoints
    assert not kp.flags["C_CONTIGUOUS"]
    assert common.warp_quad(img, kp, 32, 32).shape == (32, 32, 3)


def test_copy_model_drops_the_local_path(tmp_path):
    import onnx

    m = onnx.helper.make_model(onnx.helper.make_graph([], "g", [], []))
    onnx.helper.set_model_props(m, {"description": "Ultralytics X model trained on /Users/me/det.yaml", "task": "pose"})
    onnx.save(m, tmp_path / "a.onnx")
    train.copy_model(tmp_path / "a.onnx", tmp_path / "b.onnx")
    assert {p.key: p.value for p in onnx.load(tmp_path / "b.onnx").metadata_props} == {"description": "Ultralytics X model", "task": "pose"}
