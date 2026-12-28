import json

import cv2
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
            name, expected = {"tree": ("linde", "linde"), "top": ("buntspecht", "eiche"), "bottom": ("igel", "buche")}[part]
            assert species == name and symbol in (expected, None)
            if part == "top" and (vis == 2).all():  # a fully visible top half lies above a tree (rotation <= 20°)
                assert any(abs(t[3][:, 0].mean() - kp[:, 0].mean()) < abs(t[3][1, 0] - t[3][0, 0]) and t[3][:, 1].mean() > kp[:, 1].mean() for t in labels if t[0] == "tree")
    assert {"tree", "top", "bottom"} <= seen


@pytest.mark.parametrize("cover, kept", [("all", False), ("half", True), ("elsewhere", True)])
def test_hidden_symbol_is_not_trained(monkeypatch, cover, kept):
    card = np.full((synth.REF_H, synth.REF_W, 3), 200, np.uint8)
    pools = {p: [] for p in common.PARTS} | {"bg": [], "occ": [], "mask": np.full((synth.REF_H, synth.REF_W), 255, np.uint8)}
    pools["tree"].append((card, "linde", "linde"))
    x0, y0, x1, y1 = synth.SYMBOL["tree"]
    box = {"all": (x0 - .03, y0, x1 + .03, y1 + .03), "half": ((x0 + x1) / 2, y0, x1 + .03, y1 + .03), "elsewhere": (0, .5, .5, 1)}[cover]

    calls = []

    def occlude(rng, img, kpts, pools):
        calls.append(1)
        mask = np.zeros(img.shape[:2], np.uint8)
        for kp in kpts:
            h = cv2.getPerspectiveTransform(np.float32([[0, 0], [1, 0], [1, 1], [0, 1]]), np.float32(kp))
            quad = synth.apply(h, [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]])
            cv2.fillConvexPoly(mask, np.int32(np.round(quad)), 255)
        return mask

    monkeypatch.setattr(synth, "occlude", occlude)
    labels = []
    for i in range(30):
        n = len(calls)
        _, out = synth.render(np.random.default_rng(i), pools)
        if len(calls) > n:  # render only occludes some images
            labels += [l for l in out if (l[4] > 0).all()]
    assert labels
    assert all(species == "linde" and symbol == ("linde" if kept else None) for _, species, symbol, _, _ in labels)


def test_stacks_do_not_cover_visible_parts():
    card = np.full((synth.REF_H, synth.REF_W, 3), 200, np.uint8)
    pools = {p: [] for p in common.PARTS} | {"bg": [], "occ": [], "mask": np.full((synth.REF_H, synth.REF_W), 255, np.uint8)}
    pools["tree"].append((card, "linde", "linde"))
    pools["top"].append((card, "buntspecht", "eiche"))
    for slot, species in (("left", "feldhase"), ("right", "feldhase"), ("bottom", "erdkroete")):
        pools[slot] += [(card, species, "eiche"), (card, "other", "buche")]
    seen = set()
    for i in range(500):
        placed = synth.scene(np.random.default_rng(i), pools)
        boxes = [(q.min(0), q.max(0)) for q in (synth.apply(local, synth.visible(part)) for _, part, _, _, local in placed)]
        for j, (lo, hi) in enumerate(boxes):
            for lo2, hi2 in boxes[:j]:  # covers stacks and neighbouring trees alike; slack for jitter
                assert (np.minimum(hi, hi2) - np.maximum(lo, lo2)).min() < .1
        parts = [p[1] for p in placed]
        if parts.count("tree") == 1:
            for slot in synth.STACKS:
                stack = [p for p in placed if p[1] == slot]
                if len(stack) < 2:
                    continue
                seen.add((slot, len(stack)))
                assert all(species == synth.STACKS[slot][0] for _, _, species, _, _ in stack)
                out = [abs(local[1, 2] if slot == "bottom" else local[0, 2]) for *_, local in stack]
                assert out == sorted(out, reverse=True)  # outermost drawn first
    assert seen == {("left", 2), ("left", 3), ("left", 4), ("right", 2), ("right", 3), ("right", 4), ("bottom", 2)}
    for i in range(100):  # includes framed close-ups
        synth.render(np.random.default_rng(i), pools)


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


def test_check_backgrounds(tmp_path, monkeypatch, capsys):
    bg = tmp_path / "backgrounds"
    bg.mkdir()
    monkeypatch.setattr(synth, "DATA", tmp_path)
    (bg / "a.HEIC").touch()
    (bg / ".DS_Store").touch()
    synth.check_backgrounds()
    out = capsys.readouterr().out
    assert "skipping 1 files" in out and "no usable backgrounds" in out
    (bg / "a.jpg").touch()  # converted copy next to the original
    synth.check_backgrounds()
    assert capsys.readouterr().out == ""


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
