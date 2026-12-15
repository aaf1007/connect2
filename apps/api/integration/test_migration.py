from uuid import uuid4

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import Engine, inspect, text
from sqlalchemy.exc import IntegrityError


def test_upgrade_roundtrip(postgres: Engine) -> None:
    cfg = Config()
    cfg.set_main_option("script_location", "migrations")
    with postgres.begin() as conn:
        cfg.attributes["connection"] = conn
        command.upgrade(cfg, "head")
        assert inspect(conn).has_table("facts", schema="career")
        command.downgrade(cfg, "base")
        assert not inspect(conn).has_table("facts", schema="career")
        command.upgrade(cfg, "head")
        for role in ("anon", "authenticated"):
            assert not conn.scalar(
                text("SELECT has_schema_privilege(:role, 'career', 'USAGE')"),
                {"role": role},
            )
            assert not conn.scalar(
                text(
                    "SELECT has_table_privilege(:role, 'career.facts', 'SELECT, INSERT, UPDATE, DELETE')"
                ),
                {"role": role},
            )
        conn.exec_driver_sql("SET LOCAL ROLE connect2_runtime")
        assert not conn.scalar(
            text("SELECT has_schema_privilege(current_user, 'career', 'CREATE')")
        )
        role_id = uuid4()
        insert = text(
            "INSERT INTO career.facts(owner_id,id,kind,details) VALUES (:owner,:id,'role','{}')"
        )
        a, b = uuid4(), uuid4()
        conn.execute(insert, {"owner": a, "id": role_id})
        with pytest.raises(IntegrityError), conn.begin_nested():
            conn.execute(
                text(
                    "INSERT INTO career.facts(owner_id,id,kind,details,role_id) VALUES (:owner,:id,'achievement','{}',:role)"
                ),
                {"owner": b, "id": uuid4(), "role": role_id},
            )
        conn.execute(insert, {"owner": b, "id": role_id})
        assert conn.scalar(text("SELECT count(*) FROM career.facts")) == 2
        conn.exec_driver_sql("DELETE FROM career.facts")
