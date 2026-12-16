from collections.abc import Iterator
from typing import Any
from uuid import uuid4

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text

from auth import Account, current_user
from main import app
from tests.resumes import EDUCATION, EXPERIENCE, pdf

alice = Account(id=uuid4(), email="alice@example.test")
bob = Account(id=uuid4(), email="bob@example.test")
preview = "/profile/imports/preview"
confirm = "/profile/imports/confirm"
facts = "/profile/facts"


@pytest.fixture
def browser(postgres: Engine, monkeypatch: pytest.MonkeyPatch) -> Iterator[TestClient]:
    cfg = Config()
    cfg.set_main_option("script_location", "migrations")
    with postgres.begin() as conn:
        cfg.attributes["connection"] = conn
        command.upgrade(cfg, "head")
        conn.exec_driver_sql("TRUNCATE career.facts, career.import_receipts")
    monkeypatch.setenv(
        "DATABASE_URL", postgres.url.render_as_string(hide_password=False)
    )
    monkeypatch.setitem(app.dependency_overrides, current_user, lambda: alice)
    yield TestClient(app)
    with postgres.begin() as conn:
        conn.exec_driver_sql("TRUNCATE career.facts, career.import_receipts")


def batch(browser: TestClient, *pages: str) -> dict[str, Any]:
    result = browser.post(
        preview, content=pdf(*pages), headers={"Content-Type": "application/pdf"}
    )
    assert result.status_code == 200 and result.headers["cache-control"] == "no-store"
    data = result.json()
    selections = []
    for c in data["candidates"]:
        if c["duplicate_id"]:
            continue
        draft = {k: c[k] for k in ("id", "kind", "details")}
        if c["kind"] == "achievement":
            draft["role_id"] = c["role_id"]
        selections.append({"entry": draft})
    return {"ticket": data["ticket"], "selections": selections}


def test_import(browser: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    skill = {"id": str(uuid4()), "kind": "skill", "details": {"name": "Python"}}
    original = browser.post(facts, json=skill).json()
    data = batch(browser, EXPERIENCE, EDUCATION)
    chosen = data["selections"]
    assert len(chosen) == 3 and browser.get(facts).json() == [original]
    assert browser.post(confirm, json=data).status_code == 422
    chosen[0]["entry"]["details"].update(start="2021-04", end="2023-06")
    chosen[1]["entry"]["source_note"] = "Verified"
    for bad in [
        [],
        chosen[1:],
        chosen + chosen[:1],
        [{"entry": dict(skill, source_kind="resume")}],
    ]:
        assert browser.post(confirm, json=dict(data, selections=bad)).status_code == 422
    monkeypatch.setitem(app.dependency_overrides, current_user, lambda: bob)
    assert browser.post(confirm, json=data).status_code == 404
    assert browser.get(facts).json() == []
    monkeypatch.setitem(app.dependency_overrides, current_user, lambda: alice)
    result = browser.post(confirm, json=data)
    assert result.status_code == 201 and result.headers["cache-control"] == "no-store"
    rows = browser.get(facts).json()
    assert original in rows and len(rows) == 4
    by_kind = {r["kind"]: r for r in rows}
    assert by_kind["education"]["source_page"] == 2
    bullet = by_kind["achievement"]
    assert (
        bullet["role_id"] == by_kind["role"]["id"]
        and bullet["source_note"] == "Verified"
    )
    url = f"{facts}/{bullet['id']}"
    edit = browser.put(
        url,
        headers={"If-Match": '"1"'},
        json={"kind": "achievement", "details": {"statement": "Edited"}},
    )
    assert edit.json()["source_kind"] == "resume" and edit.json()["source_page"] == 1
    assert browser.delete(url, headers={"If-Match": '"2"'}).status_code == 204
    assert browser.post(confirm, json=data).status_code == 200
    assert len(browser.get(facts).json()) == 3


def test_saved_parent(browser: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    role = {
        "id": str(uuid4()),
        "kind": "role",
        "details": {"title": "Engineer", "employer": "Acme"},
    }
    browser.post(facts, json=role)
    pages = "Experience\nEngineer at Acme\n- Built dashboards"
    data = batch(browser, pages)
    (child,) = data["selections"]
    assert child["entry"]["role_id"] == role["id"]
    child["parent_version"] = 1
    other = batch(browser, "Experience\n- Another achievement")
    other["selections"][0].update(parent_version=1)
    other["selections"][0]["entry"]["role_id"] = str(uuid4())
    assert browser.post(confirm, json=other).status_code == 404
    browser.put(
        f"{facts}/{role['id']}",
        json={"kind": "role", "details": role["details"]},
        headers={"If-Match": '"1"'},
    )
    assert browser.post(confirm, json=data).status_code == 409
    child["parent_version"] = 2
    assert browser.post(confirm, json=data).status_code == 201
    assert not batch(browser, pages)["selections"]


def test_rollback_and_race(browser: TestClient, postgres: Engine) -> None:
    from concurrent.futures import ThreadPoolExecutor

    data = batch(browser, "Skills: C, C++")
    selections = data["selections"]
    selections[1]["entry"]["details"]["name"] = "c"
    assert browser.post(confirm, json=data).status_code == 409
    assert browser.get(facts).json() == []
    with postgres.begin() as conn:
        assert conn.scalar(text("select count(*) from career.import_receipts")) == 0
        conn.execute(
            text("INSERT INTO career.import_receipts VALUES(:id,:id,0)"),
            {"id": alice.id},
        )
    selections[1]["entry"]["details"]["name"] = "C++"

    def submit(_: int) -> int:
        return TestClient(app).post(confirm, json=data).status_code

    with ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(submit, range(2))) == [200, 201]
    assert len(browser.get(facts).json()) == 2
    with postgres.begin() as conn:
        assert conn.scalar(text("select count(*) from career.import_receipts")) == 1


def test_expiry_while_waiting_to_write(
    browser: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    import resume_import

    data = batch(browser, "Skills: Python")
    monkeypatch.setattr(resume_import, "now", lambda: 9999999999)
    assert browser.post(confirm, json=data).status_code == 410
    assert browser.get(facts).json() == []


def test_foreign_role(browser: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    role = {
        "id": str(uuid4()),
        "kind": "role",
        "details": {"title": "Engineer", "employer": "Acme"},
    }
    browser.post(facts, json=role)
    monkeypatch.setitem(app.dependency_overrides, current_user, lambda: bob)
    data = batch(browser, "Experience\n- Created the manual")
    data["selections"][0]["entry"]["role_id"] = role["id"]
    data["selections"][0]["parent_version"] = 1
    assert browser.post(confirm, json=data).status_code == 404
    assert browser.get(facts).json() == []
