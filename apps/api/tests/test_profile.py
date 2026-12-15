from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from auth import Account, current_user
from main import app

path = "/profile/facts"
client = TestClient(app)


def test_private_profile() -> None:
    result = client.get(path)
    assert result.status_code == 401
    assert result.headers["cache-control"] == "no-store"


def test_no_database(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setitem(
        app.dependency_overrides,
        current_user,
        lambda: Account(id=uuid4(), email="test@example.test"),
    )
    assert client.get("/health").json() == {"status": "ok"}
    result = client.get(path)
    assert result.status_code == 503
    assert result.headers["cache-control"] == "no-store"


@pytest.mark.parametrize("method", ["PUT", "DELETE"])
def test_profile_cors(method: str) -> None:
    response = client.options(
        f"{path}/{uuid4()}",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": method,
            "Access-Control-Request-Headers": "authorization,if-match,content-type",
        },
    )
    assert response.status_code == 200
    assert "if-match" in response.headers["access-control-allow-headers"].lower()


def test_profile_contract_describes_safe_errors() -> None:
    paths = app.openapi()["paths"]
    for url, methods in [
        (path, ["get", "post"]),
        (path + "/{entry_id}", ["put", "delete"]),
    ]:
        for method in methods:
            responses = paths[url][method]["responses"]
            assert {"401", "503"} <= responses.keys()
            if method != "get":
                model = responses["422"]["content"]["application/json"]["schema"][
                    "$ref"
                ]
                assert model.endswith("/ProfileError")
            if method in ("put", "delete"):
                assert {"404", "412", "428"} <= responses.keys()
