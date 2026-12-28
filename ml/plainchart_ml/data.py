"""Read the public datasets into one shape and split them without leaking.

A text goes to train, validation or test by a hash of the text itself, so the same sentence can
never be on two sides, even when two datasets share it.
"""

import ast
import collections
import hashlib
import json
import random
from collections.abc import Iterator
from pathlib import Path

from . import labels, synth
from .data_types import Doc

LANGUAGES = ("en", "ar", "de", "es", "fr", "hi", "it", "pt", "ru", "zh")
UNMARKED = frozenset({"ORG", "WEB"})


def split_of(text: str) -> str:
    bucket = int(hashlib.sha1(text.encode("utf-8"), usedforsecurity=False).hexdigest()[:8], 16) % 100
    return "train" if bucket < 90 else "val" if bucket < 95 else "test"


def _lines(path: Path) -> Iterator[dict]:
    with path.open(encoding="utf-8", errors="replace") as handle:
        for line in handle:
            try:
                yield json.loads(line)
            except json.JSONDecodeError:  # a ranged download cuts the first and last lines
                continue


def openpii(raw: Path) -> Iterator[Doc]:
    files = [
        ("openpii1m5", "openpii1m5/head.jsonl"),
        ("openpii1m5", "openpii1m5/middle.jsonl"),
    ]
    for source, name in files:
        for row in _lines(raw / name):
            language = row["language"]
            if language not in LANGUAGES:
                continue
            spans = [
                (m["start"], m["end"], labels.OPENPII[m["label"]])
                for m in row["privacy_mask"]
                if m["label"] in labels.OPENPII
            ]
            # The Asian part of the 1.5M set marks organisations and web addresses; the rest does not.
            free = frozenset() if source == "openpii1m5" and language == "zh" else UNMARKED
            yield Doc(row["source_text"], spans, free, language, source)


def nemotron(raw: Path, part: str) -> Iterator[Doc]:
    import pyarrow.parquet as pq

    file = pq.ParquetFile(raw / f"nemotron/{part}-00000-of-00001.parquet")
    for batch in file.iter_batches(batch_size=2000, columns=["text", "spans"]):
        for row in batch.to_pylist():
            found = ast.literal_eval(row["spans"]) if isinstance(row["spans"], str) else row["spans"]
            spans = [
                (s["start"], s["end"], labels.NEMOTRON[s["label"]])
                for s in found
                if s["label"] in labels.NEMOTRON
            ]
            yield Doc(row["text"], spans, frozenset(), "en", "nemotron")


def shield(raw: Path) -> Iterator[Doc]:
    """Arabic. The file gives the words of each detail but not where they are, so find them."""
    import pyarrow.parquet as pq

    for row in pq.read_table(raw / "piishield/ar-head.parquet", columns=["text", "spans"]).to_pylist():
        text, found = row["text"], json.loads(row["spans"] or "[]")
        if not text or any(s["text"] not in text for s in found):
            continue  # the detail was rewritten in translation, so the marking cannot be trusted
        spans: list[tuple[int, int, str]] = []
        for span in sorted(found, key=lambda s: -len(s["text"])):
            label = labels.SHIELD.get(span["label"])
            start = text.find(span["text"]) if label and span["text"] else -1
            while start >= 0:
                end = start + len(span["text"])
                if all(end <= a or start >= b for a, b, _ in spans):
                    spans.append((start, end, label))
                start = text.find(span["text"], end)
        yield Doc(text, sorted(spans), frozenset({"ORG"}), "ar", "piishield")


def taiwan(raw: Path) -> Iterator[Doc]:
    """Synthetic clinical notes by another author and generator: an outside test, never trained on."""
    for split in ("train", "validation", "test"):
        for row in _lines(raw / f"tw-notes/data/{split}.jsonl"):
            spans = [(p["start"], p["end"], labels.TAIWAN[p["type"]]) for p in row["phi"]]
            yield Doc(row["text"], spans, frozenset(), "zh", "taiwan")


def load(raw: Path, limits: dict, seed: int = 7) -> dict[str, list[Doc]]:
    """{'train': [...], 'val': [...], 'test': [...], 'taiwan': [...]} capped as config says."""
    rng = random.Random(seed)  # nosec B311 - seeded, so runs repeat
    pools: dict[tuple[str, str, str], list[Doc]] = collections.defaultdict(list)
    seen: set[str] = set()

    def take(docs: Iterator[Doc], only: str | None = None) -> None:
        for doc in docs:
            if not doc.text or doc.text in seen:
                continue
            seen.add(doc.text)
            split = split_of(doc.text)
            if only == "test":
                split = "test"
            elif only == "fit" and split == "test":
                split = "train"  # Nemotron ships its own test file, so this file never tests
            pools[split, doc.source, doc.language].append(doc)

    take(openpii(raw))
    take(nemotron(raw, "train"), only="fit")
    take(nemotron(raw, "test"), only="test")
    take(shield(raw))

    out: dict[str, list[Doc]] = {"train": [], "val": [], "test": []}
    for (split, source, language), docs in sorted(pools.items()):
        rng.shuffle(docs)
        cap = limits["train"][source]
        if split != "train":
            cap = limits["held_out"]
        elif isinstance(cap, dict):
            cap = cap.get(language, cap["other"])
        out[split] += docs[:cap]
    for language in LANGUAGES:
        count = limits["generated"].get(language, limits["generated"]["other"])
        out["train"] += synth.documents(language, count, seed)
        out["val"] += synth.documents(language, limits["held_out"] // 4, seed + 1)
        out["test"] += synth.documents(language, limits["held_out"] // 2, seed + 2, test=True)
    rng.shuffle(out["train"])
    out["taiwan"] = list(taiwan(raw))
    return out
