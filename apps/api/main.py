from typing import Annotated, Literal

from fastapi import Depends, FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict

from auth import Account, current_user, no_store

app = FastAPI(title="Connect2")
app.add_middleware(
    CORSMiddleware,
    allow_headers=["Authorization"],
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
)


class Health(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["ok"]


@app.get("/health")
def health() -> Health:
    return Health(status="ok")


@app.get(
    "/me",
    responses={
        401: {"description": "Authentication required"},
        503: {"description": "Verification unavailable"},
    },
)
async def me(
    response: Response, user: Annotated[Account, Depends(current_user)]
) -> Account:
    response.headers.update(no_store)
    return user
