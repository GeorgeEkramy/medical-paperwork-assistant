"""Draw docs/figures from artifacts/deid/meta.json. With --raw, also the figures that need the test texts.

python -m plainchart_ml.figures --raw data/raw
"""

import argparse
import json
import random
from pathlib import Path

import matplotlib

matplotlib.use("Agg")

import matplotlib.pyplot as plt
import numpy as np
import yaml

from . import data, rules
from .data_types import Doc
from .decode import merge, spans
from .measures import report
from .model import Finder

ROOT = Path(__file__).resolve().parents[2]
# A pair that passes the colour-blindness and contrast checks; every value is also written on the chart.
BLUE, ORANGE, INK, MUTED, GRID = "#1f6fd0", "#c2410c", "#161b26", "#545e70", "#e4e7ee"
LANGUAGE = {
    "en": "English", "ar": "Arabic", "de": "German", "es": "Spanish", "fr": "French",
    "hi": "Hindi", "it": "Italian", "pt": "Portuguese", "ru": "Russian", "zh": "Chinese",
}  # fmt: skip
SOURCE = {
    "openpii1m5": "OpenPII 1.5M",
    "nemotron": "Nemotron-PII",
    "piishield": "PII Shield (Arabic)",
    "generated": "Generated medical text",
    "taiwan": "Taiwan clinical notes (never trained on)",
}
KIND = {
    "NAME": "names", "DATE": "dates", "AGE": "ages", "PHONE": "phone numbers", "EMAIL": "e-mail",
    "ID": "ID numbers", "ADDRESS": "street addresses", "CITY": "cities", "ORG": "organisations",
    "WEB": "web addresses",
}  # fmt: skip


def style() -> None:
    plt.rcParams.update(
        {
            "figure.dpi": 150,
            "savefig.bbox": "tight",
            "figure.facecolor": "white",
            "font.size": 10,
            "text.color": INK,
            "axes.labelcolor": MUTED,
            "axes.edgecolor": GRID,
            "axes.titleweight": "bold",
            "axes.titlelocation": "left",
            "axes.spines.top": False,
            "axes.spines.right": False,
            "xtick.color": MUTED,
            "ytick.color": INK,
            "legend.frameon": False,
            "lines.linewidth": 2,
        }
    )


def save(figure, folder: Path, name: str) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    figure.savefig(folder / f"{name}.png", metadata={"Software": None})
    plt.close(figure)


def dots(rows: list[str], series: dict[str, list[float]], title: str, folder: Path, name: str) -> None:
    """One row per group, one dot per series, the value written beside it."""
    figure, axes = plt.subplots(figsize=(8, 1.1 + 0.42 * len(rows)), layout="constrained")
    y = np.arange(len(rows))
    values = [v for column in series.values() for v in column]
    low = max(0.0, np.floor(min(values) * 10) / 10 - 0.05)
    for i, ((label, column), colour) in enumerate(zip(series.items(), (BLUE, ORANGE), strict=False)):
        shift = 0.0 if len(series) == 1 else (i - 0.5) * 0.32
        axes.scatter(column, y + shift, color=colour, s=45, label=label, zorder=3, marker="os"[i])
        for value, at in zip(column, y + shift, strict=True):
            axes.annotate(f"{value:.1%}", (value, at), textcoords="offset points", xytext=(8, -3), fontsize=8)
    axes.set_yticks(y, rows)
    axes.invert_yaxis()
    axes.set_xlim(low, 1.08)
    axes.xaxis.set_major_formatter(matplotlib.ticker.PercentFormatter(1.0, decimals=0))
    axes.grid(axis="x", color=GRID)
    axes.set_title(title)
    if len(series) > 1:
        figure.legend(loc="outside lower center", ncols=2)
    save(figure, folder, name)


def from_results(meta: dict, folder: Path) -> None:
    test, outside = meta["results"]["test"], meta["results"]["taiwan"]["strict"]["all"]
    by_language = test["strict"]["by_language"]
    dots(
        [LANGUAGE[code] for code in by_language],
        {
            "details hidden (recall)": [m["recall"] for m in by_language.values()],
            "hidden text that was a detail (precision)": [m["precision"] for m in by_language.values()],
        },
        "The model by language, very careful setting",
        folder,
        "languages",
    )
    kinds = list(test["strict"]["all"]["recall_by_label"])
    dots(
        [KIND[k] for k in kinds],
        {
            f"{title} setting": [test[mode]["all"]["recall_by_label"][k] for k in kinds]
            for mode, title in (("strict", "very careful"), ("balanced", "balanced"))
        },
        "Share of each kind of detail that the model hid",
        folder,
        "kinds",
    )
    sources = {**test["strict"]["by_source"], "taiwan": outside}
    dots(
        [SOURCE[s] for s in sources],
        {
            "details hidden (recall)": [m["recall"] for m in sources.values()],
            "hidden text that was a detail (precision)": [m["precision"] for m in sources.values()],
        },
        "By source of text, very careful setting",
        folder,
        "sources",
    )


def data_mix(splits: dict[str, list[Doc]], folder: Path) -> None:
    languages = list(LANGUAGE)
    public = [sum(d.language == c and d.source != "generated" for d in splits["train"]) for c in languages]
    made = [sum(d.language == c and d.source == "generated" for d in splits["train"]) for c in languages]
    figure, axes = plt.subplots(figsize=(8, 4.6), layout="constrained")
    names = [LANGUAGE[c] for c in languages]
    axes.barh(names, public, color=BLUE, label="public datasets", edgecolor="white", linewidth=2)
    axes.barh(
        names, made, left=public, color=ORANGE, label="generated medical text", edgecolor="white", linewidth=2
    )
    for i, (a, b) in enumerate(zip(public, made, strict=True)):
        axes.annotate(f"{a + b:,}", (a + b, i), textcoords="offset points", xytext=(6, -3), fontsize=8)
    axes.invert_yaxis()
    axes.set_title("Training documents by language")
    figure.legend(loc="outside lower center", ncols=2)
    save(figure, folder, "data")


def read(finder: Finder, docs: list[Doc]) -> list:
    return [finder.probabilities(d.text) for d in docs]


def ablation(docs: list[Doc], outputs: list, threshold: float) -> dict[str, dict]:
    """What the rules find alone, the model alone, and both: the last is what ships."""
    model = [spans(d.text, t, r, threshold) for d, (t, r) in zip(docs, outputs, strict=True)]
    exact = [rules.find(d.text, None) for d in docs]
    both = [merge([*m, *e]) for m, e in zip(model, exact, strict=True)]
    return {
        name: report(docs, found)["all"]
        for name, found in (("exact rules alone", exact), ("model alone", model), ("model and rules", both))
    }


def ablation_figure(found: dict[str, dict], folder: Path) -> None:
    dots(
        list(found),
        {
            "details hidden (recall)": [m["recall"] for m in found.values()],
            "hidden text that was a detail (precision)": [m["precision"] for m in found.values()],
        },
        "Why both a model and rules",
        folder,
        "ablation",
    )


def tradeoff(docs: list[Doc], outputs: list, chosen: dict[str, float], folder: Path) -> list[tuple]:
    """Hiding more costs hiding things that did not need it."""
    points = []
    for threshold in (0.9, 0.8, 0.6, 0.4, 0.3, 0.2, 0.15, 0.1, 0.06, 0.03, 0.01):
        found = [spans(d.text, t, r, threshold) for d, (t, r) in zip(docs, outputs, strict=True)]
        result = report(docs, found)["all"]
        points.append((threshold, result["recall"], result["precision"]))
    figure, axes = plt.subplots(figsize=(8, 4.6), layout="constrained")
    axes.plot([p[1] for p in points], [p[2] for p in points], color=BLUE, marker="o", markersize=4)
    for name, threshold in chosen.items():
        result = report(
            docs, [spans(d.text, t, r, threshold) for d, (t, r) in zip(docs, outputs, strict=True)]
        )
        at = result["all"]["recall"], result["all"]["precision"]
        axes.plot(*at, "o", color=ORANGE, markersize=10, markeredgecolor="white", markeredgewidth=2)
        axes.annotate(
            f"{'very careful' if name == 'strict' else 'balanced'}\n{at[0]:.1%} hidden",
            at,
            textcoords="offset points",
            xytext=(-30, -38),
            fontsize=8,
        )
    for axis in (axes.xaxis, axes.yaxis):
        axis.set_major_formatter(matplotlib.ticker.PercentFormatter(1.0, decimals=0))
    axes.set_xlabel("details hidden (recall)")
    axes.set_ylabel("hidden text that was a detail (precision)")
    axes.grid(color=GRID)
    axes.set_title("Hiding more against hiding too much")
    save(figure, folder, "tradeoff")
    return points


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--artifacts", type=Path, default=ROOT / "artifacts" / "deid")
    parser.add_argument("--raw", type=Path, help="the downloaded datasets, for three more figures")
    parser.add_argument("--sample", type=int, default=2000, help="test documents for those figures")
    parser.add_argument("--out", type=Path, default=ROOT / "docs" / "figures")
    args = parser.parse_args()
    style()
    meta = json.loads((args.artifacts / "meta.json").read_text("utf-8"))
    from_results(meta, args.out)
    if not args.raw:
        return
    config = yaml.safe_load((ROOT / "ml" / "config.yaml").read_text("utf-8"))
    splits = data.load(args.raw, config["limits"], config["seed"])
    data_mix(splits, args.out)
    docs = random.Random(config["seed"]).sample(splits["test"], min(args.sample, len(splits["test"])))  # nosec B311
    outputs = read(Finder(args.artifacts), docs)
    tradeoff(docs, outputs, meta["thresholds"], args.out)
    found = ablation(docs, outputs, meta["thresholds"]["strict"])
    ablation_figure(found, args.out)
    for name, result in found.items():
        print(f"{name}: recall {result['recall']:.4f} precision {result['precision']:.4f}")


if __name__ == "__main__":
    main()
