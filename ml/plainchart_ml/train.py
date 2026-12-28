"""Train the detail finder, choose its thresholds on validation, export it and measure it.

    python -m plainchart_ml.train --config ml/config.yaml

Safe to stop: it saves its place and carries on from there on the next run.
"""

import argparse
import collections
import datetime as dt
import hashlib
import json
import math
import os
import random
import time
import unicodedata
from pathlib import Path

import numpy as np
import torch
import yaml

from . import data
from .data_types import Doc
from .decode import spans, windows
from .labels import INDEX, LABELS
from .measures import report
from .tokenizer import BOS, EOS, PAD, UNK, Token, Tokenizer

# transformers would otherwise fetch compiled add-ons from the model hub and run them on a graphics card.
os.environ.setdefault("USE_HUB_KERNELS", "NO")

SCRIPTS = ("LATIN", "ARABIC", "CYRILLIC", "DEVANAGARI", "DIGIT", "FULLWIDTH")


def log(*parts) -> None:
    print(f"[{dt.datetime.now():%H:%M:%S}]", *parts, flush=True)


def base_files(name: str, revision: str) -> Path:
    from huggingface_hub import snapshot_download

    wanted = ["config.json", "model.safetensors", "tokenizer.json"]
    return Path(snapshot_download(name, revision=revision, allow_patterns=wanted))


def prune(full: Tokenizer, docs: list[Doc], size: int) -> list[int]:
    """Keep the pieces the training text uses, and every single character of its scripts."""
    used: collections.Counter = collections.Counter()
    for doc in docs:
        used.update(t.id for t in full.encode(doc.text))
    keep = {0, 1, 2, 3} | {i for i, _ in used.most_common(size) if used[i] > 1}
    chinese = []
    for i, (piece, score) in enumerate(full.vocab):
        char = piece.removeprefix("▁")
        if i <= UNK or len(char) > 1:
            continue
        if (
            not char
            or unicodedata.category(char)[0] in "PSN"
            or unicodedata.name(char, "").startswith(SCRIPTS)
        ):
            keep.add(i)
        elif unicodedata.name(char, "").startswith("CJK"):
            chinese.append((score, i))
    keep.update(i for _, i in sorted(chinese, reverse=True)[:6000])
    return sorted(keep)


def token_labels(doc: Doc, tokens: list[Token]) -> list[int]:
    of_char = {}
    for start, end, label in doc.spans:
        for i in range(start, end):
            if not doc.text[i].isspace():
                of_char[i] = INDEX[label]
    out = []
    for token in tokens:
        inside = collections.Counter(of_char[i] for i in range(token.start, token.end) if i in of_char)
        out.append(inside.most_common(1)[0][0] if inside else 0)
    return out


def encode(docs: list[Doc], tokenizer: Tokenizer) -> list[tuple[list[int], list[int], int]]:
    """Training windows as (ids, labels, labels this source leaves unmarked, as bits)."""
    out = []
    for doc in docs:
        tokens = tokenizer.encode(doc.text)
        marks = token_labels(doc, tokens)
        free = sum(1 << INDEX[name] for name in doc.free)
        for start, stop in windows(doc.text, tokens):
            out.append(([BOS, *(t.id for t in tokens[start:stop]), EOS], [-1, *marks[start:stop], -1], free))
    return out


def batches(rows, size: int, rng: random.Random):
    """Shuffled batches of similar length, so little time goes on padding."""
    order = list(range(len(rows)))
    rng.shuffle(order)
    out = []
    for at in range(0, len(order), size * 100):
        chunk = sorted(order[at : at + size * 100], key=lambda i: len(rows[i][0]))
        out += [chunk[i : i + size] for i in range(0, len(chunk), size)]
    rng.shuffle(out)
    return out


def collate(rows, picked):
    width = max(len(rows[i][0]) for i in picked)
    ids = torch.full((len(picked), width), PAD, dtype=torch.long)
    mask = torch.zeros_like(ids)
    labels = torch.full_like(ids, -1)
    free = torch.zeros(len(picked), dtype=torch.long)
    for row, i in enumerate(picked):
        x, y, f = rows[i]
        ids[row, : len(x)] = torch.tensor(x)
        labels[row, : len(y)] = torch.tensor(y)
        mask[row, : len(x)] = 1
        free[row] = f
    return ids, mask, labels, free


def partial_loss(logits: torch.Tensor, labels: torch.Tensor, free: torch.Tensor) -> torch.Tensor:
    """Cross-entropy where an unmarked token may also be any label its source never marks."""
    count = logits.shape[-1]
    real = labels >= 0
    allowed = torch.nn.functional.one_hot(labels.clamp(min=0), count).bool()
    loose = ((free[:, None] >> torch.arange(count, device=logits.device)) & 1).bool()[:, None, :]
    allowed |= loose & (labels == 0)[..., None]
    scores = logits.log_softmax(-1)
    each = -scores.masked_fill(~allowed, -1e9).logsumexp(-1)
    return each[real].mean()


@torch.no_grad()
def predict_rows(run, docs: list[Doc], tokenizer: Tokenizer):
    """Tokens and label probabilities for each document."""
    out = []
    for doc in docs:
        tokens = tokenizer.encode(doc.text)
        rows: list = []
        for start, stop in windows(doc.text, tokens):
            rows.extend(run([BOS, *(t.id for t in tokens[start:stop]), EOS])[1:-1])
        out.append((tokens, rows))
    return out


def measure(docs, outputs, threshold: float) -> dict:
    return report(docs, [spans(d.text, t, r, threshold) for d, (t, r) in zip(docs, outputs, strict=True)])


def choose_threshold(docs, outputs, target: float) -> tuple[float, dict]:
    """The highest threshold that still hides the target share; else the one that hides most."""
    best = None
    for threshold in (0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.15, 0.1, 0.06, 0.03, 0.01):
        result = measure(docs, outputs, threshold)["all"]
        best = (threshold, result)
        if result["recall"] >= target:
            break
    return best


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", default="ml/config.yaml")
    parser.add_argument("--raw", help="folder of downloaded datasets, overriding the config")
    parser.add_argument("--quick", action="store_true", help="a tiny run that only proves the code works")
    args = parser.parse_args()
    config = yaml.safe_load(Path(args.config).read_text("utf-8"))
    settings, seed = config["training"], config["seed"]
    torch.manual_seed(seed)
    torch.set_num_threads(settings["threads"])
    raw = Path(args.raw or config["paths"]["raw"])
    work, out = Path(config["paths"]["work"]), Path(config["paths"]["artifacts"])
    if args.quick:
        work, out = work / "quick", work / "quick/artifacts"
    work.mkdir(parents=True, exist_ok=True)
    out.mkdir(parents=True, exist_ok=True)

    log("reading the datasets")
    splits = data.load(raw, config["limits"], seed)
    if args.quick:
        splits = {name: docs[:200] for name, docs in splits.items()}
        settings = {**settings, "epochs": 1}
    log({name: len(docs) for name, docs in splits.items()})

    base = base_files(config["base_model"], config["base_revision"])
    spec = json.loads((base / "tokenizer.json").read_text("utf-8"))["model"]
    full = Tokenizer([(p, s) for p, s in spec["vocab"]])
    keep = prune(full, splits["train"], config["vocabulary"])
    vocab = [(full.vocab[i][0], round(full.vocab[i][1], 4)) for i in keep]
    tokenizer = Tokenizer(vocab)
    (out / "vocab.json").write_text(
        json.dumps(vocab, ensure_ascii=False, separators=(",", ":")), "utf-8", newline="\n"
    )
    log(f"vocabulary pruned from {len(full.vocab)} to {len(vocab)}")

    from transformers import AutoModelForTokenClassification

    model = AutoModelForTokenClassification.from_pretrained(
        base, num_labels=len(LABELS), revision=config["base_revision"]
    )
    old = model.bert.embeddings.word_embeddings.weight.data
    fresh = torch.nn.Embedding(len(keep), old.shape[1], padding_idx=PAD)
    fresh.weight.data = old[torch.tensor(keep)].clone()
    model.bert.embeddings.word_embeddings = fresh
    model.config.vocab_size = len(keep)
    # Full precision on purpose: half precision is known to give broken numbers on GTX 16 and MX 500 cards.
    device = "cuda" if torch.cuda.is_available() else "cpu"
    model.to(device)
    log("training on", torch.cuda.get_device_name() if device == "cuda" else "the processor")

    rows = encode(splits["train"], tokenizer)
    log(
        f"{len(rows)} training windows, {sum(len(r[0]) for r in rows) / len(rows):.0f} tokens each on average"
    )
    rng = random.Random(seed)  # nosec B311 - seeded, so runs repeat
    plan = [batch for _ in range(settings["epochs"]) for batch in batches(rows, settings["batch"], rng)]
    head = list(model.classifier.parameters())
    body = [p for n, p in model.named_parameters() if not n.startswith("classifier")]
    optimiser = torch.optim.AdamW(
        [{"params": body, "lr": settings["rate"]}, {"params": head, "lr": settings["head_rate"]}],
        weight_decay=0.01,
    )
    warm = max(1, len(plan) // 20)
    schedule = torch.optim.lr_scheduler.LambdaLR(
        optimiser, lambda s: s / warm if s < warm else max(0.02, (len(plan) - s) / (len(plan) - warm))
    )

    def run(ids: list[int]):
        x = torch.tensor([ids], device=device)
        return model(input_ids=x, attention_mask=torch.ones_like(x)).logits[0].softmax(-1).cpu().numpy()

    checkpoint, done = work / "checkpoint.pt", 0
    if checkpoint.exists():
        saved = torch.load(checkpoint, map_location=device, weights_only=True)
        # Each row of the word table belongs to one piece: with another list the saved weights are nonsense.
        if saved["steps"] == len(plan) and saved.get("pieces") == keep:
            model.load_state_dict(saved["model"])
            optimiser.load_state_dict(saved["optimiser"])
            schedule.load_state_dict(saved["schedule"])
            done = saved["done"]
            log(f"resuming at step {done}")
        else:
            log("the checkpoint was made from other text: starting again")
    check = splits["val"][:: max(1, len(splits["val"]) // 600)]
    model.train()
    started, running = time.time(), 0.0
    for step in range(done, len(plan)):
        ids, mask, labels, free = (t.to(device) for t in collate(rows, plan[step]))
        loss = partial_loss(model(input_ids=ids, attention_mask=mask).logits, labels, free)
        optimiser.zero_grad()
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        optimiser.step()
        schedule.step()
        running += loss.item()
        if (step + 1) % 100 == 0:
            rate = (step + 1 - done) / (time.time() - started)
            log(
                f"step {step + 1}/{len(plan)} loss {running / 100:.4f} "
                f"about {math.ceil((len(plan) - step) / rate / 60)} minutes left"
            )
            running = 0.0
        if (step + 1) % 250 == 0 or step + 1 == len(plan):
            part = checkpoint.with_suffix(".part")
            torch.save(
                {
                    "model": model.state_dict(),
                    "optimiser": optimiser.state_dict(),
                    "schedule": schedule.state_dict(),
                    "done": step + 1,
                    "steps": len(plan),
                    "pieces": keep,
                },
                part,
            )
            part.replace(checkpoint)  # a stop while writing keeps the last good one
        if (step + 1) % 1500 == 0:
            model.eval()
            result = measure(check, predict_rows(run, check, tokenizer), 0.3)["all"]
            log(f"validation recall {result['recall']} precision {result['precision']}")
            model.train()
    export(model.eval().cpu(), out)
    evaluate(out, splits, config, tokenizer, len(rows))


def export(model, out: Path) -> None:
    from onnxruntime.quantization import QuantType, quantize_dynamic

    class Logits(torch.nn.Module):
        def __init__(self, inner):
            super().__init__()
            self.inner = inner

        def forward(self, input_ids, attention_mask):
            return self.inner(input_ids=input_ids, attention_mask=attention_mask).logits

    log("exporting to ONNX")
    model.config._attn_implementation = "eager"
    example = torch.tensor([[BOS, 5, 6, 7, EOS]])
    big = out / "model.float.onnx"
    axes = {0: "batch", 1: "length"}
    torch.onnx.export(
        Logits(model),
        (example, torch.ones_like(example)),
        str(big),
        dynamo=False,
        opset_version=17,
        input_names=["input_ids", "attention_mask"],
        output_names=["logits"],
        dynamic_axes={"input_ids": axes, "attention_mask": axes, "logits": axes},
    )
    quantize_dynamic(
        big, out / "model.onnx", weight_type=QuantType.QUInt8, op_types_to_quantize=["MatMul", "Gather"]
    )
    big.unlink()


def evaluate(out: Path, splits: dict, config: dict, tokenizer: Tokenizer, windows_used: int) -> None:
    """Measure the file that ships, not the model it came from."""
    import onnxruntime as ort

    session = ort.InferenceSession(str(out / "model.onnx"), providers=["CPUExecutionProvider"])

    def run(ids: list[int]):
        x = np.array([ids], dtype=np.int64)
        logits = session.run(["logits"], {"input_ids": x, "attention_mask": np.ones_like(x)})[0][0]
        exp = np.exp(logits - logits.max(-1, keepdims=True))
        return exp / exp.sum(-1, keepdims=True)

    log("choosing thresholds on validation")
    val = predict_rows(run, splits["val"], tokenizer)
    thresholds = {
        name: choose_threshold(splits["val"], val, target) for name, target in config["targets"].items()
    }
    log({name: (t, r["recall"], r["precision"]) for name, (t, r) in thresholds.items()})
    log("measuring on the test sets")
    results = {}
    for name in ("test", "taiwan"):
        outputs = predict_rows(run, splits[name], tokenizer)
        results[name] = {key: measure(splits[name], outputs, t) for key, (t, _) in thresholds.items()}
        log(name, {key: (r["all"]["recall"], r["all"]["precision"]) for key, r in results[name].items()})
    meta = {
        "trained": dt.date.today().isoformat(),
        "base_model": config["base_model"],
        "labels": list(LABELS),
        "threshold": thresholds["balanced"][0],
        "thresholds": {name: t for name, (t, _) in thresholds.items()},
        "documents": {name: len(docs) for name, docs in splits.items()},
        "training_windows": windows_used,
        "validation": {name: r for name, (_, r) in thresholds.items()},
        "results": results,
        "bytes": {name: (out / name).stat().st_size for name in ("model.onnx", "vocab.json")},
        "sha256": {
            name: hashlib.sha256((out / name).read_bytes()).hexdigest()
            for name in ("model.onnx", "vocab.json")
        },
    }
    (out / "meta.json").write_text(
        json.dumps(meta, indent=1, ensure_ascii=False) + "\n", "utf-8", newline="\n"
    )
    log(f"done: {out / 'model.onnx'} is {(out / 'model.onnx').stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
