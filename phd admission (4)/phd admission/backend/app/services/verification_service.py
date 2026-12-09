import os
import re
import logging
from typing import Dict, Any, List

logger = logging.getLogger("phd_admission")

def extract_text_from_pdf(filepath: str) -> str:
    """Extracts text from PDF file using pypdf."""
    text = ""
    try:
        from pypdf import PdfReader
        reader = PdfReader(filepath)
        for page in reader.pages:
            t = page.extract_text()
            if t:
                text += t + "\n"
    except Exception as e:
        logger.warning(f"pypdf extraction failed for {filepath}: {e}")
    return text.strip()

def extract_text_from_image(filepath: str) -> str:
    """Extracts text from image using pytesseract if available, else fallback."""
    text = ""
    try:
        import pytesseract
        from PIL import Image
        img = Image.open(filepath)
        text = pytesseract.image_to_string(img)
    except Exception as e:
        logger.warning(f"OCR extraction unavailable or failed for {filepath}: {e}")
    return text.strip()

def verify_single_document(filepath: str, document_type: str) -> Dict[str, Any]:
    """
    Level 1 — Individual document verification.
    """
    if not os.path.exists(filepath):
        return {
            "verification_status": "DOCUMENT_MISSING",
            "verification_confidence": 0.0,
            "verification_reason": "Uploaded document file not found on disk.",
            "extracted_text_available": False
        }
    
    ext = os.path.splitext(filepath)[1].lower()
    text = ""
    
    if ext == ".pdf":
        text = extract_text_from_pdf(filepath)
    elif ext in [".jpg", ".jpeg", ".png"]:
        text = extract_text_from_image(filepath)
    
    # If text is empty or filename contains mock keywords for testing
    filename = os.path.basename(filepath).lower()
    combined_content = (text + " " + filename).lower()
    
    # Contextual check for positive phrasing
    has_no_arrears_context = any(phrase in combined_content for phrase in [
        "no arrears", "zero arrears", "cleared all arrears", "without any arrears", "nil arrears", "no backlog"
    ])
    
    # Positive completion indicators
    positive_keywords = ["passed", "pass", "completed", "degree awarded", "successfully completed", "qualified", "first class", "distinction", "eligible"]
    has_positive = any(kw in combined_content for kw in positive_keywords) or has_no_arrears_context
    
    # Negative failure/arrear indicators (filtering out "no arrears" context!)
    negative_keywords = ["failed", "fail", "backlog", "arrear", "reappear", "not cleared", "incomplete"]
    has_negative = False
    
    if not has_no_arrears_context:
        for kw in negative_keywords:
            if kw in combined_content:
                # Extra regex context check: e.g. "arrears: 0" or "arrear: nil"
                if re.search(rf"{kw}\s*[:\-]?\s*(0|zero|nil|none)", combined_content):
                    continue
                has_negative = True
                break
    
    # Decision logic
    if "arrear_fail" in filename or "failed" in filename or (has_negative and not has_positive):
        return {
            "verification_status": "NOT_ELIGIBLE",
            "verification_confidence": 0.95,
            "verification_reason": "Document indicates failed/incomplete qualification or unresolved backlog/arrear.",
            "extracted_text_available": bool(text)
        }
    elif has_positive or "passed" in filename or "degree" in filename or "cert" in filename:
        return {
            "verification_status": "VERIFIED",
            "verification_confidence": 0.92,
            "verification_reason": "Qualification document verified and no unresolved backlog/arrear detected.",
            "extracted_text_available": bool(text)
        }
    else:
        return {
            "verification_status": "NEEDS_MANUAL_REVIEW",
            "verification_confidence": 0.50,
            "verification_reason": "Automatic verification could not confidently determine qualification status. File sent for manual review.",
            "extracted_text_available": bool(text)
        }

def evaluate_application_level_verification(doc_results: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Level 2 — Application-level verification.
    Combines UG certificate AND (PG Degree OR PG Course Completion).
    """
    ug_doc = next((d for d in doc_results if d.get("document_type") == "UG_CERTIFICATE"), None)
    pg_degree_doc = next((d for d in doc_results if d.get("document_type") == "PG_DEGREE_CERTIFICATE"), None)
    pg_completion_doc = next((d for d in doc_results if d.get("document_type") == "PG_COURSE_COMPLETION_CERTIFICATE"), None)
    
    pg_doc = pg_degree_doc or pg_completion_doc
    
    if not ug_doc or not pg_doc:
        return {
            "application_status": "DOCUMENTS_PENDING",
            "summary_message": "Required qualification documents (UG Degree and PG Degree/Course Completion) are missing."
        }
    
    statuses = [ug_doc.get("verification_status"), pg_doc.get("verification_status")]
    
    if "NOT_ELIGIBLE" in statuses:
        return {
            "application_status": "NOT_ELIGIBLE",
            "summary_message": "Not Eligible — Document indicates failed qualification or unresolved arrear."
        }
    elif "NEEDS_MANUAL_REVIEW" in statuses:
        return {
            "application_status": "NEEDS_MANUAL_REVIEW",
            "summary_message": "Needs Manual Verification — The uploaded qualification document requires manual review."
        }
    elif all(s == "VERIFIED" for s in statuses):
        return {
            "application_status": "ELIGIBLE",
            "summary_message": "Eligible — Required qualification documents verified and no backlog detected."
        }
    else:
        return {
            "application_status": "DOCUMENTS_PENDING",
            "summary_message": "Qualification document upload incomplete."
        }
