from tests.resumes import EDUCATION, EXPERIENCE


def test_two_pages() -> None:
    from candidates import parse

    review = parse([EXPERIENCE, EDUCATION])
    role, bullet, skill, degree = review.candidates
    assert role.details == {
        "title": "Product Designer",
        "employer": "Northwind",
        "start": None,
        "end": None,
        "current": False,
    }
    assert role.issues == ["start", "end"]
    assert bullet.details["statement"] == "Reduced report time by 24%"
    assert bullet.role_id == role.id
    assert skill.details == {"name": "Python"}
    assert degree.details["program"] == "BSc in Computer Science"
    assert degree.details["institution"] == "West College"
    for item in review.candidates:
        assert item.excerpt in [EXPERIENCE, EDUCATION][item.page - 1]


def test_sections_and_ambiguity() -> None:
    from candidates import parse

    review = parse(
        [
            "contact@example.test\nWork Experience\n• First bullet\nEngineer | Acme | Feb 2020 - Present\n- Saved 35%\n  per year\nAnalyst at West (2024-03 – 2021-02)\nUnknown text\nEducation\nBSc, School (Sep 2018 - May 2022)\nSkills\nC, C++; Python",
            "",
        ]
    )
    orphan, role, bullet, conflict, school, *skills = review.candidates
    assert orphan.issues == ["role_id"]
    assert role.details["current"] and role.details["start"] == "2020-02"
    assert bullet.details["statement"] == "Saved 35% per year"
    assert conflict.issues == ["start", "end"]
    assert school.details["end"] == "2022-05"
    assert [s.details["name"] for s in skills] == ["C", "C++", "Python"]
    assert review.skipped_pages == [2]
    assert [u.text for u in review.unmatched] == ["Unknown text"]
    assert parse(["Experience\nDesigner at"]).candidates[0].issues == ["employer"]


def test_detached_range_and_unparenthesized_years() -> None:
    from candidates import parse

    role, bullet, other, school = parse(
        [
            (
                "Experience\nEngineer at Acme 2021–2023\n- Built dashboards\n"
                "Designer | Northwind\nApr 2024 - Present\n"
                "Education\nBA, West College\n2018 - 2020"
            )
        ]
    ).candidates
    assert role.details["employer"] == "Acme" and role.issues == ["start", "end"]
    assert bullet.role_id == role.id
    assert other.details["start"] == "2024-04" and other.details["current"]
    assert other.excerpt == "Designer | Northwind\nApr 2024 - Present"
    assert school.issues == ["start", "end"]
