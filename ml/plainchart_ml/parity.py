"""The same inputs, run through Python, written down for the browser's tests to match.

python -m plainchart_ml.parity   # after changing the tokenizer, decoding, rules or vocabulary
"""

import json
from pathlib import Path

from . import rules
from .decode import spans, windows
from .labels import LABELS
from .tokenizer import Tokenizer

ROOT = Path(__file__).parents[2]
FIXTURE = ROOT / "frontend/src/test/parity.json"
VOCAB = ROOT / "artifacts/deid/vocab.json"

TEXTS = [
    ("US", "Patient: John O'Neill-Smith, DOB 03/04/1961, MRN: A-4471902. SSN 219-09-9999, (555) 123-4567."),
    ("EG", "المريض أحمد محمد السيد، الرقم القومي ٢٩٨٠٥١٢٠١٠١٢٣٤، موبايل 01012345678، بتاريخ 12 مارس 2024."),
    ("DE", "Herr Jürgen Müller, geb. 4. März 1958, wohnt Hauptstraße 5, 80331 München.\nRR 120/80."),
    ("ES", "La Sra. María José García (DNI 12345678Z) ingresó el 3 de abril de 2023 en el Hospital La Paz."),
    ("FR", "M. Étienne Lefèvre, né le 12 février 1970, joignable au 06 12 34 56 78."),
    ("IN", "मरीज़ का नाम: प्रिया शर्मा, आधार 2341 2341 2346, फ़ोन +91 98765 43210।"),
    ("IT", "Il sig. Giuseppe D'Angelo, codice fiscale RSSMRA85T10A562S, e-mail g.dangelo@example.it"),
    ("BR", "Paciente João da Conceição, CPF 529.982.247-25, internado em 05/06/2024."),
    ("RU", "Пациентка Ольга Николаевна Кузнецова, СНИЛС 112-233-445 95, тел. 8 912 345-67-89."),
    ("CN", "患者王小明，身份证号11010519491231002X，于2024年3月5日在北京协和医院入院。联系电话13812345678。"),
    (
        "GB",
        "NHS 943 476 5919 — seen 😀 by Dr Zoë Brontë at ｗｗｗ.example.org; fax ０２０ ７９４６ ０９５８.",
    ),
    (
        None,
        "  spaced \t out\n\n\ntext with a-very-long-unbroken-token-ABCDEF0123456789 "
        "and IBAN GB82 WEST 1234 5698 7654 32 ",
    ),
    ("US", "Long note. " + "Mr Alan Turing was reviewed today and remains stable on the ward. " * 20),
]


def fake_probabilities(ids: list[int]) -> list[list[float]]:
    """Not the model: any fixed rule will do to compare the decoding."""
    out = []
    for i in ids:
        hidden = (i * 7919 % 100) / 100
        row = [1 - hidden] + [hidden / 20] * (len(LABELS) - 1)
        row[1 + i % (len(LABELS) - 1)] += hidden / 2
        out.append(row)
    return out


def build() -> list[dict]:
    tokenizer = Tokenizer.load(VOCAB)
    out = []
    for country, text in TEXTS:
        tokens = tokenizer.encode(text)
        found = spans(text, tokens, fake_probabilities([t.id for t in tokens]), 0.55)
        # The browser counts in UTF-16 for the rules, Python in code points.
        units = [len(text[:i].encode("utf-16-le")) // 2 for i in range(len(text) + 1)]
        out.append(
            {
                "country": country,
                "text": text,
                "tokens": [list(t) for t in tokens],
                "windows": [list(w) for w in windows(text, tokens, 40)],
                "decoded": [[s.start, s.end, s.label] for s in found],
                "rules": [[units[s.start], units[s.end], s.label] for s in rules.find(text, country)],
            }
        )
    return out


if __name__ == "__main__":
    FIXTURE.write_text(
        json.dumps(build(), ensure_ascii=False, separators=(",", ":")) + "\n", "utf-8", newline="\n"
    )
    print("wrote", FIXTURE)
