from typing import Annotated, Literal

from fastapi import Depends, FastAPI, Request, Response
from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict

from auth import Account, current_user, no_store
from facts import router

app = FastAPI(title="Connect2")
app.include_router(router)
app.add_middleware(
    CORSMiddleware,
    allow_headers=["Authorization", "If-Match"],
    allow_methods=["GET", "POST", "PUT", "DELETE"],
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


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError) -> Response:
    if not request.url.path.startswith("/profile/"):
        return await request_validation_exception_handler(request, exc)
    error = exc.errors()[0]
    name = error["loc"][-1]
    # Never echo the submitted body or arbitrary keys in a validation response.
    fields = {
        "employer",
        "title",
        "institution",
        "program",
        "statement",
        "name",
        "role_id",
        "start",
        "end",
        "current",
        "source_note",
    }
    field = name if name in fields else "entry"
    message = (
        "Check the highlighted field."
        if field != "entry"
        else "Check the entry fields."
    )
    if field in {"start", "end"}:
        message = "Enter a valid year and month."
    elif error["type"] == "value_error" and name == "details":
        message = error["msg"].removeprefix("Value error, ")
        field = "end"
    elif error["type"] in {"missing", "string_too_short"} and field != "entry":
        message = "This field is required."
    return JSONResponse(
        {"field": field, "detail": message}, status_code=422, headers=no_store
    )
