"""The trained model as it ships: an int8 ONNX file, its vocabulary and what was measured."""

import hashlib
import json
from pathlib import Path

import numpy as np

from .decode import Span, spans, windows
from .tokenizer import BOS, EOS, Tokenizer


def softmax(logits: np.ndarray) -> np.ndarray:
    logits = logits - logits.max(axis=-1, keepdims=True)
    exp = np.exp(logits)
    return exp / exp.sum(axis=-1, keepdims=True)


class Finder:
    """Finds identifying details in a text. Loads only the files training wrote."""

    def __init__(self, folder: Path, threads: int = 0):
        import onnxruntime as ort

        folder = Path(folder)
        self.meta = json.loads((folder / "meta.json").read_text("utf-8"))
        for name in ("model.onnx", "vocab.json"):
            digest = hashlib.sha256((folder / name).read_bytes()).hexdigest()
            if digest != self.meta["sha256"][name]:
                raise ValueError(f"{name} is not the file training wrote")
        options = ort.SessionOptions()
        options.intra_op_num_threads = threads
        self.session = ort.InferenceSession(
            str(folder / "model.onnx"), options, providers=["CPUExecutionProvider"]
        )
        self.tokenizer = Tokenizer.load(folder / "vocab.json")

    def probabilities(self, text: str):
        """(tokens, one row of label probabilities per token)."""
        tokens = self.tokenizer.encode(text)
        rows = []
        for start, stop in windows(text, tokens):
            ids = np.array([[BOS, *(t.id for t in tokens[start:stop]), EOS]], dtype=np.int64)
            logits = self.session.run(["logits"], {"input_ids": ids, "attention_mask": np.ones_like(ids)})[0]
            rows.extend(softmax(logits[0, 1:-1]))
        return tokens, rows

    def find(self, text: str, threshold: float | None = None) -> list[Span]:
        tokens, rows = self.probabilities(text)
        return spans(text, tokens, rows, self.meta["threshold"] if threshold is None else threshold)
