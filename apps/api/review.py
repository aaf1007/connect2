"""Bind origin and unresolved fields to an account without storing review text."""

import base64
import hmac
import json
import os
import secrets
import time
from uuid import UUID, uuid4

from fastapi import HTTPException
from pydantic import BaseModel

from auth import no_store
from candidates import Details, Kind, Review
from facts import Fact, SavedAchievement

KEY = (os.getenv("CONNECT2_REVIEW_KEY") or secrets.token_hex(32)).encode()


class Origin(BaseModel):
    id: UUID
    kind: Kind
    page: int
    issues: list[str]


class Ticket(BaseModel):
    id: UUID
    expires_at: int
    entries: list[Origin]

    def check_expiry(self, timestamp: int) -> None:
        if self.expires_at <= timestamp:
            raise HTTPException(
                410, "Review expired. Choose your PDF again.", headers=no_store
            )


class Preview(Review):
    ticket: str
    expires_at: int


def now() -> int:
    return int(time.time())


def signature(payload: str, owner: UUID) -> str:
    return hmac.new(KEY, owner.bytes + payload.encode(), "sha256").hexdigest()


def verify(value: str, owner: UUID) -> Ticket:
    payload, separator, mac = value.partition(".")
    if (
        not separator
        or not mac.isascii()
        or not hmac.compare_digest(mac, signature(payload, owner))
    ):
        raise HTTPException(
            404, "Review unavailable. Choose your PDF again.", headers=no_store
        )
    ticket = Ticket.model_validate_json(base64.urlsafe_b64decode(payload))
    ticket.check_expiry(now())
    return ticket


def match_key(kind: Kind, details: Details, role_id: UUID | None) -> str:
    normalized = {
        k: " ".join(v.split()).casefold() if isinstance(v, str) else v
        for k, v in details.items()
    }
    return json.dumps([kind, normalized, str(role_id)], sort_keys=True)


def saved_keys(rows: list[Fact]) -> dict[str, tuple[UUID, int | None]]:
    keys: dict[str, tuple[UUID, int | None]] = {}
    for row in rows:
        parent = row.role_id if isinstance(row, SavedAchievement) else None
        keys.setdefault(
            match_key(row.kind, row.details.model_dump(), parent), (row.id, row.version)
        )
    return keys


def mark_duplicates(review: Review, rows: list[Fact]) -> None:
    seen = saved_keys(rows)
    parents: dict[UUID, UUID] = {}
    for item in review.candidates:
        if item.role_id:
            item.role_id = parents.get(item.role_id, item.role_id)
        if set(item.issues) - {"start", "end"}:
            continue
        key = match_key(item.kind, item.details, item.role_id)
        # Only collapse unresolved dates when the same wording occurs in this PDF.
        if item.issues:
            key += " ".join(item.excerpt.split()).casefold()
        if key not in seen:
            seen[key] = (item.id, None)
            continue
        item.duplicate_id, item.saved_version = seen[key]
        if item.kind == "role":
            parents[item.id] = item.duplicate_id


def prepare(review: Review, owner: UUID, rows: list[Fact]) -> Preview:
    mark_duplicates(review, rows)
    ticket = Ticket(
        id=uuid4(),
        expires_at=now() + 1800,
        entries=[
            Origin.model_validate(c, from_attributes=True) for c in review.candidates
        ],
    )
    payload = base64.urlsafe_b64encode(ticket.model_dump_json().encode()).decode()
    return Preview(
        **review.model_dump(),
        ticket=f"{payload}.{signature(payload, owner)}",
        expires_at=ticket.expires_at,
    )
