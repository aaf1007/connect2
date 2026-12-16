from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import select, text
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from auth import no_store
from candidates import Review, parse
from facts import (
    Database,
    Dates,
    Fields,
    NewAchievement,
    NewFact,
    ProfileError,
    User,
    errors,
    facts,
    list_facts,
)
from pdf_reader import InvalidPDF, ParserBusy, read_pages
from review import Origin, Preview, Ticket, match_key, now, prepare, saved_keys, verify

router = APIRouter(
    prefix="/profile/imports", tags=["Résumé import"], responses=errors(401, 422, 503)
)
MAX_BYTES = 5 * 1024 * 1024


def failure(status: int, message: str) -> HTTPException:
    return HTTPException(status, message, headers=no_store)


async def extract_upload(user: User, request: Request) -> Review:
    if (
        request.headers.get("content-type", "").split(";")[0].strip().lower()
        != "application/pdf"
    ):
        raise failure(415, "Choose a PDF file.")
    length = request.headers.get("content-length", "0")
    if not length.isdecimal() or len(length) > 12 or int(length) > MAX_BYTES:
        raise failure(413, "Choose a PDF up to 5 MiB.")
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > MAX_BYTES:
            raise failure(413, "Choose a PDF up to 5 MiB.")
        body.extend(chunk)
    if not body:
        raise failure(422, "This file is empty. Choose another PDF.")
    if not body.startswith(b"%PDF-"):
        raise failure(415, "This file is not a PDF. Export a PDF and try again.")
    try:
        pages = await run_in_threadpool(read_pages, bytes(body))
        review = await run_in_threadpool(parse, pages)
    except InvalidPDF as exc:
        raise failure(422, str(exc)) from None
    except ParserBusy:
        raise failure(503, "The PDF reader is busy or timed out. Try again.") from None
    if not review.candidates:
        raise failure(
            422,
            "No entries recognized. Check the section headings or add entries manually.",
        )
    return review


@router.post(
    "/preview",
    responses=errors(413, 415),
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {
                "application/pdf": {"schema": {"type": "string", "format": "binary"}}
            },
        }
    },
)
def preview(
    review: Annotated[Review, Depends(extract_upload)], user: User, db: Database
) -> Preview:
    return prepare(review, user.id, list_facts(user, db))


class Selection(Fields):
    entry: NewFact
    unknown: list[Literal["start", "end"]] = Field(default_factory=list)
    parent_version: int | None = Field(default=None, ge=1, strict=True)


class Confirmation(Fields):
    ticket: str
    selections: list[Selection] = Field(min_length=1)


class Result(BaseModel):
    saved: list[UUID]
    already_applied: bool


class SelectionError(Exception):
    def __init__(
        self, status: int, message: str, candidate: UUID, field: str = "entry"
    ):
        self.status = status
        self.error = ProfileError(detail=message, candidate_id=candidate, field=field)


def validate_origin(choice: Selection, origin: Origin | None) -> None:
    entry = choice.entry
    if not origin or origin.kind != entry.kind:
        raise SelectionError(422, "Choose an entry from this review.", entry.id)
    if not isinstance(entry.details, Dates):
        return
    for name in ("start", "end"):
        if name == "end" and entry.details.current:
            continue
        if (
            name in origin.issues
            and not getattr(entry.details, name)
            and name not in choice.unknown
        ):
            raise SelectionError(
                422, "Enter a month or mark it unknown.", entry.id, name
            )


def claim_review(db: Session, owner_id: UUID, ticket: Ticket) -> bool:
    # Serialize import confirmations for this owner, including independent tickets.
    db.execute(
        text("SELECT pg_advisory_xact_lock(:owner)"),
        {"owner": int.from_bytes(owner_id.bytes[:8], signed=True)},
    )
    timestamp = now()
    # A review can expire while waiting for the lock.
    ticket.check_expiry(timestamp)
    db.execute(
        text("DELETE FROM career.import_receipts WHERE expires_at <= :now"),
        {"now": timestamp},
    )
    claim = db.scalar(
        text("""INSERT INTO career.import_receipts(owner_id,review_id,expires_at)
        VALUES (:owner,:review,:expiry) ON CONFLICT DO NOTHING RETURNING review_id"""),
        {"owner": owner_id, "review": ticket.id, "expiry": ticket.expires_at},
    )
    return claim is not None


def check_saved_role(
    db: Session,
    *,
    owner_id: UUID,
    achievement: NewAchievement,
    expected_version: int | None,
) -> None:
    version = db.scalar(
        select(facts.c.version)
        .where(
            facts.c.owner_id == owner_id,
            facts.c.id == achievement.role_id,
            facts.c.kind == "role",
        )
        .with_for_update()
    )
    if version is None:
        raise SelectionError(
            404, "Choose an available role.", achievement.id, "role_id"
        )
    if expected_version != version:
        raise SelectionError(
            409, "The role changed. Select it again.", achievement.id, "role_id"
        )


@router.post(
    "/confirm",
    status_code=201,
    responses={200: {"model": Result}, **errors(404, 409, 410)},
)
def confirm(body: Confirmation, user: User, db: Database, response: Response) -> Result:
    ticket = verify(body.ticket, user.id)
    origins = {origin.id: origin for origin in ticket.entries}
    included = {choice.entry.id: choice.entry.kind for choice in body.selections}
    if len(included) != len(body.selections):
        raise failure(422, "Choose each entry once.")
    for choice in body.selections:
        validate_origin(choice, origins.get(choice.entry.id))
    if not claim_review(db, user.id, ticket):
        response.status_code = 200
        return Result(saved=[], already_applied=True)
    seen = saved_keys(list_facts(user, db))
    saved = []
    for choice in sorted(
        body.selections, key=lambda choice: choice.entry.kind == "achievement"
    ):
        entry = choice.entry
        parent = None
        if isinstance(entry, NewAchievement):
            parent = entry.role_id
            if parent in origins:
                if included.get(parent) != "role" or choice.parent_version is not None:
                    raise SelectionError(
                        422, "Include this role or select another.", entry.id, "role_id"
                    )
            else:
                check_saved_role(
                    db,
                    owner_id=user.id,
                    achievement=entry,
                    expected_version=choice.parent_version,
                )
        key = match_key(entry.kind, entry.details.model_dump(), parent)
        if key in seen:
            raise SelectionError(
                409, "This entry already exists. Edit it or skip it.", entry.id
            )
        seen[key] = (entry.id, None)
        db.execute(
            facts.insert().values(
                **entry.model_dump(),
                owner_id=user.id,
                source_kind="resume",
                source_page=origins[entry.id].page,
            )
        )
        saved.append(entry.id)
    return Result(saved=saved, already_applied=False)
