import base64
from uuid import uuid4

import pytest
from fastapi import HTTPException

from candidates import parse
from facts import SavedSkill, Skill


def test_owner_ticket_and_duplicates(monkeypatch: pytest.MonkeyPatch) -> None:
    import review

    user = uuid4()
    python = SavedSkill(
        id=uuid4(),
        version=2,
        kind="skill",
        details=Skill(name=" Python "),
        source_kind="manual",
        source_note=None,
    )
    proposal = review.prepare(parse(["Skills: PYTHON, C++, c++, C"]), user, [python])
    assert [c.duplicate_id for c in proposal.candidates] == [
        python.id,
        None,
        proposal.candidates[1].id,
        None,
    ]
    assert proposal.candidates[0].saved_version == 2
    ticket = proposal.ticket
    assert b"PYTHON" not in base64.urlsafe_b64decode(ticket.split(".")[0])
    assert review.verify(ticket, user).entries[0].page == 1
    for invalid, owner in [(ticket + "0", user), (ticket, uuid4()), ("é", user)]:
        with pytest.raises(HTTPException) as error:
            review.verify(invalid, owner)
        assert error.value.status_code == 404
    monkeypatch.setattr(review, "now", lambda: proposal.expires_at)
    with pytest.raises(HTTPException) as expired:
        review.verify(ticket, user)
    assert expired.value.status_code == 410


def test_same_ambiguous_range_is_repeated_but_different_years_are_not() -> None:
    from review import prepare

    data = parse(
        [
            "Experience\nEngineer at Acme 2020-2021\nEngineer at Acme 2020-2021\nEngineer at Acme 2021-2022"
        ]
    )
    first, same, another = prepare(data, uuid4(), []).candidates
    assert same.duplicate_id == first.id
    assert another.duplicate_id is None
