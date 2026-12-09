import os
import sys
from io import BytesIO

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from pypdf import PdfReader
from app.services.pdf_service import generate_department_eligible_candidates_pdf, _resolve_ptu_logo_path


def test_eligible_candidates_pdf_header():
    assert _resolve_ptu_logo_path(), "Official PTU logo asset must exist in frontend/assets"
    pdf_bytes = generate_department_eligible_candidates_pdf(
        "Computer Science and Engineering",
        "CSE",
        [{"application_id": "26CSE1001", "scholar_name": "Test Scholar", "category": "General"}],
    )
    text = "".join(page.extract_text() or "" for page in PdfReader(BytesIO(pdf_bytes)).pages)
    assert "A Premier Technological University of the Govt. of Puducherry" not in text
    assert "PUDUCHERRY TECHNOLOGICAL UNIVERSITY" in text
    assert "DIRECTORATE OF RESEARCH" in text
    assert "26CSE1001" in text
    assert "Test Scholar" in text
    # Logo is an embedded image XObject (not extractable as text).
    assert b"/Subtype /Image" in pdf_bytes or b"/Subtype/Image" in pdf_bytes


if __name__ == "__main__":
    test_eligible_candidates_pdf_header()
    print("PDF header test passed")
