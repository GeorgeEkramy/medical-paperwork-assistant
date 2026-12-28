"""Request and response contracts. Unknown fields and non-finite numbers are rejected."""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from plainchart_ml.labels import LABELS

from ..domain.entities import KINDS, Role


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


Username = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_.\-]{3,32}$")]
Password = Annotated[str, StringConstraints(min_length=12, max_length=128)]
Code = Annotated[str, StringConstraints(pattern=r"^\d{6}$")]  # from an authenticator app


class LoginRequest(Strict):
    username: Username
    password: Annotated[str, StringConstraints(min_length=1, max_length=128)]
    code: Code | None = None


OldPassword = Annotated[str, StringConstraints(min_length=1, max_length=128)]


class RegisterRequest(Strict):
    username: Username
    password: Password


class ResetRequest(Strict):
    username: Username
    recovery_code: Annotated[str, StringConstraints(min_length=1, max_length=64)]
    new_password: Password


class PasswordChange(Strict):
    current_password: OldPassword
    new_password: Password


class PasswordConfirm(Strict):
    password: OldPassword


class CodeConfirm(Strict):
    code: Code


class PasswordAndCode(Strict):
    password: OldPassword
    code: Code


class NewApiKey(Strict):
    name: str = Field(min_length=1, max_length=40, pattern=r"^[^\x00-\x1f<>]+$")
    password: str = Field(min_length=1, max_length=128)


class ApiKeyView(BaseModel):
    id: int
    name: str
    prefix: str
    created_at: datetime
    last_used_at: datetime | None


class ApiKeyCreated(ApiKeyView):
    key: str


class TwoStepStatus(BaseModel):
    enabled: bool


class TwoStepSetup(BaseModel):
    secret: str  # to type into the app when its camera cannot be used
    uri: str
    qr: str  # the same address as a picture, in a data: URL


class RecoveryCodeResponse(BaseModel):
    recovery_code: str


class SessionResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"  # noqa: S105
    expires_in: int
    username: str
    role: Role
    recovery_code: str | None = None  # shown once, when an account is made or reset


class UserCreate(Strict):
    username: Username
    password: Password
    role: Role = Role.MEMBER


class UserState(Strict):
    active: bool


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    username: str
    role: Role
    active: bool


class AuditResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    at: datetime
    actor: str
    action: str
    detail: str
    ip: str


MOST_CHARS = 20_000  # about ten pages
Text = Annotated[str, StringConstraints(min_length=1, max_length=MOST_CHARS)]
Country = Annotated[str, StringConstraints(pattern=r"^[A-Z]{2}$")]
Title = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80, pattern=r"^[^\x00-\x1f<>]+$")
]


class DeidOptions(Strict):
    country: Country | None = None
    style: Literal["label", "mask", "surrogate"] = "label"
    strictness: Literal["balanced", "strict"] = "balanced"
    keep: list[Literal[LABELS[1:]]] = Field(default_factory=list, max_length=len(LABELS))
    subject: str = Field("", max_length=64)  # the caller's own name for a patient, for consistent stand-ins


class DeidRequest(DeidOptions):
    text: Text


class BatchRequest(DeidOptions):
    texts: list[Text] = Field(min_length=1, max_length=20)


class SpanView(BaseModel):
    start: int  # in Unicode code points
    end: int
    label: str
    score: float


class DeidResult(BaseModel):
    text: str
    spans: list[SpanView]
    counts: dict[str, int]


class BatchResult(BaseModel):
    results: list[DeidResult]


class DocumentIn(Strict):
    title: Title
    kind: Literal[KINDS]
    text: Text
    confirmed: bool = False  # save even though something still looks identifying


class DocumentSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    kind: str
    created_at: datetime


class DocumentView(DocumentSummary):
    text: str


class DocumentPage(BaseModel):
    items: list[DocumentSummary]
    total: int
