"""Create tables and the first administrator. Safe to run repeatedly and concurrently.

``python -m app.bootstrap`` runs it once before the web workers start.
"""

import logging
import secrets

from sqlalchemy.exc import DBAPIError, IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from .core.config import Settings, get_settings
from .core.security import Argon2Hasher, SecretBox
from .domain.entities import DEMO_USERNAME, Document, Role
from .domain.ports import PasswordHasher
from .examples import EXAMPLES
from .infrastructure.db import build_sessions, create_schema
from .infrastructure.repositories import SqlDocumentRepository, SqlUserRepository

logger = logging.getLogger(__name__)


def add_examples(session: Session, box: SecretBox) -> None:
    """Made-up documents, so that a demo visitor sees what a kept one looks like."""
    documents = SqlDocumentRepository(session, box, DEMO_USERNAME)
    if documents.search(0, 1).total:
        return
    for title, kind, text in EXAMPLES:
        documents.add(Document(title, kind, text, DEMO_USERNAME))


def run(settings: Settings, sessions: sessionmaker, hasher: PasswordHasher) -> None:
    try:
        create_schema(sessions)
    except DBAPIError:  # which subclass depends on how far the other worker had got
        create_schema(sessions)  # another worker created a table first
    password = settings.admin_password.get_secret_value()
    with sessions() as session:
        users = SqlUserRepository(session)

        def ensure(username: str, secret: str, role: Role) -> bool:
            """True only for the one caller that created the account."""
            if users.get_by_username(username):
                return False
            try:
                users.add(username, hasher.hash(secret), role)
            except IntegrityError:
                session.rollback()
                return False
            return True

        if settings.demo:  # nobody is told this password: visitors enter without one
            # Several instances can start at once on an empty database. The unique username lets exactly one
            # create the demo account, and only that one adds the examples.
            # ponytail: a start that dies half-way leaves a short list; delete the demo account to refill it.
            created = ensure(DEMO_USERNAME, secrets.token_urlsafe(32), Role.MEMBER)
            if created:
                add_examples(session, SecretBox(settings.jwt_secret.get_secret_value()))
        if len(password) >= 12:
            ensure(settings.admin_username, password, Role.ADMIN)
        elif not users.get_by_username(settings.admin_username):
            logger.warning("no administrator created: set PLAINCHART_ADMIN_PASSWORD (12+ characters)")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    config = get_settings()
    run(config, build_sessions(config.database_url), Argon2Hasher())
