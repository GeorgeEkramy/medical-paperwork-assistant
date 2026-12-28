from typing import NamedTuple


class Doc(NamedTuple):
    text: str
    spans: list[tuple[int, int, str]]  # (start, end, label), offsets in code points
    free: frozenset[str]  # labels this source does not mark, so predicting them is not an error
    language: str
    source: str
