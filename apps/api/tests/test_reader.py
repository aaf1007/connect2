import pytest

from tests.resumes import EDUCATION, EXPERIENCE, pdf


def test_reader() -> None:
    from pdf_reader import read_pages

    assert read_pages(pdf(EXPERIENCE, EDUCATION)) == [EXPERIENCE, EDUCATION]
    assert read_pages(pdf("", EDUCATION)) == ["", EDUCATION]


@pytest.mark.parametrize(
    ("content", "reason"),
    [
        (b"%PDF-broken", "damaged"),
        (pdf("secret", encrypted=True), "encrypted"),
        (pdf(""), "selectable"),
        (pdf(*(["one"] * 11)), "10 pages"),
        (pdf("a" * 100001), "too much text"),
    ],
)
def test_reject(content: bytes, reason: str) -> None:
    from pdf_reader import InvalidPDF, read_pages

    with pytest.raises(InvalidPDF, match=reason):
        read_pages(content)


def test_timeout_and_capacity(monkeypatch: pytest.MonkeyPatch) -> None:
    import pdf_reader

    with pdf_reader.slot, pytest.raises(pdf_reader.ParserBusy):
        pdf_reader.read_pages(pdf("hello"))
    monkeypatch.setattr(pdf_reader, "TIMEOUT", 0.001)
    with pytest.raises(pdf_reader.ParserBusy):
        pdf_reader.read_pages(pdf("hello"))
    assert not pdf_reader.slot.locked()
