import json

import pytest

from plainchart_ml import parity


@pytest.mark.skipif(not parity.VOCAB.is_file(), reason="the model has not been trained yet")
def test_the_browser_fixture_matches_what_python_does_now():
    assert json.loads(parity.FIXTURE.read_text("utf-8")) == json.loads(json.dumps(parity.build())), (
        "run: python -m plainchart_ml.parity"
    )
