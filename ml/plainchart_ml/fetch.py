"""Download the public datasets, at pinned versions, into data/raw. See data/README.md.

python -m plainchart_ml.fetch --raw data/raw
"""

import argparse
import shutil
import urllib.request
from pathlib import Path

HUB = "https://huggingface.co/datasets/{}/resolve/{}/{}"
NEMOTRON = ("nvidia/Nemotron-PII", "b70ffaf5ff39e079776134c5bf4381f00a9fd1ed")
OPENPII = ("ai4privacy/pii-masking-openpii-1.5m", "a785eb528e28be2693c3718a27e066970de5dadb")
SHIELD = ("auren-research/pii-shield", "79515ec42b7ed79f6ce07abe92759a7e3da41c6b")
SHIELD_ROWS = 40_000
TAIWAN = (
    "https://raw.githubusercontent.com/fireman333/tw-synthetic-clinical-notes-phi/"
    "b4e15c97ac2210a8f9a144535271f88e6b8b4954/data/{}.jsonl"
)

# (where to put it, address, byte range or none). The large file is read in two places only.
FILES: list[tuple[str, str, str | None]] = [
    *(
        (
            f"nemotron/{part}-00000-of-00001.parquet",
            HUB.format(*NEMOTRON, f"data/{part}-00000-of-00001.parquet"),
            None,
        )
        for part in ("train", "test")
    ),
    ("openpii1m5/head.jsonl", HUB.format(*OPENPII, "data/train.jsonl"), "0-90000000"),
    ("openpii1m5/middle.jsonl", HUB.format(*OPENPII, "data/train.jsonl"), "2200000000-2420000000"),
    *(
        (f"tw-notes/data/{split}.jsonl", TAIWAN.format(split), None)
        for split in ("train", "validation", "test")
    ),
]


def download(target: Path, url: str, span: str | None) -> None:
    request = urllib.request.Request(url, headers={"Range": f"bytes={span}"} if span else {})  # noqa: S310
    part = target.with_suffix(target.suffix + ".part")
    with urllib.request.urlopen(request, timeout=120) as response, part.open("wb") as out:  # noqa: S310  # nosec B310
        if span and response.status != 206:
            raise RuntimeError(f"the server ignored the byte range for {url}")
        shutil.copyfileobj(response, out, 1 << 20)
    part.replace(target)


def arabic(target: Path) -> None:
    """The first rows of the Arabic file, without downloading all of it."""
    import pyarrow as pa
    import pyarrow.parquet as pq
    from huggingface_hub import HfFileSystem

    repo, revision = SHIELD
    with HfFileSystem().open(f"datasets/{repo}@{revision}/auren_privacy_ar.parquet", "rb") as handle:
        file = pq.ParquetFile(handle)
        tables, rows = [], 0
        for group in range(file.num_row_groups):
            tables.append(file.read_row_group(group))
            rows += tables[-1].num_rows
            if rows >= SHIELD_ROWS:
                break
    pq.write_table(pa.concat_tables(tables).slice(0, SHIELD_ROWS), target)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raw", type=Path, default=Path("data/raw"))
    raw = parser.parse_args().raw
    wanted = [(raw / name, lambda t, u=url, s=span: download(t, u, s)) for name, url, span in FILES]
    for target, get in [*wanted, (raw / "piishield/ar-head.parquet", arabic)]:
        if target.exists():
            print("kept", target)
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        print("downloading", target, flush=True)
        get(target)


if __name__ == "__main__":
    main()
