"""The trained model, loaded once at start-up. A server without one says so on the routes that need it."""

from pathlib import Path

from plainchart_ml.model import Finder


def load_all(folder: Path) -> dict[str, object]:
    found = folder / "deid"
    return {"deid": Finder(found)} if (found / "model.onnx").is_file() else {}
