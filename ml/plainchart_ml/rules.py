"""Exact rules for the details that have a fixed shape: numbers, addresses of mail and web, dates.

The patterns live in rules.json and are read by the browser too (frontend/src/lib/deid/rules.ts).
They use only what both regular-expression engines understand. ``[\\p{L}]`` is written for the
browser and translated here.
"""

import json
import re
from functools import cache, lru_cache
from pathlib import Path

from .decode import Span

HERE = Path(__file__).parent
ZEROS = (0x0660, 0x06F0, 0x0966, 0xFF10)  # Arabic-Indic, Persian, Devanagari and full-width digits
DIGITS = {zero + i: str(i) for zero in ZEROS for i in range(10)}


@lru_cache
def table() -> dict:
    return json.loads((HERE / "rules.json").read_text("utf-8"))


@lru_cache
def date_orders() -> dict[str, str]:
    return json.loads((HERE / "countries.json").read_text("utf-8"))


@cache
def _compiled(pattern: str, flags: str) -> re.Pattern:
    return re.compile(pattern.replace("[\\p{L}]", "[^\\W\\d_]"), re.IGNORECASE if "i" in flags else 0)


def _digits(value: str) -> str:
    return "".join(c for c in value if c.isdigit())


def _luhn(value: str) -> bool:
    total = 0
    for i, digit in enumerate(reversed(_digits(value))):
        n = int(digit) * (1 + i % 2)
        total += n - 9 if n > 9 else n
    return total % 10 == 0


def _iban(value: str) -> bool:
    text = value.replace(" ", "")
    if not 15 <= len(text) <= 34:
        return False
    moved = text[4:] + text[:4]
    return int("".join(str(int(c, 36)) for c in moved)) % 97 == 1


def _egypt(value: str) -> bool:
    month, day, governorate = int(value[3:5]), int(value[5:7]), int(value[7:9])
    return 1 <= month <= 12 and 1 <= day <= 31 and (1 <= governorate <= 35 or governorate == 88)


def _nhs(value: str) -> bool:
    d = [int(c) for c in _digits(value)]
    check = 11 - sum(n * w for n, w in zip(d[:9], range(10, 1, -1), strict=True)) % 11
    return d[9] == (0 if check == 11 else check)


def _dni(value: str) -> bool:
    text = value.replace("-", "")
    number = text[:-1].replace("X", "0").replace("Y", "1").replace("Z", "2")
    return "TRWAGMYFPDXBNJZSQVHLCKE"[int(number) % 23] == text[-1]


def _cpf(value: str) -> bool:
    d = [int(c) for c in _digits(value)]
    for size in (9, 10):
        if (
            d[size]
            != sum(n * w for n, w in zip(d[:size], range(size + 1, 1, -1), strict=True)) * 10 % 11 % 10
        ):
            return False
    return len(set(d)) > 1


D5 = (
    "0123456789",
    "1234067895",
    "2340178956",
    "3401289567",
    "4012395678",
    "5987604321",
    "6598710432",
    "7659821043",
    "8765932104",
    "9876543210",
)
P8 = (
    "0123456789",
    "1576283094",
    "5803796142",
    "8916043527",
    "9453126870",
    "4286573901",
    "2793806415",
    "7046913258",
)


def _verhoeff(value: str) -> bool:
    state = 0
    for i, digit in enumerate(reversed(_digits(value))):
        state = int(D5[state][int(P8[i % 8][int(digit)])])
    return state == 0


def _cn(value: str) -> bool:
    total = sum(
        int(c) * w
        for c, w in zip(value[:17], (7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2), strict=True)
    )
    return "10X98765432"[total % 11] == value[17].upper()


def _bsn(value: str) -> bool:
    return sum(int(c) * w for c, w in zip(value, (9, 8, 7, 6, 5, 4, 3, 2, -1), strict=True)) % 11 == 0


def _pesel(value: str) -> bool:
    return sum(int(c) * w for c, w in zip(value, (1, 3, 7, 9, 1, 3, 7, 9, 1, 3, 1), strict=True)) % 10 == 0


def _turkey(value: str) -> bool:
    d = [int(c) for c in value]
    return d[9] == (sum(d[0:9:2]) * 7 - sum(d[1:8:2])) % 10 and d[10] == sum(d[:10]) % 10


CHECKS = {
    "iban": _iban,
    "card": lambda v: 13 <= len(_digits(v)) <= 19 and _digits(v)[0] in "23456" and _luhn(v),
    "luhn": _luhn,
    "eg": _egypt,
    "nhs": _nhs,
    "dni": _dni,
    "cpf": _cpf,
    "verhoeff": _verhoeff,
    "cn": _cn,
    "bsn": _bsn,
    "pesel": _pesel,
    "tr": _turkey,
}


def find(text: str, country: str | None = None) -> list[Span]:
    """Details matched by shape. A country adds its own identity and phone numbers."""
    plain = text.translate(DIGITS)  # one character for one, so positions stay the same
    patterns = table()["countries"].get(country or "", []) + table()["general"]
    out: list[Span] = []
    for rule in patterns:
        group, check = rule.get("group", 0), CHECKS.get(rule.get("check", ""))
        for match in _compiled(rule["re"], rule.get("flags", "")).finditer(plain):
            start, end = match.span(group)
            if start < 0 or (check and not check(match.group(group))):
                continue
            if not any(start < s.end and s.start < end for s in out):
                out.append(Span(start, end, rule["label"], 1.0))
    return sorted(out)
