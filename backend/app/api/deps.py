"""Composition root for each request: the only place concrete classes are chosen."""

from collections.abc import Iterator
from typing import Annotated

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from ..core.errors import AuthenticationError, PermissionDeniedError, RateLimitedError, UnavailableError
from ..core.security import API_KEY_PREFIX
from ..domain.entities import DEMO_USERNAME, Principal, Role
from ..infrastructure.repositories import (
    SqlAccountStore,
    SqlApiKeyStore,
    SqlAuditLog,
    SqlDocumentRepository,
    SqlRefreshTokenStore,
    SqlSecondFactorStore,
    SqlUserRepository,
)
from ..services.account import AccountService
from ..services.api_keys import ApiKeyService
from ..services.auth import AuthService
from ..services.deid import DeidService
from ..services.documents import DocumentService
from ..services.second_factor import SecondFactorService

_bearer = HTTPBearer(auto_error=False)

# Routes marked with this also take an API key. Everything else needs a signed-in person.
MACHINE = {"x-api-key-allowed": True}


def get_session(request: Request) -> Iterator[Session]:
    with request.app.state.sessions() as session:
        yield session


DbSession = Annotated[Session, Depends(get_session)]


def client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def second_factor_service(request: Request, session: DbSession) -> SecondFactorService:
    state = request.app.state
    return SecondFactorService(
        SqlSecondFactorStore(session),
        state.secrets,
        state.limiter,
        SqlAuditLog(session),
        state.settings.limit_second_factor,
    )


Second = Annotated[SecondFactorService, Depends(second_factor_service)]


def api_key_service(request: Request, session: DbSession) -> ApiKeyService:
    return ApiKeyService(
        SqlApiKeyStore(session), SqlUserRepository(session), request.app.state.secrets, SqlAuditLog(session)
    )


Keys = Annotated[ApiKeyService, Depends(api_key_service)]


def auth_service(request: Request, session: DbSession, second: Second) -> AuthService:
    state = request.app.state
    return AuthService(
        SqlUserRepository(session),
        SqlRefreshTokenStore(session),
        state.hasher,
        state.tokens,
        SqlAuditLog(session),
        second,
        state.settings.refresh_token_days,
    )


def account_service(
    request: Request,
    session: DbSession,
    auth: Annotated[AuthService, Depends(auth_service)],
    second: Second,
    keys: Keys,
) -> AccountService:
    state = request.app.state
    return AccountService(
        SqlUserRepository(session),
        SqlAccountStore(session),
        SqlRefreshTokenStore(session),
        state.hasher,
        auth,
        SqlAuditLog(session),
        second,
        SqlSecondFactorStore(session),
        keys,
        SqlApiKeyStore(session),
        reserved={state.settings.admin_username},
    )


def current_user(
    request: Request,
    session: DbSession,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> Principal:
    if not credentials:
        raise AuthenticationError("Please sign in to continue.", {"WWW-Authenticate": "Bearer"})
    if credentials.credentials.startswith(API_KEY_PREFIX):
        if not (request.scope["route"].openapi_extra or {}).get("x-api-key-allowed"):
            raise PermissionDeniedError("An API key can only hide details in text. Sign in to do this.")
        return api_key_service(request, session).authenticate(credentials.credentials)
    caller = request.app.state.tokens.verify(credentials.credentials)
    # A token outlives its account by minutes: a deleted or disabled account must not keep working.
    user = SqlUserRepository(session).get(caller.id)
    if not user or not user.active or user.username != caller.username:
        raise AuthenticationError("Your session has ended. Please sign in again.")
    return caller


User = Annotated[Principal, Depends(current_user)]


def require_own_account(user: User) -> None:
    """Every demo visitor sees the same account: what one saved, the next would read."""
    if user.username == DEMO_USERNAME:
        raise PermissionDeniedError(
            "The demo is shared, so nothing can be saved in it. Create your own account to keep your results."
        )


OwnAccount = Depends(require_own_account)


def installed(name: str):
    """The loaded model called ``name``."""

    def dependency(request: Request):
        if name not in request.app.state.models:
            raise UnavailableError("This check is not installed on this server.")
        return request.app.state.models[name]

    return Depends(dependency)


def deid_service(request: Request, model: Annotated[object, installed("deid")]) -> DeidService:
    return DeidService(model, request.app.state.secrets)


Deid = Annotated[DeidService, Depends(deid_service)]


def document_service(request: Request, session: DbSession, user: User, deid: Deid) -> DocumentService:
    # A kept document belongs to the person who saved it: nobody else reads it, administrators included.
    repository = SqlDocumentRepository(session, request.app.state.secrets, user.username)
    return DocumentService(repository, SqlAuditLog(session), user.username, deid)


Documents = Annotated[DocumentService, Depends(document_service)]


def require_admin(user: User) -> Principal:
    if user.role is not Role.ADMIN:
        raise PermissionDeniedError
    return user


Admin = Annotated[Principal, Depends(require_admin)]


def require_reader(user: User) -> Principal:
    """Who may read the admin screens: administrators, and demo visitors, who can change nothing."""
    if user.role is not Role.ADMIN and user.username != DEMO_USERNAME:
        raise PermissionDeniedError
    return user


Reader = Annotated[Principal, Depends(require_reader)]


def enforce_limit(request: Request, key: str, rule: str) -> None:
    if retry_after := request.app.state.limiter.check(key, rule):
        raise RateLimitedError(headers={"Retry-After": str(retry_after)})


def user_limit(setting: str):
    """Limit per authenticated user with the rule named by a ``Settings`` field."""

    def dependency(request: Request, user: User) -> None:
        enforce_limit(request, f"{setting}:{user.id}", getattr(request.app.state.settings, setting))

    return Depends(dependency)


def ip_limit(setting: str):
    def dependency(request: Request) -> None:
        rule = getattr(request.app.state.settings, setting)
        enforce_limit(request, f"{setting}:{client_ip(request)}", rule)

    return Depends(dependency)
