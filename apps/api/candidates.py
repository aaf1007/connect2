"""Conservative, line-based extraction. Keep the original text alongside each proposal."""

import calendar
import re
from typing import Literal
from uuid import UUID, uuid4

from pydantic import BaseModel, Field

from pdf_reader import InvalidPDF

Kind = Literal["role", "achievement", "skill", "education"]
Details = dict[str, str | bool | None]


class Candidate(BaseModel):
    id: UUID = Field(default_factory=uuid4)
    kind: Kind
    page: int
    excerpt: str
    details: Details
    issues: list[str] = Field(default_factory=list)
    role_id: UUID | None = None
    duplicate_id: UUID | None = None
    saved_version: int | None = None


class Unmatched(BaseModel):
    page: int
    text: str


MAX_SUGGESTIONS = 1_000


class Review(BaseModel):
    candidates: list[Candidate] = Field(default_factory=list)
    skipped_pages: list[int] = Field(default_factory=list)
    unmatched: list[Unmatched] = Field(default_factory=list)

    def suggest(self, candidate: Candidate) -> None:
        # A single comma-delimited line can expand into thousands of signed entries.
        if len(self.candidates) >= MAX_SUGGESTIONS:
            raise InvalidPDF(
                "Too many suggestions. Choose a shorter PDF or add entries manually."
            )
        self.candidates.append(candidate)


HEADINGS = {
    **dict.fromkeys(
        [
            "experience",
            "work experience",
            "employment",
            "professional experience",
            "employment history",
        ],
        "role",
    ),
    **dict.fromkeys(["education", "academic background"], "education"),
    **dict.fromkeys(["skills", "technical skills", "core skills"], "skill"),
    **dict.fromkeys(
        [
            "projects",
            "languages",
            "summary",
            "certifications",
            "interests",
            "references",
            "awards",
            "volunteering",
        ],
        "other",
    ),
}
MONTHS = {
    m.lower(): i
    for names in (calendar.month_name, calendar.month_abbr)
    for i, m in enumerate(names)
    if m
}
DATE = r"(?:(?:" + "|".join(MONTHS) + r")\.?\s+\d{4}|\d{4}(?:-\d\d)?|\d{1,2}/\d{4})"
RANGE = re.compile(
    rf"(?:^|[\s,(|])\s*({DATE})\s*(?:-|–|—|to)\s*({DATE}|present|current)\)?$",
    re.IGNORECASE,
)
BULLET = re.compile(r"^[-•*▪●–]\s*")


def month(value: str) -> str | None:
    if re.fullmatch(r"[1-9]\d{3}-(0[1-9]|1[0-2])", value):
        return value
    parts = value.lower().replace(".", "").replace("/", " ").split()
    if len(parts) != 2 or parts[1] == "0000":
        return None
    number = int(parts[0]) if parts[0].isdigit() else MONTHS.get(parts[0], 0)
    return f"{parts[1]}-{number:02}" if 1 <= number <= 12 else None


def dated(line: str, section: str, page: int) -> Candidate | None:
    excerpt = line
    line = " ".join(line.split())
    match = RANGE.search(line)
    label = line[: match.start()].rstrip(" |,(") if match else line
    parts = re.split(
        r"\s+at(?:\s+|$)|\s+[–—-]\s+|\s*[|,]\s*", label, maxsplit=1, flags=re.IGNORECASE
    )
    if not label or (len(parts) == 1 and not match):
        return None
    kind: Literal["role", "education"] = "role" if section == "role" else "education"
    first, second = (
        ("title", "employer") if kind == "role" else ("program", "institution")
    )
    details: Details = {
        first: parts[0],
        second: parts[1] if len(parts) > 1 else "",
        "start": None,
        "end": None,
        "current": False,
    }
    issues = [field for field in (first, second) if not details[field]]
    if match:
        start, end = map(month, match.groups())
        current = match[2].lower() in ("present", "current")
        if start and end and end < start:
            issues.extend(["start", "end"])
        else:
            if not start:
                issues.append("start")
            if not end and not current:
                issues.append("end")
            details.update(start=start, end=end, current=current)
    return Candidate(
        kind=kind, page=page, excerpt=excerpt, details=details, issues=issues
    )


def parse(pages: list[str]) -> Review:
    review = Review()
    section = ""
    parent = None
    for number, text in enumerate(pages, 1):
        if not text.strip():
            review.skipped_pages.append(number)
            parent = None
        lines = text.splitlines()
        index = 0
        while index < len(lines):
            line = lines[index].strip()
            index += 1
            if not line:
                continue
            head, colon, tail = line.partition(":")
            heading = HEADINGS.get(head.strip().lower())
            if heading:
                section = heading
                parent = None
                if not colon or not tail.strip():
                    continue
                line = tail.strip()
            if not section:
                continue
            if section == "skill":
                for name in re.split(r"[,;|•]", line):
                    name = BULLET.sub("", name.strip()).strip()
                    if name:
                        review.suggest(
                            Candidate(
                                kind="skill",
                                page=number,
                                excerpt=name,
                                details={"name": name},
                            )
                        )
                continue
            if section == "role" and BULLET.match(line):
                start = index - 1
                while (
                    index < len(lines)
                    and lines[index][:1].isspace()
                    and not BULLET.match(lines[index].strip())
                ):
                    index += 1
                excerpt = "\n".join(lines[start:index]).strip()
                statement = " ".join(BULLET.sub("", excerpt).split())
                review.suggest(
                    Candidate(
                        kind="achievement",
                        page=number,
                        excerpt=excerpt,
                        details={"statement": statement},
                        role_id=parent,
                        issues=[] if parent else ["role_id"],
                    )
                )
                continue
            if section in {"role", "education"}:
                if (
                    index < len(lines)
                    and not RANGE.search(" ".join(line.split()))
                    and RANGE.fullmatch(lines[index].strip())
                ):
                    line += "\n" + lines[index].strip()
                    index += 1
                item = dated(line, section, number)
                if item:
                    review.suggest(item)
                    parent = item.id if section == "role" else None
                    continue
            parent = None
            review.unmatched.append(Unmatched(page=number, text=line))
    return review
