"""Plain data objects, independent of the web framework and the database."""

from dataclasses import dataclass, field
from datetime import datetime
from enum import StrEnum

DEMO_USERNAME = "demo-visitor"  # the shared account of the optional public demo

# What a saved document is. Only text with the identifying details already hidden is ever stored.
KINDS = ("note", "discharge", "prescription", "bill", "other")
MOST_DOCUMENTS = 200  # per account


class Role(StrEnum):
    MEMBER = "member"
    ADMIN = "admin"


@dataclass(frozen=True)
class User:
    id: int
    username: str
    password_hash: str
    role: Role
    active: bool = True


@dataclass(frozen=True)
class SecondFactor:
    """An authenticator app on an account. In use once a first code has confirmed it."""

    sealed_secret: str
    confirmed: bool = False
    last_step: int = 0  # the 30-second step of the last accepted code, which cannot be used again


@dataclass(frozen=True)
class ApiKey:
    """A key a program uses. Only its first characters are kept in the clear, to tell keys apart."""

    id: int
    name: str
    prefix: str
    created_at: datetime
    last_used_at: datetime | None = None


@dataclass(frozen=True)
class Principal:
    """The authenticated caller, as proven by the access token."""

    id: int
    username: str
    role: Role


@dataclass(frozen=True)
class Document:
    """A text somebody kept, with its identifying details already hidden."""

    title: str
    kind: str
    text: str
    created_by: str
    id: int | None = None
    created_at: datetime | None = None


@dataclass(frozen=True)
class AuditEvent:
    actor: str
    action: str
    detail: str = ""
    ip: str = ""
    at: datetime | None = None


@dataclass(frozen=True)
class Page[T]:
    items: list[T] = field(default_factory=list)
    total: int = 0
