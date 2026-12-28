"""Split text into the model's word pieces, keeping where each piece came from.

The browser has the same few lines in TypeScript (frontend/src/lib/deid/tokenizer.ts) and a test
holds the two to the same output, so the model sees in the browser exactly what it saw in training.
It is the unigram (SentencePiece) Viterbi search, over a vocabulary pruned to what training used.
"""

import json
import re
import unicodedata
from functools import lru_cache
from pathlib import Path
from typing import NamedTuple

MARK = "▁"  # "▁", how SentencePiece writes the start of a word
BOS, PAD, EOS, UNK = 0, 1, 2, 3
CHUNK = re.compile(r"[^ \t\n\r\f\v\u00a0\u2028\u2029\u3000]+")


class Token(NamedTuple):
    id: int
    start: int  # offsets in code points into the text given
    end: int


class Tokenizer:
    def __init__(self, vocab: list[tuple[str, float]]):
        self.vocab = vocab
        self.ids = {piece: i for i, (piece, _) in enumerate(vocab) if i > UNK}
        self.scores = [score for _, score in vocab]
        self.longest = max(map(len, self.ids))
        self.unknown = min(self.scores) - 10.0
        self._chunk = lru_cache(maxsize=200_000)(self._split)

    @classmethod
    def load(cls, path: Path) -> "Tokenizer":
        return cls([(piece, score) for piece, score in json.loads(Path(path).read_text("utf-8"))])

    def _split(self, chunk: str) -> tuple[tuple[int, int, int], ...]:
        """Best segmentation of one space-free run, as (id, start, end) within it."""
        text, source = MARK, [0]
        for index, char in enumerate(chunk):
            for piece in unicodedata.normalize("NFKC", char):
                if not piece.isspace():
                    text += piece
                    source.append(index)
        size = len(text)
        best = [float("-inf")] * (size + 1)
        back: list[tuple[int, int]] = [(0, UNK)] * (size + 1)
        best[0] = 0.0
        for i in range(size):
            single = False
            for j in range(i + 1, min(size, i + self.longest) + 1):
                found = self.ids.get(text[i:j])
                if found is None:
                    continue
                single = single or j == i + 1
                score = best[i] + self.scores[found]
                if score > best[j]:
                    best[j], back[j] = score, (i, found)
            if not single and best[i] + self.unknown > best[i + 1]:
                best[i + 1], back[i + 1] = best[i] + self.unknown, (i, UNK)
        pieces, at = [], size
        while at:
            start, found = back[at]
            pieces.append((found, start, at))
            at = start
        out: list[tuple[int, int, int]] = []
        for found, i, j in reversed(pieces):
            begin = source[i] if i else 0
            end = source[j - 1] + 1 if j > 1 else 0
            if found == UNK and out and out[-1][0] == UNK:
                out[-1] = (UNK, out[-1][1], end)
            else:
                out.append((found, begin, end))
        return tuple(out)

    def encode(self, text: str) -> list[Token]:
        return [
            Token(found, match.start() + start, match.start() + end)
            for match in CHUNK.finditer(text)
            for found, start, end in self._chunk(match.group())
        ]
