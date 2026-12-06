import logging
import os
from dataclasses import dataclass
from functools import lru_cache

import httpx
from clerk_backend_api import Clerk
from clerk_backend_api.security import AuthenticateRequestOptions
from fastapi import HTTPException, Request, status
from starlette.concurrency import run_in_threadpool

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class AuthenticatedUser:
    subject: str


def _csv_setting(name: str) -> list[str]:
    return [value.strip() for value in os.getenv(name, "").split(",") if value.strip()]


@lru_cache(maxsize=1)
def _clerk_client(secret_key: str) -> Clerk:
    return Clerk(bearer_auth=secret_key)


async def require_authenticated_user(request: Request) -> AuthenticatedUser:
    secret_key = os.getenv("CLERK_SECRET_KEY", "").strip()
    issuer = os.getenv("CLERK_ISSUER", "").strip()
    authorized_parties = _csv_setting("CLERK_AUTHORIZED_PARTIES")
    audience = _csv_setting("CLERK_AUDIENCE")

    if not secret_key or not issuer or not authorized_parties:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Clerk authentication is not configured",
        )

    authorization = request.headers.get("authorization", "")
    if not authorization.lower().startswith("bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Bearer token required",
            headers={"WWW-Authenticate": "Bearer"},
        )

    headers = {"Authorization": authorization}
    origin = request.headers.get("origin")
    if origin:
        headers["Origin"] = origin

    clerk_request = httpx.Request(
        method=request.method,
        url=str(request.url),
        headers=headers,
    )
    options = AuthenticateRequestOptions(
        secret_key=secret_key,
        authorized_parties=authorized_parties,
        audience=audience or None,
        accepts_token=["session_token"],
    )

    try:
        request_state = await run_in_threadpool(
            _clerk_client(secret_key).authenticate_request,
            clerk_request,
            options,
        )
    except (httpx.HTTPError, OSError, TimeoutError):
        logger.exception("Clerk token verification service is unavailable")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Clerk token verification is unavailable",
        )

    payload = request_state.payload or {}
    subject = payload.get("sub")
    if (
        not request_state.is_signed_in
        or payload.get("iss") != issuer
        or not isinstance(subject, str)
        or not subject.strip()
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired Clerk session",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return AuthenticatedUser(subject=subject)
