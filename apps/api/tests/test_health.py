import pytest
from httpx import ASGITransport, AsyncClient

from main import app


@pytest.mark.anyio
async def test_health() -> None:
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        response = await client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_health_schema() -> None:
    schema = app.openapi()
    success = schema["paths"]["/health"]["get"]["responses"]["200"]
    body = success["content"]["application/json"]["schema"]
    assert body["$ref"] == "#/components/schemas/Health"
    health = schema["components"]["schemas"]["Health"]
    assert health["required"] == ["status"]
    assert health["properties"]["status"]["const"] == "ok"
    assert health["additionalProperties"] is False


@pytest.mark.anyio
@pytest.mark.parametrize(
    ("origin", "allowed"),
    [
        ("http://localhost:3000", True),
        ("http://127.0.0.1:3000", True),
        ("http://unrelated.example:3000", False),
    ],
)
async def test_browser_access(origin: str, allowed: bool) -> None:
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        response = await client.get("/health", headers={"Origin": origin})
    assert response.headers.get("access-control-allow-origin") == (
        origin if allowed else None
    )
