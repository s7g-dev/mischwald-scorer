"""`uv run mwml <step>`: the whole training flow, see ml/README.md."""
import argparse
import sys

from . import real, references, synth, train


def check() -> None:
    try:
        refs = references.references()
        n = real.check_real()
    except ValueError as e:
        sys.exit(f"problems found:\n{e}")
    cov = references.coverage(refs)
    missing = sorted(s for s, c in cov.items() if c == 0)
    print(f"reference cards: {len(refs)} labelled ({sum(r['kind'] == 'sapling' for r in refs)} sapling backs)")
    print(f"species with a reference: {len(cov) - len(missing)}/{len(cov)}" + (f"; missing: {', '.join(missing)}" if missing else ""))
    print(f"labelled real frames: train {n['train']}, test {n['test']}")


def confirm() -> bool:
    if not sys.stdin.isatty():
        sys.exit("not a terminal: pass --yes to confirm")
    try:
        return input("Continue? [y/N] ").strip().lower() in ("y", "yes", "j", "ja")
    except EOFError:  # Ctrl+D
        return False


def main() -> None:
    p = argparse.ArgumentParser(prog="mwml", description=__doc__)
    sub = p.add_subparsers(dest="step", required=True)
    sub.add_parser("crop", help="cut single cards out of references/raw photos into references/cards")
    sub.add_parser("check", help="validate references/cards.csv and real labels, show coverage")
    f = sub.add_parser("frames", help="extract frames from real/{train,test}/videos")
    f.add_argument("--fps", type=float, default=2)
    s = sub.add_parser("synth", help="generate synthetic training images")
    s.add_argument("--n", type=int, default=10000)
    s.add_argument("--seed", type=int, default=0)
    s.add_argument("--workers", type=int, default=0)
    sub.add_parser("dataset", help="merge synth + labelled real frames into datasets/")
    t = sub.add_parser("train", help="train, export to ONNX and copy to public/models")
    t.add_argument("kind", choices=[*train.KINDS, "all"])
    t.add_argument("--epochs", type=int, help="override the config")
    t.add_argument("--from", dest="start", metavar="previous|FILE", help="continue from the current best model (previous) or a .pt file (path, or name in resources/ml/weights) instead of a new model")
    t.add_argument("--yes", "-y", action="store_true", help="do not ask for confirmation")
    e = sub.add_parser("export", help="re-export the best checkpoint of a run")
    e.add_argument("kind", choices=train.KINDS)
    pl = sub.add_parser("prelabel", help="write labelme files for unlabelled real frames using the current models")
    pl.add_argument("--conf", type=float, default=0.4)
    pl.add_argument("--overwrite", action="store_true")
    a = p.parse_args()
    match a.step:
        case "crop": references.crop()
        case "check": check()
        case "frames": real.frames(a.fps)
        case "synth": synth.synth(a.n, a.seed, a.workers)
        case "dataset": real.dataset()
        case "train":
            kinds = train.KINDS if a.kind == "all" else [a.kind]
            if a.start not in (None, "previous") and len(kinds) > 1:
                sys.exit("--from FILE needs a single model (detector, species or symbol); use --from previous with all")
            print("\n".join(train.describe(k, a.start) for k in kinds))
            if not a.yes and not confirm():
                sys.exit("aborted")
            for k in kinds:
                train.train(k, a.epochs, a.start)
        case "export": train.export(a.kind)
        case "prelabel": real.prelabel(a.conf, a.overwrite)


if __name__ == "__main__":
    main()
