import pytest
from httpx import ASGITransport, AsyncClient, Response

from main import app

pytestmark = pytest.mark.anyio


async def me(token: str = "", path: str = "/me") -> Response:
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        return await client.get(path, headers={"Authorization": token} if token else {})


@pytest.mark.parametrize("token", ["", "Basic invalid", "Bearer", "Bearer bad token"])
async def test_invalid_header(token: str) -> None:
    response = await me(token)
    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"
    assert response.headers["cache-control"] == "no-store"
    assert response.json() == {"detail": "Authentication required"}


@pytest.fixture
def provider(monkeypatch: pytest.MonkeyPatch) -> None:
    import httpx

    monkeypatch.setenv("SUPABASE_URL", "http://auth.test")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "test-key")

    async def reply(request: httpx.Request) -> Response:
        assert str(request.url) == "http://auth.test/auth/v1/user"
        assert request.headers["apikey"] == "test-key"
        token = request.headers["authorization"]
        if token == "Bearer alice":
            return Response(
                200,
                json={
                    "id": "b52a679d-0920-4608-91ba-bb8956ae3160",
                    "email": "alice@example.test",
                    "extra": "private",
                },
            )
        if token == "Bearer outage":
            raise httpx.ReadTimeout("unavailable")
        if token == "Bearer failure":
            return Response(500)
        if token == "Bearer bad-body":
            return Response(200, json={})
        return Response(403, json={"error": "expired"})

    monkeypatch.setattr(
        "auth.auth_client", lambda: AsyncClient(transport=httpx.MockTransport(reply))
    )


async def test_verified_identity_only(provider: None) -> None:
    response = await me("Bearer alice", "/me?user_id=bob")
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    assert response.json() == {
        "id": "b52a679d-0920-4608-91ba-bb8956ae3160",
        "email": "alice@example.test",
    }


async def test_rejected_token(provider: None) -> None:
    response = await me("Bearer expired")
    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"
    assert response.json() == {"detail": "Authentication required"}


@pytest.mark.parametrize("token", ["outage", "failure", "bad-body"])
async def test_unavailable(provider: None, token: str) -> None:
    response = await me(f"Bearer {token}")
    assert response.status_code == 503
    assert response.headers["cache-control"] == "no-store"
    assert response.json() == {"detail": "Verification unavailable"}


async def test_browser_preflight() -> None:
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        response = await client.options(
            "/me",
            headers={
                "Origin": "http://localhost:3000",
                "Access-Control-Request-Method": "GET",
                "Access-Control-Request-Headers": "authorization",
            },
        )
    assert response.status_code == 200
    assert "authorization" in response.headers["access-control-allow-headers"].lower()


async def test_no_auth_configuration(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    response = await me("Bearer test")
    assert response.status_code == 503
    assert response.headers["cache-control"] == "no-store"


async def test_only_me_requires_bearer() -> None:
    paths = app.openapi()["paths"]
    assert "security" not in paths["/health"]["get"]
    assert paths["/me"]["get"]["security"] == [{"HTTPBearer": []}]
    assert set(paths["/me"]["get"]["responses"]) == {"200", "401", "503"}
