"""Connect only to the project's local Supabase stack for development and tests."""

import json
import os
import secrets
import subprocess
import sys
from pathlib import Path
from uuid import UUID

import uvicorn
from alembic import command
from alembic.config import Config
from sqlalchemy import URL, create_engine, make_url, text


def local_url() -> URL:
    status = json.loads(
        subprocess.check_output(
            ["supabase", "status", "-o", "json"],
            cwd=Path(__file__).resolve().parents[2],
            stderr=subprocess.DEVNULL,
        )
    )
    url = make_url(status["DB_URL"])
    if (url.drivername, url.host, url.port, url.database) != (
        "postgresql",
        "127.0.0.1",
        55322,
        "postgres",
    ) or url.query:
        raise RuntimeError("Expected local Connect2 PostgreSQL")
    return url.set(drivername="postgresql+psycopg")


def prepare() -> None:
    url = local_url()
    db = create_engine(url, hide_parameters=True)
    password = secrets.token_hex(32)
    with db.begin() as conn:
        cfg = Config()
        cfg.set_main_option("script_location", "migrations")
        cfg.attributes["connection"] = conn
        command.upgrade(cfg, "head")
        # Only the restricted login reaches the app. Rotate its local secret at startup.
        raw = conn.connection.driver_connection
        assert raw is not None
        digest = raw.pgconn.encrypt_password(
            password.encode(), b"connect2_runtime", b"scram-sha-256"
        ).decode()
        conn.exec_driver_sql(f"ALTER ROLE connect2_runtime LOGIN PASSWORD '{digest}'")
    db.dispose()
    os.environ["DATABASE_URL"] = url.set(
        username="connect2_runtime", password=password
    ).render_as_string(hide_password=False)


def clean_fixtures(ids: list[UUID]) -> None:
    db = create_engine(local_url(), hide_parameters=True)
    with db.begin() as conn:
        for owner in ids:
            conn.execute(
                text("""DELETE FROM career.import_receipts r USING auth.users u
                WHERE r.owner_id=u.id AND u.id=:owner AND u.email LIKE 'test-%@example.test'"""),
                {"owner": owner},
            )
            for predicate in ("role_id IS NOT NULL", "role_id IS NULL"):
                conn.execute(
                    text(f"""
                    DELETE FROM career.facts f USING auth.users u
                    WHERE f.owner_id=u.id AND u.id=:owner
                    AND u.email LIKE 'test-%@example.test' AND f.{predicate}
                """),
                    {"owner": owner},
                )
    db.dispose()


if __name__ == "__main__":
    if sys.argv[1:2] == ["clean-fixtures"]:
        clean_fixtures([UUID(value) for value in sys.argv[2:]])
    else:
        if os.getenv("CONNECT2_LOCAL_DB") == "1":
            prepare()
        uvicorn.run("main:app", host="127.0.0.1", port=8000)
