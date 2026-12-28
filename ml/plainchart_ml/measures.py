"""How much of what identifies a person was hidden, counted over letters and digits."""

import collections
import unicodedata

from .data_types import Doc
from .decode import Span


def _solid(text: str, start: int, end: int) -> set[int]:
    return {i for i in range(start, end) if unicodedata.category(text[i])[0] in "LNM"}


def counts(doc: Doc, predicted: list[Span]) -> dict:
    gold: dict[int, str] = {}
    for start, end, label in doc.spans:
        for i in _solid(doc.text, start, end):
            gold[i] = label
    found: dict[int, str] = {}
    for span in predicted:
        for i in _solid(doc.text, span.start, span.end):
            found[i] = span.label
    by_label: collections.Counter = collections.Counter()
    for i, label in gold.items():
        by_label[label, "all"] += 1
        by_label[label, "hidden"] += i in found
    hit = sum(i in found for i in gold)
    wrong = sum(i not in gold and label not in doc.free for i, label in found.items())
    return {
        "gold": len(gold),
        "hit": hit,
        "wrong": wrong,
        "docs": 1,
        "clean": int(hit == len(gold)),
        "labels": by_label,
    }


def summarise(parts: list[dict]) -> dict:
    gold, hit, wrong = (sum(p[k] for p in parts) for k in ("gold", "hit", "wrong"))
    labels: collections.Counter = collections.Counter()
    for part in parts:
        labels.update(part["labels"])
    recall = hit / gold if gold else 1.0
    precision = hit / (hit + wrong) if hit + wrong else 1.0
    beta = 4 * precision + recall
    return {
        "documents": len(parts),
        "recall": round(recall, 4),
        "precision": round(precision, 4),
        "f2": round(5 * precision * recall / beta, 4) if beta else 0.0,
        "documents_fully_hidden": round(sum(p["clean"] for p in parts) / max(len(parts), 1), 4),
        "recall_by_label": {
            label: round(labels[label, "hidden"] / labels[label, "all"], 4)
            for label, kind in sorted(labels)
            if kind == "all"
        },
    }


def report(docs: list[Doc], predictions: list[list[Span]]) -> dict:
    parts = [counts(d, p) for d, p in zip(docs, predictions, strict=True)]
    out = {"all": summarise(parts)}
    for key in ("language", "source"):
        groups = collections.defaultdict(list)
        for doc, part in zip(docs, parts, strict=True):
            groups[getattr(doc, key)].append(part)
        out[f"by_{key}"] = {name: summarise(group) for name, group in sorted(groups.items())}
    return out
