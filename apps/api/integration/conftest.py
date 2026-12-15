import os
import shutil
import subprocess
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from tempfile import TemporaryDirectory

import pytest
from sqlalchemy import URL, Engine, create_engine

# Both disposable backends only serve one test worker and two concurrent writers.
OPTIONS = "-c shared_buffers=16MB -c work_mem=1MB -c max_connections=20"


def pytest_addoption(parser: pytest.Parser) -> None:
    parser.addoption(
        "--docker", action="store_true", help="Force PostgreSQL 17 in Docker"
    )


def local_binaries() -> Path | None:
    if os.name != "posix" or os.geteuid() == 0:
        return None
    initdb = shutil.which("initdb")
    candidates = [Path(initdb).resolve().parent] if initdb else []
    for root in ("/opt/homebrew/opt", "/usr/local/opt", "/usr/lib/postgresql"):
        for version in ("17", "18"):
            name = version if root == "/usr/lib/postgresql" else f"postgresql@{version}"
            candidates.append(Path(root) / name / "bin")
    return next(
        (
            path
            for path in candidates
            if all((path / exe).is_file() for exe in ("initdb", "pg_ctl"))
        ),
        None,
    )


@contextmanager
def temporary_postgres(binaries: Path | None) -> Iterator[URL | str]:
    if not binaries:
        from testcontainers.community.postgres import PostgresContainer

        with PostgresContainer(
            "postgres:17-alpine", driver="psycopg", command=f"postgres {OPTIONS}"
        ) as container:
            yield container.get_connection_url()
        return

    # A private socket avoids an open TCP port and cannot select an existing database.
    with TemporaryDirectory(prefix="connect2-pg-", dir="/tmp") as root:
        data = Path(root) / "data"
        subprocess.run(
            [
                binaries / "initdb",
                "-D",
                data,
                "-U",
                "connect2_test",
                "--no-sync",
                "--auth-host=reject",
                "--auth-local=trust",
                "--encoding=UTF8",
                "--locale=C",
            ],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        control: list[str | Path] = [binaries / "pg_ctl", "-D", data, "-w", "-s"]
        options = f"-c listen_addresses='' -k {root} {OPTIONS}"
        subprocess.run(
            [*control, "-l", Path(root) / "postgres.log", "-o", options, "start"],
            check=True,
        )
        try:
            yield URL.create(
                "postgresql+psycopg",
                username="connect2_test",
                database="postgres",
                query={"host": root},
            )
        finally:
            subprocess.run([*control, "-m", "fast", "stop"], check=True)


@pytest.fixture(scope="session")
def postgres(pytestconfig: pytest.Config) -> Iterator[Engine]:
    binaries = None if pytestconfig.getoption("--docker") else local_binaries()
    with temporary_postgres(binaries) as url:
        db = create_engine(url, hide_parameters=True)
        try:
            with db.begin() as conn:
                conn.exec_driver_sql("CREATE ROLE anon; CREATE ROLE authenticated")
            yield db
        finally:
            db.dispose()
