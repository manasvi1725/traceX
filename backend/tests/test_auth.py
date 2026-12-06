import asyncio
import os
import unittest
from unittest.mock import patch

from fastapi import HTTPException, Request

from backend.services import auth


class FakeRequestState:
    def __init__(self, is_signed_in: bool, payload: dict[str, str]) -> None:
        self.is_signed_in = is_signed_in
        self.payload = payload


class FakeClerkClient:
    def __init__(self, request_state: FakeRequestState) -> None:
        self.request_state = request_state
        self.request = None
        self.options = None

    def authenticate_request(self, request, options):
        self.request = request
        self.options = options
        return self.request_state


def build_request(authorization: str | None = "Bearer test-token") -> Request:
    headers = [(b"origin", b"http://localhost:5173")]
    if authorization:
        headers.append((b"authorization", authorization.encode()))
    return Request(
        {
            "type": "http",
            "asgi": {"version": "3.0"},
            "http_version": "1.1",
            "method": "GET",
            "scheme": "http",
            "path": "/api/v1/cases/case-1/metadata",
            "raw_path": b"/api/v1/cases/case-1/metadata",
            "query_string": b"",
            "headers": headers,
            "server": ("testserver", 80),
            "client": ("testclient", 50000),
        }
    )


class ClerkAuthenticationTests(unittest.TestCase):
    def setUp(self) -> None:
        self.environment = patch.dict(
            os.environ,
            {
                "CLERK_SECRET_KEY": "sk_test_placeholder",
                "CLERK_ISSUER": "https://tracex.clerk.accounts.dev",
                "CLERK_AUTHORIZED_PARTIES": "http://localhost:5173",
                "CLERK_AUDIENCE": "tracex-api",
            },
            clear=False,
        )
        self.environment.start()

    def tearDown(self) -> None:
        self.environment.stop()

    def test_requires_bearer_token(self) -> None:
        with self.assertRaises(HTTPException) as raised:
            asyncio.run(auth.require_authenticated_user(build_request(None)))
        self.assertEqual(raised.exception.status_code, 401)

    def test_missing_clerk_configuration_fails_closed(self) -> None:
        with patch.dict(os.environ, {"CLERK_ISSUER": ""}):
            with self.assertRaises(HTTPException) as raised:
                asyncio.run(auth.require_authenticated_user(build_request()))
        self.assertEqual(raised.exception.status_code, 503)

    def test_accepts_verified_subject_and_enforces_configured_claims(self) -> None:
        client = FakeClerkClient(
            FakeRequestState(
                True,
                {
                    "iss": "https://tracex.clerk.accounts.dev",
                    "sub": "user_123",
                },
            )
        )
        with patch("backend.services.auth._clerk_client", return_value=client):
            result = asyncio.run(auth.require_authenticated_user(build_request()))

        self.assertEqual(result.subject, "user_123")
        self.assertEqual(client.options.authorized_parties, ["http://localhost:5173"])
        self.assertEqual(client.options.audience, ["tracex-api"])
        self.assertEqual(client.options.accepts_token, ["session_token"])

    def test_rejects_wrong_issuer(self) -> None:
        client = FakeClerkClient(
            FakeRequestState(True, {"iss": "https://wrong.example", "sub": "user_123"})
        )
        with patch("backend.services.auth._clerk_client", return_value=client):
            with self.assertRaises(HTTPException) as raised:
                asyncio.run(auth.require_authenticated_user(build_request()))
        self.assertEqual(raised.exception.status_code, 401)

    def test_rejects_unsigned_session(self) -> None:
        client = FakeClerkClient(
            FakeRequestState(
                False,
                {
                    "iss": "https://tracex.clerk.accounts.dev",
                    "sub": "user_123",
                },
            )
        )
        with patch("backend.services.auth._clerk_client", return_value=client):
            with self.assertRaises(HTTPException) as raised:
                asyncio.run(auth.require_authenticated_user(build_request()))
        self.assertEqual(raised.exception.status_code, 401)


if __name__ == "__main__":
    unittest.main()
