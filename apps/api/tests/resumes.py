from io import BytesIO

from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

EXPERIENCE = "Experience\nProduct Designer at Northwind (2021–2023)\n- Reduced report time by 24%"
EDUCATION = "Skills\nPython\nEducation\nBSc in Computer Science, West College"


def pdf(*pages: str, encrypted: bool = False) -> bytes:
    writer = PdfWriter()
    font = DictionaryObject(
        {
            NameObject("/Type"): NameObject("/Font"),
            NameObject("/Subtype"): NameObject("/Type1"),
            NameObject("/BaseFont"): NameObject("/Helvetica"),
            NameObject("/Encoding"): NameObject("/WinAnsiEncoding"),
        }
    )
    for text in pages:
        page = writer.add_blank_page(width=612, height=792)
        page[NameObject("/Resources")] = DictionaryObject(
            {NameObject("/Font"): DictionaryObject({NameObject("/F1"): font})}
        )
        stream = DecodedStreamObject()
        lines = "".join(
            f"<{line.encode('cp1252').hex()}> Tj T* " for line in text.splitlines()
        )
        stream.set_data(f"BT /F1 12 Tf 40 750 Td 17 TL {lines}ET".encode())
        page[NameObject("/Contents")] = stream
    if encrypted:
        writer.encrypt("synthetic")
    output = BytesIO()
    writer.write(output)
    return output.getvalue()
