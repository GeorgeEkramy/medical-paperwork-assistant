import json

import pytest

from plainchart_ml.model import Finder


def test_a_changed_model_file_is_refused(tmp_path):
    (tmp_path / "model.onnx").write_bytes(b"not what training wrote")
    (tmp_path / "vocab.json").write_text("[]")
    sums = {"model.onnx": "0" * 64, "vocab.json": "0" * 64}
    (tmp_path / "meta.json").write_text(json.dumps({"sha256": sums}))
    with pytest.raises(ValueError, match="not the file training wrote"):
        Finder(tmp_path)
