import os
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

bearer = HTTPBearer(auto_error=False)
no_store = {"Cache-Control": "no-store"}


class Account(BaseModel):
    id: UUID
    email: str


def unauthorized() -> HTTPException:
    return HTTPException(
        401,
        "Authentication required",
        headers={**no_store, "WWW-Authenticate": "Bearer"},
    )


def auth_client() -> httpx.AsyncClient:
    return httpx.AsyncClient(timeout=4.0)


async def current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> Account:
    if not credentials or any(c.isspace() for c in credentials.credentials):
        raise unauthorized()
    unavailable = HTTPException(503, "Verification unavailable", headers=no_store)
    url = os.getenv("SUPABASE_URL")
    key = os.getenv("SUPABASE_PUBLISHABLE_KEY")
    if not url or not key:
        raise unavailable

    try:
        async with auth_client() as client:
            response = await client.get(
                f"{url.rstrip('/')}/auth/v1/user",
                headers={
                    "apikey": key,
                    "Authorization": f"Bearer {credentials.credentials}",
                },
            )
        if response.status_code in (400, 401, 403):
            raise unauthorized()
        if response.status_code != 200:
            raise unavailable
        account = Account.model_validate_json(response.content)
        if not account.email:
            raise unauthorized()
        return account
    except (httpx.HTTPError, ValueError):
        raise unavailable from None
