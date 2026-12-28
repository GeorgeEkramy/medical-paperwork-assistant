"""Resumed training and separate test sets rely on the generated text being the same in every run."""

import os
import subprocess
import sys
from pathlib import Path

import pytest

pytest.importorskip("faker")  # the generator needs the training libraries

CODE = (
    "import hashlib; from plainchart_ml import synth; "
    "text = repr([(d.text, d.spans) for code in synth.LOCALES for d in synth.documents(code, 60, 7)]); "
    "print(hashlib.sha256(text.encode()).hexdigest())"
)


def checksum(hash_seed: str) -> str:
    """Of text made in a new interpreter, whose sets come in the order this seed gives."""
    env = {**os.environ, "PYTHONHASHSEED": hash_seed, "PYTHONPATH": str(Path(__file__).parents[1])}
    done = subprocess.run([sys.executable, "-c", CODE], env=env, capture_output=True, text=True, check=True)  # noqa: S603
    return done.stdout


def test_generated_text_is_the_same_in_every_run():
    assert checksum("1") == checksum("2")
