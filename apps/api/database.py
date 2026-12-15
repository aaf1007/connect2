import os
from collections.abc import Iterator
from functools import lru_cache

from fastapi import HTTPException, Response
from sqlalchemy import Engine, create_engine
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from auth import no_store


@lru_cache(maxsize=1)
def engine(url: str) -> Engine:
    # Keep one warm connection in local Supabase after parallel requests finish.
    local_pool = (
        {"pool_size": 1, "max_overflow": 4}
        if os.getenv("CONNECT2_LOCAL_DB") == "1"
        else {}
    )
    return create_engine(
        url,
        hide_parameters=True,
        pool_pre_ping=True,
        connect_args={"connect_timeout": 4},
        **local_pool,
    )


def database(response: Response) -> Iterator[Session]:
    response.headers.update(no_store)
    url = os.getenv("DATABASE_URL")
    if url:
        try:
            with Session(engine(url)) as session, session.begin():
                yield session
            return
        except SQLAlchemyError:
            pass
    raise HTTPException(503, "Profile unavailable", headers=no_store)
