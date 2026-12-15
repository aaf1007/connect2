from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from uuid import uuid4

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text

from auth import Account, current_user
from main import app

path = "/profile/facts"
alice = Account(id=uuid4(), email="alice@example.test")
bob = Account(id=uuid4(), email="bob@example.test")


@pytest.fixture
def client(postgres: Engine, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    cfg = Config()
    cfg.set_main_option("script_location", "migrations")
    with postgres.begin() as conn:
        cfg.attributes["connection"] = conn
        command.upgrade(cfg, "head")
        conn.exec_driver_sql("DELETE FROM career.facts WHERE role_id IS NOT NULL")
        conn.exec_driver_sql("DELETE FROM career.facts")
    monkeypatch.setenv(
        "DATABASE_URL", postgres.url.render_as_string(hide_password=False)
    )
    monkeypatch.setitem(app.dependency_overrides, current_user, lambda: alice)
    return TestClient(app)


def test_list(client: TestClient, postgres: Engine) -> None:
    assert client.get(path).json() == []
    with postgres.begin() as conn:
        for user in (alice, bob):
            conn.execute(
                text("""INSERT INTO career.facts(owner_id,id,kind,details)
                VALUES(:owner,:id,'skill','{"name": "Python"}')"""),
                {"owner": user.id, "id": user.id},
            )
    result = client.get(path)
    assert result.status_code == 200
    assert result.headers["cache-control"] == "no-store"
    assert [row["id"] for row in result.json()] == [str(alice.id)]
    assert "owner_id" not in result.text


def create(client: TestClient, kind: str, **details: str | bool) -> str:
    fact_id = str(uuid4())
    result = client.post(
        path,
        json={
            "id": fact_id,
            "kind": kind,
            "details": details,
            "source_note": "  Portfolio  ",
        },
    )
    assert result.status_code == 201
    assert result.json()["source_note"] == "Portfolio"
    assert result.json()["source_kind"] == "manual"
    assert result.json()["version"] == 1
    return fact_id


def test_create(client: TestClient) -> None:
    role = create(
        client,
        "role",
        employer="Northwind",
        title="Engineer",
        start="2024-01",
        current=True,
    )
    create(client, "skill", name="Python")
    create(client, "education", institution="West", program="CS", end="2023-05")
    body = {
        "id": str(uuid4()),
        "kind": "achievement",
        "role_id": role,
        "details": {"statement": "Shipped one app"},
    }
    assert client.post(path, json=body).status_code == 201
    assert len(client.get(path).json()) == 4
    assert (
        client.post(
            path, json={**body, "id": str(uuid4()), "role_id": str(uuid4())}
        ).status_code
        == 404
    )
    app.dependency_overrides[current_user] = lambda: bob
    assert client.get(path).json() == []
    assert client.post(path, json=body).status_code == 404


@pytest.mark.parametrize(
    "bad",
    [
        {"title": "   "},
        {"start": "2024-13"},
        {"start": "0000-01"},
        {"end": "2023-01", "start": "2024-01"},
        {"current": True, "end": "2024-12"},
        {"current": "yes"},
        {"title": None},
    ],
)
def test_invalid(client: TestClient, bad: dict[str, object]) -> None:
    role = {
        "id": str(uuid4()),
        "kind": "role",
        "details": {"employer": "Private draft", "title": "Engineer", **bad},
    }
    response = client.post(path, json=role)
    assert response.status_code == 422
    assert "Private draft" not in response.text
    assert response.headers["cache-control"] == "no-store"
    assert client.get(path).json() == []


def test_invalid_references(client: TestClient) -> None:
    skill = create(client, "skill", name="Docker")
    bad = {
        "kind": "achievement",
        "details": {"statement": "Private draft"},
        "id": str(uuid4()),
    }
    assert client.post(path, json=bad).status_code == 422
    assert client.post(path, json={**bad, "role_id": skill}).status_code == 404
    for key in ("owner_id", "source_kind", "version"):
        result = client.post(
            path,
            json={
                "id": str(uuid4()),
                "kind": "skill",
                "details": {"name": "Private draft"},
                key: "fake",
            },
        )
        assert result.status_code == 422
        assert "Private draft" not in result.text
    assert len(client.get(path).json()) == 1


def test_correct_and_remove(client: TestClient) -> None:
    role = create(client, "role", employer="Northwind", title="Intern")
    url = f"{path}/{role}"
    child = str(uuid4())
    body = {
        "id": child,
        "kind": "achievement",
        "role_id": role,
        "details": {"statement": "Shipped an app"},
    }
    assert client.post(path, json=body).status_code == 201
    changes = {
        "kind": "role",
        "details": {"employer": "Northwind", "title": "Engineer", "start": "2025-01"},
        "source_note": "Reference",
    }
    headers = {"If-Match": '"1"'}
    result = client.put(url, json=changes, headers=headers)
    assert result.status_code == 200
    assert result.json()["version"] == 2
    assert result.json()["id"] == role
    assert result.json()["source_kind"] == "manual"
    assert result.json()["source_note"] == "Reference"
    assert result.json()["details"]["title"] == "Engineer"
    assert (
        client.put(
            url,
            json={"kind": "skill", "details": {"name": "Go"}},
            headers={"If-Match": '"2"'},
        ).status_code
        == 422
    )
    app.dependency_overrides[current_user] = lambda: bob
    for action in ("PUT", "DELETE"):

        def attempt(target: str, action: str = action) -> str:
            reply = client.request(
                action,
                target,
                headers=headers,
                json=changes if action == "PUT" else None,
            )
            assert reply.status_code == 404
            return reply.text

        assert attempt(url) == attempt(f"{path}/{uuid4()}")
    app.dependency_overrides[current_user] = lambda: alice
    assert client.delete(url, headers={"If-Match": '"2"'}).status_code == 409
    assert len(client.get(path).json()) == 2
    assert client.delete(f"{path}/{child}", headers=headers).status_code == 204
    assert client.get(path).json() == [result.json()]
    assert client.delete(url, headers={"If-Match": '"2"'}).status_code == 204
    assert client.get(path).json() == []


@pytest.mark.parametrize("race_delete", [False, True])
def test_conditional_writes(client: TestClient, race_delete: bool) -> None:
    entry = create(client, "skill", name="Python")
    url = f"{path}/{entry}"
    edit = {"kind": "skill", "details": {"name": "Go"}}
    duplicate = client.post(path, json={**edit, "id": entry})
    assert duplicate.status_code == 409
    assert client.put(url, json=edit).status_code == 428
    assert client.delete(url).status_code == 428
    assert client.delete(url, headers={"If-Match": "*"}).status_code == 422
    assert client.get(path).json()[0]["details"]["name"] == "Python"
    ready = Barrier(2)

    def write(index: int) -> int:
        with TestClient(app) as browser:
            ready.wait(timeout=5)
            headers = {"If-Match": '"1"'}
            if index and race_delete:
                return browser.delete(url, headers=headers).status_code
            return browser.put(
                url, headers=headers, json={**edit, "source_note": str(index)}
            ).status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(write, [0, 1]))
    saved = client.get(path).json()
    if 204 in results:
        assert results == [404, 204]
        assert saved == []
    else:
        assert sorted(results) == [200, 412]
        assert saved[0]["version"] == 2
        assert saved[0]["source_note"] == str(results.index(200))
        assert client.delete(url, headers={"If-Match": '"1"'}).status_code == 412
        assert client.get(path).json() == saved


def test_bad_start_year_identifies_visible_field(client: TestClient) -> None:
    result = client.post(
        path,
        json={
            "id": str(uuid4()),
            "kind": "education",
            "details": {
                "program": "CS",
                "institution": "West",
                "start": "0000-02",
                "current": True,
            },
        },
    )
    assert result.status_code == 422
    assert result.json()["field"] == "start"
