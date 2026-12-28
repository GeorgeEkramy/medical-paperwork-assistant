import re
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.domain.entities import Document
from app.infrastructure.repositories import SqlDocumentRepository
from app.main import create_app
from plainchart_ml.decode import Span

ARTIFACTS = Path(__file__).parents[2] / "artifacts"  # the model that ships


class FakeFinder:
    """Stands in for the model: fast, and the same answer every time. It knows two names."""

    meta = {"thresholds": {"balanced": 0.5, "strict": 0.1}, "recall": 0.9}

    def find(self, text, threshold):
        names = ("John Smith", "Mona Ali") + (("Smith",) if threshold < 0.3 else ())
        out = []
        for name in names:
            for match in re.finditer(re.escape(name), text):
                if not any(match.start() < s.end and s.start < match.end() for s in out):
                    out.append(Span(match.start(), match.end(), "NAME", 0.99))
        return sorted(out)


def fake_model(client):
    client.app.state.models = {"deid": FakeFinder()}
    return client


ADMIN_PASSWORD = "correct-horse-battery-staple"
ANALYST_PASSWORD = "another-long-passphrase"
CSRF = {"X-Requested-With": "plainchart"}
TEST_KEY = "k" * 48  # signs the tokens of the tests only


@pytest.fixture
def settings(tmp_path):
    return Settings(
        _env_file=None,
        environment="test",
        database_url=f"sqlite:///{tmp_path / 'test.db'}",
        artifacts_dir=str(ARTIFACTS),
        jwt_secret=TEST_KEY,
        admin_password=ADMIN_PASSWORD,
        limit_login="50/minute",
    )


@pytest.fixture
def client(settings):
    with TestClient(create_app(settings)) as test_client:
        yield fake_model(test_client)


def add_document(
    client, owner: str, title: str = "Note", text: str = "Seen today.", kind: str = "note"
) -> int:
    """A kept document, as the save route would store it."""
    state = client.app.state
    with state.sessions() as session:
        return SqlDocumentRepository(session, state.secrets, owner).add(Document(title, kind, text, owner)).id


def login(client, username="admin", password=ADMIN_PASSWORD) -> dict:
    response = client.post("/api/v1/auth/login", json={"username": username, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.fixture
def admin(client):
    return login(client)


@pytest.fixture
def analyst(client, admin):
    body = {"username": "member", "password": ANALYST_PASSWORD, "role": "member"}
    assert client.post("/api/v1/users", json=body, headers=admin).status_code == 201
    return login(client, "member", ANALYST_PASSWORD)
