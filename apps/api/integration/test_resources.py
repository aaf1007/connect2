import pytest
from sqlalchemy import Engine, text
from sqlalchemy.pool import QueuePool

from database import engine


def test_disposable_database_budget(postgres: Engine) -> None:
    with postgres.connect() as conn:
        assert conn.scalar(text("SHOW shared_buffers")) == "16MB"
        assert conn.scalar(text("SHOW work_mem")) == "1MB"
        assert conn.scalar(text("SHOW max_connections")) == "20"
        if postgres.url.host is None:
            assert conn.scalar(text("SHOW listen_addresses")) == ""
            assert conn.scalar(text("SELECT inet_server_addr()")) is None


def test_local_api_releases_extra_connections(
    postgres: Engine, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("CONNECT2_LOCAL_DB", "1")
    # Use a separate cache key so earlier integration requests cannot warm this pool.
    url = postgres.url.update_query_dict({"application_name": "connect2_pool_test"})
    local = engine(url.render_as_string(hide_password=False))
    try:
        with local.connect() as first, local.connect() as second:
            assert first.scalar(text("SELECT 1")) == second.scalar(text("SELECT 1"))
        assert isinstance(local.pool, QueuePool)
        assert local.pool.checkedin() == 1
    finally:
        local.dispose()
