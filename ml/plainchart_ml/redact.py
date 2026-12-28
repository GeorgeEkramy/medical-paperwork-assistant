"""Replace what was found: with its kind, with a black bar, or with a made-up stand-in.

Stand-ins come from a secret seed, so the same patient gets the same made-up name and the same
date shift in every document a hospital sends, without anything about them being stored.
"""

import datetime as dt
import hmac
import json
import re
import unicodedata
from functools import lru_cache
from hashlib import sha256
from pathlib import Path

from . import rules
from .decode import Span

STYLES = ("label", "mask", "surrogate")
NUMERIC = re.compile(r"^(\d{1,4})([/.\-])(\d{1,2})\2(\d{1,4})$")
CJK_DATE = re.compile(r"^(\d{4})(\s?年\s?)(\d{1,2})(\s?月\s?)(\d{1,2})(\s?日)$")


@lru_cache
def lists() -> dict:
    return json.loads((Path(__file__).parent / "surrogates.json").read_text("utf-8"))


def script(text: str) -> str:
    for char in text:
        name = unicodedata.name(char, "")
        for key, prefix in (
            ("arabic", "ARABIC"),
            ("cyrillic", "CYRILLIC"),
            ("devanagari", "DEVANAGARI"),
            ("han", "CJK"),
        ):
            if name.startswith(prefix):
                return key
    return "latin"


class Redactor:
    def __init__(self, seed: bytes, country: str | None = None):
        self.seed = seed
        self.order = rules.date_orders().get(country or "", "dmy")
        self.shift = dt.timedelta(
            days=(self._number("shift") % 300 + 30) * (1 if self._number("way") % 2 else -1)
        )

    def _number(self, *parts: str) -> int:
        return int.from_bytes(hmac.new(self.seed, "\x1f".join(parts).encode(), sha256).digest()[:8], "big")

    def _pick(self, choices: list[str], *parts: str) -> str:
        return choices[self._number(*parts) % len(choices)]

    def _name(self, value: str) -> str:
        """Word by word, so that "Smith" and "John Smith" stay the same person."""
        names = lists()[script(value)]
        if script(value) == "han":
            return self._pick(names["last"], "last", value[:1]) + self._pick(
                names["first"], "first", value[1:]
            )
        words = [w for w in re.split(r"[\s,]+", value) if w]
        out = []
        for i, word in enumerate(words):
            kind = "last" if i == len(words) - 1 else "first"
            out.append(self._pick(names[kind], "name", word.casefold()))
        return " ".join(out)

    def _scramble(self, value: str) -> str:
        """Another number or code of the same shape."""
        out = []
        for i, char in enumerate(value):
            n = self._number("char", value, str(i))
            if char.isdigit():
                out.append(str(n % 10))
            elif char.isalpha() and char.isascii():
                letter = chr(ord("A") + n % 26)
                out.append(letter if char.isupper() else letter.lower())
            else:
                out.append(char)
        return "".join(out)

    def _date(self, value: str) -> str:
        plain = value.translate(rules.DIGITS)
        try:
            if match := CJK_DATE.match(plain):
                year, a, month, b, day, c = match.groups()
                moved = dt.date(int(year), int(month), int(day)) + self.shift
                return f"{moved.year}{a}{moved.month}{b}{moved.day}{c}"
            if match := NUMERIC.match(plain):
                first, mark, second, third = match.groups()
                if len(first) == 4:
                    moved = dt.date(int(first), int(second), int(third)) + self.shift
                    return f"{moved.year}{mark}{moved.month:02}{mark}{moved.day:02}"
                year = int(third) + (0 if len(third) == 4 else 2000 if int(third) < 40 else 1900)
                day, month = int(first), int(second)
                american = (self.order == "mdy" and mark != ".") or month > 12
                if american:
                    day, month = month, day
                moved = dt.date(year, month, day) + self.shift
                left, right = (moved.month, moved.day) if american else (moved.day, moved.month)
                year_text = str(moved.year) if len(third) == 4 else f"{moved.year % 100:02}"
                return f"{left:02}{mark}{right:02}{mark}{year_text}"
        except (ValueError, OverflowError):
            pass
        return "[DATE]"  # written in words, or impossible: hide it rather than guess

    def stand_in(self, value: str, label: str) -> str:
        names = lists()[script(value)]
        key = value.casefold()
        if label == "NAME":
            return self._name(value)
        if label == "DATE":
            return self._date(value)
        if label == "AGE":
            digits = value.translate(rules.DIGITS)
            return "90+" if digits.isdigit() and int(digits) > 89 else value
        if label == "EMAIL":
            return f"person{self._number('email', key) % 10000}@example.org"
        if label == "WEB":
            return "https://example.org"
        if label in ("CITY", "ORG", "ADDRESS"):
            return self._pick(names[label.lower()], label, key)
        return self._scramble(value)

    def apply(self, text: str, spans: list[Span], style: str = "label") -> str:
        out, at = [], 0
        for span in spans:
            value = text[span.start : span.end]
            if style == "mask":
                new = "█" * len(value)
            elif style == "surrogate":
                new = self.stand_in(value, span.label)
            else:
                new = f"[{span.label}]"
            out += [text[at : span.start], new]
            at = span.end
        return "".join([*out, text[at:]])
