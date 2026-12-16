import re
from typing import Annotated, Literal, Never, Self
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException
from psycopg.errors import ForeignKeyViolation, RestrictViolation
from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StrictBool,
    TypeAdapter,
    field_validator,
    model_validator,
)
from sqlalchemy import Column, Integer, MetaData, String, Table, Uuid, select
from sqlalchemy.dialects.postgresql import JSONB, insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from auth import Account, current_user, no_store
from database import database


class ProfileError(BaseModel):
    detail: str
    field: str | None = None
    candidate_id: UUID | None = None


def errors(*codes: int) -> dict[int | str, dict[str, object]]:
    return {status: {"model": ProfileError} for status in codes}


router = APIRouter(
    prefix="/profile/facts", tags=["Profile"], responses=errors(401, 503)
)
User = Annotated[Account, Depends(current_user)]
Database = Annotated[Session, Depends(database, scope="function")]

facts = Table(
    "facts",
    MetaData(),
    Column("owner_id", Uuid, primary_key=True),
    Column("id", Uuid, primary_key=True),
    Column("kind", String),
    Column("details", JSONB),
    Column("role_id", Uuid),
    Column("source_kind", String),
    Column("source_page", Integer),
    Column("source_note", String),
    Column("version", Integer),
    schema="career",
)


class Fields(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


Text = Annotated[str, Field(min_length=1)]
Month = Annotated[str, Field(pattern=r"^[0-9]{4}-(0[1-9]|1[0-2])$")]


class Dates(Fields):
    start: Month | None = None
    end: Month | None = None
    current: StrictBool = False

    @field_validator("start", "end")
    @classmethod
    def check_year(cls, value: str | None) -> str | None:
        if value and value.startswith("0000"):
            raise ValueError("Use a valid year.")
        return value

    @model_validator(mode="after")
    def valid_dates(self) -> Self:
        if self.current and self.end:
            raise ValueError("Choose Present or an end month.")
        if self.start and self.end and self.start > self.end:
            raise ValueError("End month must be on or after start month.")
        return self


class Role(Dates):
    employer: Text
    title: Text


class Education(Dates):
    institution: Text
    program: Text


class Skill(Fields):
    name: Text


class Achievement(Fields):
    statement: Text


class Draft(Fields):
    source_note: str | None = None


class RoleInput(Draft):
    kind: Literal["role"]
    details: Role


class EducationInput(Draft):
    kind: Literal["education"]
    details: Education


class SkillInput(Draft):
    kind: Literal["skill"]
    details: Skill


class AchievementInput(Draft):
    kind: Literal["achievement"]
    details: Achievement


class NewRole(RoleInput):
    id: UUID


class NewEducation(EducationInput):
    id: UUID


class NewSkill(SkillInput):
    id: UUID


class NewAchievement(AchievementInput):
    id: UUID
    role_id: UUID


NewFact = Annotated[
    NewRole | NewEducation | NewSkill | NewAchievement, Field(discriminator="kind")
]


class Saved(BaseModel):
    id: UUID
    version: int
    source_kind: Literal["manual", "resume"]
    source_page: int | None = None
    source_note: str | None


class SavedRole(Saved):
    kind: Literal["role"]
    details: Role


class SavedEducation(Saved):
    kind: Literal["education"]
    details: Education


class SavedSkill(Saved):
    kind: Literal["skill"]
    details: Skill


class SavedAchievement(Saved):
    kind: Literal["achievement"]
    details: Achievement
    role_id: UUID


Fact = Annotated[
    SavedRole | SavedEducation | SavedSkill | SavedAchievement,
    Field(discriminator="kind"),
]
fact = TypeAdapter(Fact)


@router.get("")
def list_facts(user: User, db: Database) -> list[Fact]:
    rows = db.execute(
        select(facts).where(facts.c.owner_id == user.id).order_by(facts.c.id)
    )
    return [fact.validate_python(row) for row in rows.mappings()]


def missing() -> HTTPException:
    return HTTPException(404, "Entry unavailable", headers=no_store)


@router.post("", status_code=201, responses=errors(404, 409, 422))
def create_fact(body: NewFact, user: User, db: Database) -> Fact:
    if isinstance(body, NewAchievement):
        parent = (
            select(facts.c.id)
            .where(
                facts.c.owner_id == user.id,
                facts.c.id == body.role_id,
                facts.c.kind == "role",
            )
            .with_for_update(read=True, key_share=True)
        )
        if db.scalar(parent) is None:
            raise missing()
    values = body.model_dump()
    values["details"] = body.details.model_dump(mode="json")
    statement = (
        insert(facts)
        .values(owner_id=user.id, **values)
        .on_conflict_do_nothing()
        .returning(facts)
    )
    row = db.execute(statement).mappings().first()
    if row is None:
        raise HTTPException(409, "Entry already exists", headers=no_store)
    return fact.validate_python(row)


Edit = Annotated[
    RoleInput | EducationInput | SkillInput | AchievementInput,
    Field(discriminator="kind"),
]


def expected_version(if_match: Annotated[str | None, Header()] = None) -> int:
    if if_match is None:
        raise HTTPException(428, "Supply the saved version", headers=no_store)
    if not re.fullmatch(r'"[1-9][0-9]{0,9}"', if_match):
        raise HTTPException(422, "Invalid version", headers=no_store)
    return int(if_match[1:-1])


Version = Annotated[int, Depends(expected_version)]


def explain_miss(db: Session, user: Account, entry_id: UUID, version: int) -> Never:
    actual = db.scalar(
        select(facts.c.version).where(
            facts.c.owner_id == user.id, facts.c.id == entry_id
        )
    )
    if actual is None:
        raise missing()
    if actual != version:
        raise HTTPException(412, "Entry has changed", headers=no_store)
    raise HTTPException(422, "Entry type cannot change", headers=no_store)


@router.put("/{entry_id}", responses=errors(404, 412, 422, 428))
def edit_fact(
    entry_id: UUID, body: Edit, user: User, db: Database, version: Version
) -> Fact:
    statement = (
        facts.update()
        .where(
            facts.c.owner_id == user.id,
            facts.c.id == entry_id,
            facts.c.version == version,
            facts.c.kind == body.kind,
        )
        .values(
            details=body.details.model_dump(mode="json"),
            source_note=body.source_note,
            version=facts.c.version + 1,
        )
        .returning(facts)
    )
    row = db.execute(statement).mappings().first()
    if row is None:
        explain_miss(db, user, entry_id, version)
    return fact.validate_python(row)


@router.delete(
    "/{entry_id}", status_code=204, responses=errors(404, 409, 412, 422, 428)
)
def remove_fact(entry_id: UUID, user: User, db: Database, version: Version) -> None:
    statement = (
        facts.delete()
        .where(
            facts.c.owner_id == user.id,
            facts.c.id == entry_id,
            facts.c.version == version,
        )
        .returning(facts.c.id)
    )
    try:
        if db.scalar(statement) is None:
            explain_miss(db, user, entry_id, version)
    except IntegrityError as exc:
        if isinstance(exc.orig, (ForeignKeyViolation, RestrictViolation)):
            raise HTTPException(
                409, "Remove the role’s achievements first", headers=no_store
            ) from None
        raise
