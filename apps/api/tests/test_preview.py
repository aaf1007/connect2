from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from auth import Account, current_user
from main import app
from pdf_reader import slot
from tests.resumes import pdf

path = "/profile/imports/preview"
headers = {"Content-Type": "application/pdf"}
limit = 5 * 1024 * 1024


@pytest.fixture
def client(monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.setitem(
        app.dependency_overrides,
        current_user,
        lambda: Account(id=uuid4(), email="test@example.test"),
    )
    return TestClient(app)


def test_upload_requires_authentication() -> None:
    response = TestClient(app).post(path, content=b"%PDF", headers=headers)
    assert response.status_code == 401


@pytest.mark.parametrize(
    "content",
    [b"", b"%PDF-broken", pdf("contact only")],
    ids=["empty", "damaged", "no-entries"],
)
def test_unreadable_resume(client: TestClient, content: bytes) -> None:
    response = client.post(path, content=content, headers=headers)
    assert response.status_code == 422
    assert response.headers["cache-control"] == "no-store"


def test_non_pdf_content_is_not_echoed(client: TestClient) -> None:
    response = client.post(path, content=b"private text", headers=headers)
    assert response.status_code == 415
    assert "private text" not in response.text
    assert response.headers["cache-control"] == "no-store"


def test_exact_limit_reaches_pdf_validation(client: TestClient) -> None:
    response = client.post(path, content=b"x" * limit, headers=headers)
    assert response.status_code == 415
    assert response.headers["cache-control"] == "no-store"


def test_requires_pdf_content_type(client: TestClient) -> None:
    assert client.post(path, content=pdf("Skills: JS")).status_code == 415


def test_oversized_upload(client: TestClient) -> None:
    response = client.post(path, content=b"x" * (limit + 1), headers=headers)
    assert response.status_code == 413
    assert response.headers["cache-control"] == "no-store"


def test_chunked_overflow(client: TestClient) -> None:
    response = client.post(path, content=iter([b"%PDF", b"x" * limit]), headers=headers)
    assert response.status_code == 413


def test_busy_reader_offers_retry(client: TestClient) -> None:
    with slot:
        response = client.post(path, content=pdf("Skills: JS"), headers=headers)
    assert response.status_code == 503
    assert "Try again" in response.text


def test_dense_skill_list_requests_shorter_pdf(client: TestClient) -> None:
    response = client.post(
        path, content=pdf("Skills: " + "JS," * 30000), headers=headers
    )
    assert response.status_code == 422
    assert "shorter" in response.text
