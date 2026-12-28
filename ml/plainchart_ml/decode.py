"""From token probabilities to the pieces of text to hide. The browser does the same in decode.ts."""

import re
import unicodedata
from collections.abc import Sequence
from typing import NamedTuple

from .labels import LABELS
from .tokenizer import Token

WINDOW = 126  # tokens, leaving two places for the start and end marks
JOINERS = re.compile(r"[ \t\-./,:()+_@']{0,3}")
CJK = re.compile(r"[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]")
TRIM = " \t\r\n.,;:!?()[]{}<>\"'、。，：；（）"


class Span(NamedTuple):
    start: int
    end: int
    label: str
    score: float


def windows(text: str, tokens: Sequence[Token], size: int = WINDOW) -> list[tuple[int, int]]:
    """Cut a long document into (first, last+1) token ranges, at a line end where possible."""
    out, at = [], 0
    while at < len(tokens):
        stop = min(at + size, len(tokens))
        if stop < len(tokens):
            line = space = 0
            for i in range(at + size // 2, stop):
                between = text[tokens[i - 1].end : tokens[i].start]
                if "\n" in between:
                    line = i
                elif between:
                    space = i
            stop = line or space or stop
        out.append((at, stop))
        at = stop
    return out


def _wordy(char: str) -> bool:
    return unicodedata.category(char)[0] in "LNM" and not CJK.match(char)


def spans(
    text: str, tokens: Sequence[Token], probabilities: Sequence[Sequence[float]], threshold: float
) -> list[Span]:
    found: list[list] = []  # start, end, label, scores
    for token, row in zip(tokens, probabilities, strict=True):
        hidden = 1.0 - float(row[0])
        if token.end <= token.start or hidden <= threshold:
            continue
        label = LABELS[1 + max(range(len(LABELS) - 1), key=lambda i: row[i + 1])]
        last = found[-1] if found else None
        if last and last[2] == label and JOINERS.fullmatch(text[last[1] : token.start]):
            last[1] = token.end
            last[3].append(hidden)
        else:
            found.append([token.start, token.end, label, [hidden]])
    out: list[Span] = []
    for start, end, label, scores in found:
        while start > 0 and _wordy(text[start]) and _wordy(text[start - 1]):
            start -= 1
        while end < len(text) and _wordy(text[end - 1]) and _wordy(text[end]):
            end += 1
        while start < end and text[start] in TRIM:
            start += 1
        while end > start and text[end - 1] in TRIM:
            end -= 1
        if start < end:
            _add(out, Span(start, end, label, sum(scores) / len(scores)))
    return out


def _add(out: list[Span], new: Span) -> None:
    """Append a span that starts no earlier than the ones already there, joining any overlap."""
    while out and out[-1].end > new.start:
        other = out.pop()
        label = new.label if new.score >= other.score else other.label
        new = Span(min(new.start, other.start), max(new.end, other.end), label, max(new.score, other.score))
    out.append(new)


def merge(found: Sequence[Span]) -> list[Span]:
    """Spans from several finders as one ordered list without overlaps (the surer label wins)."""
    out: list[Span] = []
    for span in sorted(found):
        _add(out, span)
    return out
