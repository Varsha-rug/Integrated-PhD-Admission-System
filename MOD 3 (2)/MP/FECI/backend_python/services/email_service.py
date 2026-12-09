"""
email_service.py
================
Builds department-wise interview call letter emails and PDFs for PhD admissions:
  - PTU official letterhead in the HTML body
  - Dynamic email date generated from system date
  - Dynamic department-wise interview schedule dates
  - Certificate verification details and reporting times
  - Research proposal and oral presentation instructions
  - Required original documents checklist (10 items + copies)
  - Identical official PDF attached to each email
  - Real SMTP sending with fallback storage in exports/sent_emails
"""

import os
import io
import re
import smtplib
import traceback
from datetime import datetime, timedelta
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.mime.base import MIMEBase
from email import encoders
from email.utils import parseaddr, formataddr
from pathlib import Path

from dotenv import load_dotenv

# Resolve .env path reliably
_ROOT_ENV_PATHS = [
    Path(__file__).resolve().parent.parent.parent / '.env',
    Path(__file__).resolve().parent.parent / '.env',
]

def get_smtp_config() -> dict:
    """Dynamically load and return current SMTP configuration from .env."""
    for p in _ROOT_ENV_PATHS:
        if p.exists():
            load_dotenv(dotenv_path=p, override=True)
            break

    host = os.getenv("SMTP_HOST", "smtp.gmail.com").strip()
    port = int(os.getenv("SMTP_PORT", 587))
    user = os.getenv("SMTP_USER", "").strip()
    password = os.getenv("SMTP_PASSWORD", "").strip()
    sender_name = os.getenv("SENDER_NAME", "PTU PhD Admission Cell").strip()

    is_placeholder = (
        not user
        or not password
        or "your-gmail" in user.lower()
        or "@example" in user.lower()
        or "your-gmail" in password.lower()
        or "app-password" in password.lower()
        or "placeholder" in password.lower()
    )

    return {
        "host": host,
        "port": port,
        "user": user,
        "password": password,
        "sender_name": sender_name,
        "is_configured": not is_placeholder,
    }


def verify_email_service_configuration() -> tuple[bool, str]:
    """
    Verifies if SMTP is configured with actual credentials in .env (not placeholders).
    Returns (is_configured, status_message).
    """
    cfg = get_smtp_config()
    if not cfg["user"]:
        return False, "SMTP_USER is not configured in .env."
    if not cfg["password"]:
        return False, "SMTP_PASSWORD is not configured in .env."
    if not cfg["is_configured"]:
        return False, f"SMTP credentials in .env are placeholder values (user: {cfg['user']}). Configure a valid SMTP_USER (your Gmail) and SMTP_PASSWORD (a 16-character Google App Password)."
    return True, f"SMTP configured for {cfg['user']} via {cfg['host']}:{cfg['port']}."


EMAIL_REGEX = re.compile(
    r"^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$"
)

def validate_recipient_email(email: str) -> tuple[bool, str]:
    """
    Validate that an email address is non-empty, has valid RFC 5322 syntax,
    and has a valid domain structure.
    Returns (is_valid, reason).
    """
    if email is None:
        return False, "Email address is missing (None)"
    if not isinstance(email, str):
        return False, f"Email address must be a string (received {type(email).__name__})"

    addr = email.strip()
    if not addr:
        return False, "Email address is blank or whitespace"

    if not EMAIL_REGEX.match(addr):
        return False, f"Invalid email format: '{addr}'"

    if ".." in addr or addr.startswith(".") or addr.endswith("."):
        return False, f"Malformed email address with consecutive or boundary dots: '{addr}'"

    parts = addr.split("@")
    if len(parts) != 2:
        return False, f"Invalid email address structure: '{addr}'"

    local_part, domain = parts[0], parts[1]
    if not local_part or not domain:
        return False, f"Missing local user or domain in email address: '{addr}'"

    domain_parts = domain.split(".")
    if len(domain_parts) < 2 or len(domain_parts[-1]) < 2:
        return False, f"Invalid domain name or TLD in email address: '{domain}'"

    # Filter out known dummy/unroutable test domains
    unroutable_domains = {"example.com", "test.com", "localhost", "sample.com", "invalid.com", "dummy.com", "nowhere.com"}
    if domain.lower() in unroutable_domains:
        return False, f"Dummy/unroutable domain: '{domain}'"

    placeholder_users = {"your-email", "your-gmail", "test", "dummy", "placeholder", "none", "null", "example", "nobody", "no-reply", "noreply"}
    if local_part.lower() in placeholder_users:
        return False, f"Placeholder username in email: '{local_part}'"

    return True, "Valid"



# ─────────────────────────────────────────────────────────────────────────────
#  Department Full Names & Schedule Mapping
# ─────────────────────────────────────────────────────────────────────────────

DEPT_FULL = {
    "CSE":          "Computer Science and Engineering",
    "CS":           "Computer Science",
    "IT":           "Information Technology",
    "ECE":          "Electronics and Communication Engineering",
    "EIE":          "Electronics and Instrumentation Engineering",
    "EI":           "Electronics and Instrumentation",
    "ME":           "Mechanical Engineering",
    "MEC":          "Mechanical Engineering",
    "Mechanical":   "Mechanical Engineering",
    "CHE":          "Chemistry",
    "MAT":          "Mathematics",
    "EEE":          "Electrical and Electronics Engineering",
    "PHY":          "Physics",
    "CHE":          "Chemistry",
    "Chemical":     "Chemical Engineering",
    "Civil":        "Civil Engineering",
    "CIV":          "Civil Engineering",
    "MAT":          "Mathematics",
    "ENG":          "English",
}

def _dept_full(code):
    return DEPT_FULL.get(code, code)

DEPARTMENT_SCHEDULE_MAP = {
    "CSE": {
        "day_offset": 5,
        "session": "Morning Session (09:30 AM - 01:00 PM)",
        "reporting_time": "09:00 AM",
        "venue": "Seminar Hall, Department of Computer Science & Engineering (Room 201)",
    },
    "CS": {
        "day_offset": 5,
        "session": "Afternoon Session (02:00 PM - 05:00 PM)",
        "reporting_time": "01:30 PM",
        "venue": "Conference Room, Department of Computer Science (Room 105)",
    },
    "IT": {
        "day_offset": 6,
        "session": "Morning Session (09:30 AM - 01:00 PM)",
        "reporting_time": "09:00 AM",
        "venue": "Seminar Hall, Department of Information Technology (Audio-Visual Hall)",
    },
    "ECE": {
        "day_offset": 7,
        "session": "Morning Session (09:30 AM - 01:00 PM)",
        "reporting_time": "09:00 AM",
        "venue": "Seminar Hall, Department of Electronics & Communication Engineering (Room 302)",
    },
    "EEE": {
        "day_offset": 7,
        "session": "Afternoon Session (02:00 PM - 05:00 PM)",
        "reporting_time": "01:30 PM",
        "venue": "Conference Hall, Department of Electrical & Electronics Engineering (Room 204)",
    },
    "Chemical": {
        "day_offset": 8,
        "session": "Morning Session (09:30 AM - 01:00 PM)",
        "reporting_time": "09:00 AM",
        "venue": "Seminar Hall, Department of Chemical Engineering",
    },
    "Civil": {
        "day_offset": 8,
        "session": "Afternoon Session (02:00 PM - 05:00 PM)",
        "reporting_time": "01:30 PM",
        "venue": "Conference Room, Department of Civil Engineering (Room 112)",
    },
    "Mechanical": {
        "day_offset": 9,
        "session": "Morning Session (09:30 AM - 01:00 PM)",
        "reporting_time": "09:00 AM",
        "venue": "Seminar Hall, Department of Mechanical Engineering",
    },
    "CHE": {
        "day_offset": 9,
        "session": "Afternoon Session (02:00 PM - 05:00 PM)",
        "reporting_time": "01:30 PM",
        "venue": "Seminar Room, Department of Chemistry",
    },
    "MAT": {
        "day_offset": 10,
        "session": "Morning Session (09:30 AM - 01:00 PM)",
        "reporting_time": "09:00 AM",
        "venue": "Seminar Room, Department of Mathematics",
    },
    "PHY": {
        "day_offset": 10,
        "session": "Morning Session (09:30 AM - 01:00 PM)",
        "reporting_time": "09:00 AM",
        "venue": "Seminar Room, Department of Physics (Room 202)",
    },
    "ENG": {
        "day_offset": 10,
        "session": "Afternoon Session (02:00 PM - 05:00 PM)",
        "reporting_time": "01:30 PM",
        "venue": "Language Lab, Department of English & Humanities (Room 108)",
    },
    "EI": {
        "day_offset": 11,
        "session": "Morning Session (09:30 AM - 01:00 PM)",
        "reporting_time": "09:00 AM",
        "venue": "Seminar Hall, Department of Electronics & Instrumentation (Room 101)",
    },
}

def get_department_schedule(dept_code: str) -> dict:
    """Generate dynamic dates from system date and department schedule."""
    info = DEPARTMENT_SCHEDULE_MAP.get(dept_code) or {
        "day_offset": 7,
        "session": "Morning Session (09:30 AM – 01:00 PM)",
        "reporting_time": "09:00 AM",
        "venue": f"Department of {_dept_full(dept_code)}, PTU Main Campus",
    }
    today = datetime.now()
    offset = info.get("day_offset", 7)
    interview_dt = today + timedelta(days=offset)
    if interview_dt.weekday() == 6:  # Sunday -> push to Monday
        interview_dt += timedelta(days=1)

    return {
        "dept_code": dept_code,
        "dept_full": _dept_full(dept_code),
        "email_date": today.strftime("%d-%m-%Y"),
        "email_date_text": today.strftime("%d %B %Y"),
        "interview_date": interview_dt.strftime("%d-%m-%Y"),
        "interview_date_text": interview_dt.strftime("%A, %d %B %Y"),
        "session": info["session"],
        "reporting_time": info["reporting_time"],
        "venue": info["venue"],
    }


# ─────────────────────────────────────────────────────────────────────────────
#  HTML Builder for Individual Candidate Interview Call Letter
# ─────────────────────────────────────────────────────────────────────────────

def build_candidate_html(candidate: dict, dept_candidates: list = None) -> str:
    """
    Builds the official department-specific PhD Interview Call Letter HTML.
    Includes:
      - Dynamic system date
      - Candidate details (name, app_id, email, department, caste)
      - Certificate verification venue & reporting time
      - Interview schedule
      - Research proposal & presentation guidelines
      - Checklist of 10 required original documents
    """
    dept = candidate.get("department") or candidate.get("category") or "PHD"
    cid  = candidate.get("applicantId") or candidate.get("applicant_id") or candidate.get("candidateId", "—")
    name = candidate.get("name", "Candidate")
    email = candidate.get("email") or candidate.get("mail_id") or "—"
    caste = candidate.get("caste") or candidate.get("category") or "GENERAL"
    score = candidate.get("entranceExamScore")
    if score is None:
        score = candidate.get("entranceScore", "—")

    sched = get_department_schedule(dept)
    email_date = sched["email_date_text"]
    interview_date = sched["interview_date_text"]
    reporting_time = sched["reporting_time"]
    session_time = sched["session"]
    venue = sched["venue"]
    dept_full = sched["dept_full"]

    ref_suffix = str(cid)[-4:] if len(str(cid)) >= 4 else "001"
    ref_no = f"PTU/PhD-Adm/2026-27/{dept}/{ref_suffix}"

    return f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Interview Call Letter — {cid}</title>
<style>
  @page {{ size: a4 portrait; margin: 8mm 12mm 8mm 12mm; }}
  body {{ margin: 0; padding: 0; font-family: Arial, Helvetica, sans-serif; background-color: #ffffff; color: #1e293b; font-size: 9.5pt; line-height: 1.4; }}
  .wrapper {{ width: 100%; max-width: 100%; margin: 0; padding: 0; background-color: #ffffff; border: none; }}
  .header-band {{ background-color: #003087; color: #ffffff; padding: 12px 18px; text-align: center; }}
  .univ-title {{ font-size: 14pt; font-weight: bold; letter-spacing: 0.5px; margin: 0 0 2px 0; color: #ffffff; }}
  .univ-sub {{ font-size: 8.2pt; color: #dbeafe; margin: 0; }}
  .gold-divider {{ height: 3px; background-color: #f59e0b; }}
  .content {{ padding: 10px 14px; }}
  .meta-table {{ width: 100%; margin-bottom: 8px; font-size: 9pt; }}
  .meta-table td {{ padding: 2px 0; }}
  .to-block {{ background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #003087; padding: 8px 12px; margin: 8px 0; font-size: 9pt; line-height: 1.35; }}
  .subject {{ font-size: 10pt; font-weight: bold; color: #003087; margin: 8px 0 6px 0; text-decoration: underline; text-align: center; }}
  .intro-text {{ font-size: 9.2pt; margin-bottom: 8px; text-align: justify; line-height: 1.35; }}
  .section-title {{ font-size: 9.8pt; font-weight: bold; color: #003087; background-color: #eff6ff; padding: 5px 8px; border-left: 3px solid #1d4ed8; margin-top: 10px; margin-bottom: 6px; }}
  .schedule-table {{ width: 100%; margin-bottom: 8px; font-size: 8.8pt; }}
  .schedule-table td {{ padding: 4px 8px; border: 1px solid #cbd5e1; }}
  .schedule-table td.label {{ font-weight: bold; background-color: #f8fafc; width: 30%; color: #334155; }}
  .schedule-table td.value {{ background-color: #ffffff; font-weight: 500; }}
  .page-break {{ page-break-before: always; }}
  .instruction-list {{ margin: 4px 0 8px 16px; padding: 0; font-size: 8.8pt; line-height: 1.35; }}
  .instruction-list li {{ margin-bottom: 3px; }}
  .note-box {{ background-color: #fffbeb; border: 1px solid #fde68a; border-left: 4px solid #f59e0b; padding: 6px 10px; font-size: 8.5pt; color: #92400e; margin: 8px 0; }}
  .req-table {{ width: 100%; margin-top: 4px; margin-bottom: 6px; font-size: 8pt; line-height: 1.25; }}
  .req-table td {{ border: 1px solid #64748b; padding: 3px 6px; vertical-align: top; }}
  .req-num {{ width: 22px; text-align: center; font-weight: bold; color: #1e293b; }}
  .req-check {{ width: 28px; }}
  .mandate-note {{ font-size: 7.8pt; color: #1e293b; margin: 6px 0 8px 0; line-height: 1.3; text-align: justify; }}
  .sign-table {{ width: 100%; margin-top: 10px; font-size: 8.8pt; }}
  .footer-band {{ background-color: #003087; color: #93c5fd; text-align: center; font-size: 7.5pt; padding: 6px; margin-top: 10px; }}

  @media only screen and (max-width: 600px) {{
    body {{ font-size: 13px !important; line-height: 1.45 !important; }}
    .content {{ padding: 8px 10px !important; }}
    .header-band {{ padding: 12px 14px !important; }}
    .univ-title {{ font-size: 15px !important; }}
    .univ-sub {{ font-size: 10.5px !important; }}
    .to-block {{ font-size: 12px !important; padding: 8px 10px !important; }}
    .subject {{ font-size: 13px !important; }}
    .section-title {{ font-size: 13px !important; }}
    .schedule-table td {{ font-size: 12px !important; padding: 5px 6px !important; }}
    .instruction-list {{ font-size: 12px !important; }}
    .req-table td {{ font-size: 11px !important; padding: 4px 5px !important; }}
    .mandate-note {{ font-size: 11px !important; }}
    .sign-table {{ font-size: 12px !important; }}
  }}
</style>
</head>
<body>
<div class="wrapper">
  <!-- University Header Letterhead -->
  <div class="header-band">
    <div class="univ-title">PONDICHERRY TECHNOLOGICAL UNIVERSITY</div>
    <div class="univ-sub">(A Government of Puducherry Institution &bull; Accredited by NAAC with &lsquo;A&rsquo; Grade)</div>
    <div class="univ-sub">Pillaichavady, Puducherry &ndash; 605 014, India</div>
    <div style="font-size: 8.5pt; font-weight: bold; color: #fef08a; margin-top: 2px;">Office of Academic Research &bull; Ph.D. Admission Committee 2026&ndash;27</div>
  </div>
  <div class="gold-divider"></div>

  <div class="content">
    <!-- Reference and Dynamic System Date -->
    <table class="meta-table">
      <tr>
        <td style="text-align: left;"><b>Ref. No.:</b> {ref_no}</td>
        <td style="text-align: right;"><b>Date:</b> {email_date}</td>
      </tr>
    </table>

    <!-- Candidate Identification Block -->
    <div class="to-block">
      <b>To:</b><br>
      <b>{name}</b><br>
      <b>Applicant ID:</b> {cid} &nbsp;|&nbsp; <b>Category:</b> {caste}<br>
      <b>Department:</b> {dept_full} ({dept})<br>
      <b>Registered Email:</b> {email} &nbsp;|&nbsp; <b>Entrance Mark:</b> {score}
    </div>

    <!-- Official Subject Line -->
    <div class="subject">
      CALL LETTER FOR Ph.D. INTERVIEW &amp; CERTIFICATE VERIFICATION (ACADEMIC YEAR 2026&ndash;27)
    </div>

    <!-- Invitation Message -->
    <div class="intro-text">
      Dear Candidate,<br>
      We are pleased to inform you that based on your performance in the Ph.D. Entrance Examination 2026&ndash;27,
      you have qualified and are hereby shortlisted to appear for the <b>Certificate Verification and Interview / Oral Presentation</b>
      for admission to the Ph.D. Program in the <b>Department of {dept_full}</b> at Pondicherry Technological University.
    </div>

    <!-- Section 1: Certificate Verification Details -->
    <div class="section-title">1. CERTIFICATE VERIFICATION &amp; REPORTING DETAILS</div>
    <table class="schedule-table">
      <tr>
        <td class="label">Verification Venue</td>
        <td class="value">{venue}</td>
      </tr>
      <tr>
        <td class="label">Reporting Time</td>
        <td class="value"><b>{reporting_time} Sharp</b> (30 minutes prior to session start)</td>
      </tr>
      <tr>
        <td class="label">Verification Process</td>
        <td class="value">Physical scrutiny and authentication of all original educational, community, identity, and employment credentials prior to the interview.</td>
      </tr>
    </table>

    <!-- Section 2: Department-Wise Interview Schedule -->
    <div class="section-title">2. INTERVIEW &amp; ORAL PRESENTATION SCHEDULE</div>
    <table class="schedule-table">
      <tr>
        <td class="label">Department</td>
        <td class="value"><b>{dept_full} ({dept})</b></td>
      </tr>
      <tr>
        <td class="label">Interview Date</td>
        <td class="value"><b>{interview_date}</b></td>
      </tr>
      <tr>
        <td class="label">Scheduled Session</td>
        <td class="value">{session_time}</td>
      </tr>
      <tr>
        <td class="label">Interview Venue</td>
        <td class="value">{venue}</td>
      </tr>
      <tr>
        <td class="label">Interview Committee</td>
        <td class="value">Departmental Doctoral Selection Committee, PTU</td>
      </tr>
    </table>

    <!-- Page Break to cleanly separate Schedule and Instructions/Checklist -->
    <div class="page-break"></div>

    <!-- Section 3: Research Proposal & Presentation Instructions -->
    <div class="section-title">3. RESEARCH PROPOSAL &amp; PRESENTATION INSTRUCTIONS</div>
    <ol class="instruction-list">
      <li><b>Research Proposal Write-Up:</b> You must bring <b>two printed copies</b> of a brief Research Proposal / Statement of Purpose (500&ndash;1000 words / 2&ndash;3 pages) detailing:
        <ul style="margin: 2px 0 2px 14px;">
          <li>Proposed Research Area, Domain, and Problem Statement</li>
          <li>Research Objectives and Proposed Methodology / Work Plan</li>
          <li>Expected Research Contributions and Key Literature References</li>
        </ul>
      </li>
      <li><b>PowerPoint Presentation:</b> Prepare a concise <b>10-minute presentation</b> (maximum 8&ndash;10 slides) to present before the Interview Committee summarizing your academic background, research interests, and proposed topic.</li>
      <li><b>Technical Viva:</b> The interview committee will assess your conceptual depth in core PG subject fundamentals and research aptitude.</li>
    </ol>

    <!-- Section 4: Required Documents (Checklist) -->
    <div class="section-title">4. REQUIRED DOCUMENTS (CHECKLIST)</div>
    <table class="req-table">
      <tbody>
        <tr>
          <td class="req-num">1.</td>
          <td>High School/Higher Secondary Certificate/Birth Certificate for verification of Date of Birth</td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">2.</td>
          <td>H.Sc. Mark sheet</td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">3.</td>
          <td>B.E /B.Tech/ B.Sc/ B.A Degree Certificate</td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">4.</td>
          <td>M.E/M.Tech./M.Sc/MCA/M.A Degree Certificate</td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">5.</td>
          <td>PG Mark sheets</td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">6.</td>
          <td>Transfer Certificate &amp; Conduct Certificate</td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">7.</td>
          <td>Residence Certificate to claim Puducherry U.T (to be endorsed/obtained on or after 24.08.2023)</td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">8.</td>
          <td>Community / Freedom Fighter / Ex-Serviceman/ Person with Disabilities/Sports certificates, if applicable</td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">9.</td>
          <td>Research proposal not exceeding 2 pages. (8 copies)</td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">10.</td>
          <td>Reprint of Research Publications (if any)</td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">11.</td>
          <td><em><b>Additional Documents For Part Time candidates only:</b></em></td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">12.</td>
          <td>No Objection Certificate as given in Form(i) (attached)</td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">13.</td>
          <td>
            Experience Certificate as given in Form(ii)<br>
            <em>(Experience will be counted after obtaining qualifying degree (PG))</em>
          </td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">14.</td>
          <td>Proof of AICTE affiliation of Institute / Centrally Funded Research Institute candidates</td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">15.</td>
          <td>
            <em><b>Additional Documents For Other state candidates who claim OBC (if applicable)</b></em><br>
            <em>To claim OBC status, non creamy layer OBC certificate dated on or after 24.08.2023 is to be produced.</em>
          </td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">16.</td>
          <td>
            <em><b>Additional Document for candidates who have applied under Foreign Nationals (FN):</b></em><br>
            <em>Sponsorship certificate by Government of India or respective Government on exchange programme.</em>
          </td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">17.</td>
          <td>
            <em><b>Additional Comments/ Remarks:</b></em><br>
            <em>1. Polytechnic/school candidates considered for Full-Time mode only &bull; 2. Part-time candidates considered only if Institute is recognized PTU Research Centre &bull; 3. Coursework in PTU campus offline.</em>
          </td>
          <td class="req-check"></td>
        </tr>
      </tbody>
    </table>

    <div class="mandate-note">
      Please note that any request for change in the date and time of interview will not be entertained. If you do not report for the interview as per the schedule indicated above or if you do not submit all necessary documents your candidature for admission will stand cancelled.
    </div>

    <!-- Official Signature Block -->
    <table class="sign-table">
      <tr>
        <td style="width: 50%;"></td>
        <td style="text-align: right;">
          <b>Yours faithfully,</b><br><br>
          <b>Dean (Academic Research) &amp; Convener</b><br>
          Ph.D. Admission Committee<br>
          Pondicherry Technological University
        </td>
      </tr>
    </table>
  </div>

  <!-- Bottom Footer Banner -->
  <div class="footer-band">
    Pondicherry Technological University &bull; Ph.D. Admissions 2026&ndash;27 &bull; Official Computer-Generated Communication
  </div>
</div>
</body>
</html>"""


# ─────────────────────────────────────────────────────────────────────────────
#  PDF Generator
# ─────────────────────────────────────────────────────────────────────────────

def generate_pdf(html_string: str) -> bytes:
    """Convert HTML string to PDF bytes using xhtml2pdf."""
    try:
        from xhtml2pdf import pisa
        buf = io.BytesIO()
        pisa_status = pisa.CreatePDF(html_string, dest=buf, encoding="utf-8")
        if pisa_status.err:
            raise RuntimeError(f"xhtml2pdf reported errors: {pisa_status.err}")
        return buf.getvalue()
    except ImportError:
        raise ImportError(
            "xhtml2pdf is not installed. Please install xhtml2pdf."
        )


# ─────────────────────────────────────────────────────────────────────────────
#  SMTP / Dispatch Sender
# ─────────────────────────────────────────────────────────────────────────────

def send_email(
    to_addr,
    subject: str,
    html_body: str,
    pdf_bytes: bytes,
    pdf_filename: str = "interview_call_letter.pdf",
    to_display: str = None,
) -> dict:
    """
    Sends an email with attached PDF.
    Supports single recipient (str) or multiple recipients (list of str, or comma-separated str).
    When multiple recipients are provided, all are populated in the 'To' header (or to_display)
    and delivered in a single broadcast.
    Saves a persistent copy of the PDF and HTML to exports/sent_emails.
    Sends via authenticated SMTP if configured.
    Returns:
      {
        "delivered": bool,
        "status": "Sent" | "Failed",
        "mode": str,
        "to": str,
        "file": str,
        "error": str | None,
        "refused": dict
      }
    """
    # 0. Normalize and extract envelope recipients and To header
    if isinstance(to_addr, list):
        envelope_recipients = [parseaddr(a)[1].strip() for a in to_addr if parseaddr(a)[1].strip()]
        to_header = to_display if to_display else ", ".join(to_addr)
        to_repr = ", ".join(envelope_recipients)
    else:
        parts = [p.strip() for p in to_addr.split(",") if p.strip()]
        envelope_recipients = [parseaddr(p)[1].strip() for p in parts if parseaddr(p)[1].strip()]
        to_header = to_display if to_display else to_addr
        to_repr = ", ".join(envelope_recipients)

    # 1. Save copy to disk in exports/sent_emails for archival/audit
    export_dir = Path(__file__).resolve().parent.parent / "exports" / "sent_emails"
    export_dir.mkdir(parents=True, exist_ok=True)

    base_name = Path(pdf_filename).stem
    safe_name = "".join(c if c.isalnum() or c in ("-", "_") else "_" for c in base_name)
    pdf_file_path = export_dir / f"{safe_name}.pdf"
    html_file_path = export_dir / f"{safe_name}.html"

    try:
        with open(pdf_file_path, "wb") as f:
            f.write(pdf_bytes)
        with open(html_file_path, "w", encoding="utf-8") as f:
            f.write(html_body)
    except Exception as io_err:
        print(f"[FILE ARCHIVE WARNING] Could not write archive files: {io_err}")

    # 2. Check email service configuration
    cfg = get_smtp_config()
    is_configured, config_msg = verify_email_service_configuration()

    if not is_configured:
        print(f"[EMAIL SERVICE ERROR] Cannot send to {to_repr}: {config_msg}")
        return {
            "delivered": False,
            "status": "Failed",
            "mode": "Unconfigured",
            "to": to_repr,
            "file": str(pdf_file_path),
            "error": f"Email service not configured: {config_msg}",
        }

    # 3. Build MIME Message
    try:
        msg = MIMEMultipart("mixed")
        msg["From"]    = f"{cfg['sender_name']} <{cfg['user']}>"
        msg["To"]      = to_header
        msg["Subject"] = subject

        alt_part = MIMEMultipart("alternative")
        alt_part.attach(MIMEText(html_body, "html", "utf-8"))
        msg.attach(alt_part)

        part = MIMEBase("application", "pdf")
        part.set_payload(pdf_bytes)
        encoders.encode_base64(part)
        part.add_header("Content-Disposition", f'attachment; filename="{pdf_filename}"')
        msg.attach(part)

        # 4. Transmit via SMTP
        with smtplib.SMTP(cfg["host"], cfg["port"], timeout=20) as server:
            server.ehlo()
            server.starttls()
            server.ehlo()
            server.login(cfg["user"], cfg["password"])
            refused = server.sendmail(cfg["user"], envelope_recipients, msg.as_string())

            if refused and len(refused) == len(envelope_recipients):
                err_text = f"All recipients were refused by SMTP server: {refused}"
                print(f"[SMTP REFUSED] {err_text}")
                return {
                    "delivered": False,
                    "status": "Failed",
                    "mode": "Refused",
                    "to": to_repr,
                    "file": str(pdf_file_path),
                    "error": err_text,
                    "refused": refused,
                }

        print(f"[SMTP DELIVERED] Email delivered successfully to {len(envelope_recipients)} recipient(s): {to_repr}")
        return {
            "delivered": True,
            "status": "Sent",
            "mode": "SMTP Delivered",
            "to": to_repr,
            "file": str(pdf_file_path),
            "error": None,
            "refused": refused if 'refused' in locals() and refused else {},
        }

    except smtplib.SMTPAuthenticationError as auth_err:
        err_msg = f"SMTP Authentication failed for {cfg['user']}: Check your email address or app password ({auth_err})"
        print(f"[SMTP AUTH ERROR] {err_msg}")
        return {
            "delivered": False,
            "status": "Failed",
            "mode": "Auth Failed",
            "to": to_repr,
            "file": str(pdf_file_path),
            "error": err_msg,
        }
    except smtplib.SMTPConnectError as conn_err:
        err_msg = f"Failed to connect to SMTP server {cfg['host']}:{cfg['port']}: {conn_err}"
        print(f"[SMTP CONNECT ERROR] {err_msg}")
        return {
            "delivered": False,
            "status": "Failed",
            "mode": "Connect Failed",
            "to": to_repr,
            "file": str(pdf_file_path),
            "error": err_msg,
        }
    except smtplib.SMTPException as smtp_err:
        err_msg = f"SMTP protocol error while sending to {to_repr}: {smtp_err}"
        print(f"[SMTP PROTOCOL ERROR] {err_msg}")
        return {
            "delivered": False,
            "status": "Failed",
            "mode": "Protocol Error",
            "to": to_repr,
            "file": str(pdf_file_path),
            "error": err_msg,
        }
    except Exception as e:
        err_msg = f"Failed to send email to {to_repr}: {type(e).__name__} - {e}"
        print(f"[SMTP ERROR] {err_msg}")
        return {
            "delivered": False,
            "status": "Failed",
            "mode": "Failed",
            "to": to_repr,
            "file": str(pdf_file_path),
            "error": err_msg,
        }


# ─────────────────────────────────────────────────────────────────────────────
#  Public Batch & Single Entrypoints
# ─────────────────────────────────────────────────────────────────────────────

def send_candidate_call_letter(candidate: dict, dept_candidates: list = None) -> dict:
    """Send interview call letter to an individual candidate."""
    to_email = (candidate.get("email") or candidate.get("mail_id") or "").strip()
    is_valid, reason = validate_recipient_email(to_email)
    if not is_valid:
        raise ValueError(f"Recipient email '{to_email}' is invalid: {reason}")

    cid  = candidate.get("applicantId") or candidate.get("applicant_id") or candidate.get("candidateId", "UNKNOWN")
    name = candidate.get("name", "Candidate")
    dept = candidate.get("department") or candidate.get("category") or "PHD"

    sched = get_department_schedule(dept)
    candidate["interviewDate"] = sched["interview_date"]
    candidate["interviewStartTime"] = sched["reporting_time"]
    candidate["interviewSession"] = sched["session"]
    candidate["interviewVenue"] = sched["venue"]

    html = build_candidate_html(candidate, dept_candidates)
    pdf  = generate_pdf(html)

    subject = f"Interview Call Letter — Ph.D. Admissions 2026–27 | {dept} | {name} ({cid})"
    pdf_name = f"PTU_PhD_Call_Letter_{cid}_{dept}.pdf"

    res = send_email(to_email, subject, html, pdf, pdf_name)
    if not res.get("delivered"):
        raise RuntimeError(res.get("error") or "Failed to deliver email to candidate via SMTP.")

    return {
        "sent_to": to_email,
        "candidate": name,
        "applicant_id": cid,
        "department": dept,
        "mode": res.get("mode"),
        "status": "Sent",
    }


def send_all_eligible_call_letters() -> dict:
    """
    Fetch all eligible candidates from MongoDB (candidates collection in feci)
    based on the dynamic formula: Candidate Mark > (Highest Mark / 2) per department.
    Validates each email address and sends interview call letters via SMTP
    only to valid recipients.
    Skips invalid or missing email addresses with itemized reasons.
    Logs sending errors clearly and verifies actual SMTP response.
    Never reports success unless the email service confirms successful sending.
    """
    from database import get_feci_db
    from config import DEPARTMENTS
    from services.candidate_mapper import fetch_candidates, format_eligible_candidate

    db = get_feci_db()
    raw = fetch_candidates(db)
    if not raw:
        return {
            "success": False,
            "totalEligible": 0,
            "sentCount": 0,
            "failedCount": 0,
            "skippedCount": 0,
            "smtpConfigured": False,
            "departmentsCovered": [],
            "message": "No candidate records found in the database (feci.candidates).",
            "details": [],
            "failures": [],
            "skipped": [],
        }

    def _parse_score(c):
        s = c.get("entranceExamScore") if c.get("entranceExamScore") is not None else c.get("entranceScore")
        if s is None or s == "":
            return None
        try:
            return float(s)
        except (ValueError, TypeError):
            return None

    working_set = [format_eligible_candidate(a) for a in raw]
    eligible = []

    # Check each department defined in config, plus any in working_set
    all_depts = list(dict.fromkeys(DEPARTMENTS + [c["department"] for c in working_set if c.get("department")]))

    for dept in all_depts:
        dept_all = [c for c in working_set if c.get("department") == dept]
        scores = [_parse_score(c) for c in dept_all if _parse_score(c) is not None]
        highest = max(scores) if scores else 0.0
        cutoff = highest / 2.0  # Formula: Highest Mark / 2

        for c in dept_all:
            score_val = _parse_score(c)
            # Formula: Candidate Mark > (Highest Mark / 2)
            if score_val is not None and highest > 0 and score_val > cutoff:
                c["eligibilityStatus"] = "Eligible"
                c["interviewStatus"] = "Selected"
                c["highestScore"] = highest
                c["cutoff"] = cutoff
                eligible.append(c)

    # In case there are candidates explicitly marked eligible outside the dept score list
    existing_ids = {(c.get("applicantId"), c.get("department")) for c in eligible}
    for c in working_set:
        key = (c.get("applicantId"), c.get("department"))
        if key not in existing_ids and (c.get("eligibilityStatus") == "Eligible" or c.get("eligibility") == "ELIGIBLE"):
            eligible.append(c)
            existing_ids.add(key)

    if not eligible:
        return {
            "success": False,
            "totalEligible": 0,
            "sentCount": 0,
            "failedCount": 0,
            "skippedCount": 0,
            "smtpConfigured": False,
            "departmentsCovered": [],
            "message": "No eligible candidates found based on the cutoff formula (Candidate Mark > Highest Mark / 2).",
            "details": [],
            "failures": [],
            "skipped": [],
        }

    # 1. Verify email service configuration
    is_configured, config_msg = verify_email_service_configuration()
    print(f"[EMAIL SERVICE CONFIG STATUS] Configured: {is_configured} | {config_msg}")

    sent_results = []
    failed_results = []
    skipped_results = []
    departments_set = set()

    for cand in eligible:
        cid = cand.get("applicantId") or cand.get("applicant_id") or cand.get("candidateId", "UNKNOWN")
        name = cand.get("name", "Candidate")
        raw_email = cand.get("email") if cand.get("email") is not None else cand.get("mail_id")
        dept = cand.get("department") or cand.get("category") or "PHD"
        departments_set.add(dept)

        # 2. Validate email address
        is_valid, validation_reason = validate_recipient_email(raw_email)
        if not is_valid:
            print(f"[EMAIL VALIDATION SKIPPED] {cid} ({name}, {dept}) skipped: {validation_reason}")
            skipped_results.append({
                "applicantId": cid,
                "name": name,
                "department": dept,
                "email": raw_email or "(missing)",
                "status": "Skipped",
                "reason": validation_reason,
            })
            continue

        email = raw_email.strip()

        # 3. If email service is not configured, do not attempt to send; record as failure
        if not is_configured:
            err_text = f"Email service not configured: {config_msg}"
            print(f"[EMAIL SEND FAILED] {cid} ({name}, {email}) failed: {err_text}")
            failed_results.append({
                "applicantId": cid,
                "name": name,
                "email": email,
                "department": dept,
                "status": "Failed",
                "error": err_text,
            })
            continue

        # 4. Attempt sending email via verified SMTP
        try:
            sched = get_department_schedule(dept)
            cand["interviewDate"] = sched["interview_date"]
            cand["interviewStartTime"] = sched["reporting_time"]
            cand["interviewSession"] = sched["session"]
            cand["interviewVenue"] = sched["venue"]

            html = build_candidate_html(cand)
            pdf = generate_pdf(html)

            subject = f"Interview Call Letter — Ph.D. Admissions 2026–27 | {dept} | {name} ({cid})"
            pdf_name = f"PTU_PhD_Call_Letter_{cid}_{dept}.pdf"

            dispatch_res = send_email(email, subject, html, pdf, pdf_name)
            if dispatch_res.get("delivered"):
                sent_results.append({
                    "applicantId": cid,
                    "name": name,
                    "email": email,
                    "department": dept,
                    "interviewDate": sched["interview_date"],
                    "status": "Sent",
                    "mode": dispatch_res.get("mode", "SMTP Delivered"),
                })
            else:
                err_text = dispatch_res.get("error") or "SMTP delivery failed"
                print(f"[EMAIL SEND FAILED] {cid} ({name}, {email}) failed: {err_text}")
                failed_results.append({
                    "applicantId": cid,
                    "name": name,
                    "email": email,
                    "department": dept,
                    "status": "Failed",
                    "error": err_text,
                })
        except Exception as err:
            err_text = str(err)
            print(f"[EMAIL SEND EXCEPTION] {cid} ({name}, {email}): {err_text}")
            failed_results.append({
                "applicantId": cid,
                "name": name,
                "email": email,
                "department": dept,
                "status": "Failed",
                "error": err_text,
            })

    # 5. Success is strictly based on whether confirmed emails were sent
    total_eligible = len(eligible)
    sent_count = len(sent_results)
    failed_count = len(failed_results)
    skipped_count = len(skipped_results)

    success = (sent_count > 0)

    if not is_configured:
        message = f"Email service is not configured. 0 of {total_eligible} call letters sent ({failed_count} failed, {skipped_count} skipped). Please set valid SMTP_USER and SMTP_PASSWORD in .env."
    elif sent_count == 0:
        message = f"No emails were sent. 0 of {total_eligible} delivered ({failed_count} failed, {skipped_count} skipped). Please check email server logs."
    elif failed_count > 0 or skipped_count > 0:
        message = f"Delivered call letters to {sent_count} candidate(s) via SMTP. ({failed_count} failed, {skipped_count} skipped)."
    else:
        message = f"Successfully delivered interview call letters to all {sent_count} eligible candidate(s) via SMTP across {len(departments_set)} department(s)."

    return {
        "success": success,
        "totalEligible": total_eligible,
        "sentCount": sent_count,
        "failedCount": failed_count,
        "skippedCount": skipped_count,
        "smtpConfigured": is_configured,
        "departmentsCovered": sorted(list(departments_set)),
        "message": message,
        "details": sent_results,
        "failures": failed_results,
        "skipped": skipped_results,
    }


def send_admin_schedule(admin_email: str, departments_data: dict) -> dict:
    """Send the full department-wise schedule to an admin email address."""
    if not admin_email:
        raise ValueError("Admin email address is required.")

    is_valid, reason = validate_recipient_email(admin_email)
    if not is_valid:
        raise ValueError(f"Admin email '{admin_email}' is invalid: {reason}")

    # Minimal admin schedule view
    dept_labels = ", ".join(k for k in departments_data if departments_data[k])
    subject = f"PhD Admissions 2026–27 — Complete Interview Schedule ({dept_labels})"
    pdf_name = "PTU_PhD_Interview_Schedule_All_Departments.pdf"

    html = f"""<!DOCTYPE html><html><head><meta charset='utf-8'></head><body>
    <h2>Pondicherry Technological University &bull; PhD Admissions 2026&ndash;27</h2>
    <h3>Department-Wise Interview Schedule</h3>
    <p>Dear Administrator, please find attached the comprehensive schedule.</p>
    </body></html>"""
    pdf = generate_pdf(html)

    res = send_email(admin_email, subject, html, pdf, pdf_name)
    if not res.get("delivered"):
        raise RuntimeError(res.get("error") or "Failed to deliver schedule to admin email.")

    total = sum(len(v) for v in departments_data.values())
    return {
        "sent_to": admin_email,
        "departments": list(departments_data.keys()),
        "total_candidates": total,
        "mode": res.get("mode", "SMTP Delivered"),
        "status": "Sent",
    }


# ─────────────────────────────────────────────────────────────────────────────
#  Director-to-HOD & HOD Broadcast Infrastructure
# ─────────────────────────────────────────────────────────────────────────────

DEFAULT_DEPARTMENT_HODS = {
    "CSE": {
        "name": "Dr. E. Sivasankar",
        "designation": "Professor & Head",
        "email": os.getenv("HOD_EMAIL_CSE", "hod.cse@ptu.edu.in"),
    },
    "CS": {
        "name": "Dr. K. Sathiyamurthy",
        "designation": "Associate Professor & Head",
        "email": os.getenv("HOD_EMAIL_CS", "hod.cs@ptu.edu.in"),
    },
    "IT": {
        "name": "Dr. G. Zayaraz",
        "designation": "Professor & Head",
        "email": os.getenv("HOD_EMAIL_IT", "hod.it@ptu.edu.in"),
    },
    "ECE": {
        "name": "Dr. G. Sivaradje",
        "designation": "Professor & Head",
        "email": os.getenv("HOD_EMAIL_ECE", "hod.ece@ptu.edu.in"),
    },
    "EEE": {
        "name": "Dr. S. Jeevananthan",
        "designation": "Professor & Head",
        "email": os.getenv("HOD_EMAIL_EEE", "hod.eee@ptu.edu.in"),
    },
    "Chemical": {
        "name": "Dr. R. Sridhar",
        "designation": "Professor & Head",
        "email": os.getenv("HOD_EMAIL_CHEMICAL", "hod.che@ptu.edu.in"),
    },
    "Civil": {
        "name": "Dr. S. Kothandaraman",
        "designation": "Professor & Head",
        "email": os.getenv("HOD_EMAIL_CIVIL", "hod.civil@ptu.edu.in"),
    },
    "Mechanical": {
        "name": "Dr. B. Prabu",
        "designation": "Professor & Head",
        "email": os.getenv("HOD_EMAIL_MECHANICAL", "hod.mech@ptu.edu.in"),
    },
    "CHE": {
        "name": "Dr. S. Priya",
        "designation": "Professor & Head",
        "email": os.getenv("HOD_EMAIL_CHE", "hod.che@ptu.edu.in"),
    },
    "MAT": {
        "name": "Dr. P. Venkatesh",
        "designation": "Professor & Head",
        "email": os.getenv("HOD_EMAIL_MAT", "hod.mat@ptu.edu.in"),
    },
    "PHY": {
        "name": "Dr. R. Kannan",
        "designation": "Professor & Head",
        "email": os.getenv("HOD_EMAIL_PHY", "hod.phy@ptu.edu.in"),
    },
    "ENG": {
        "name": "Dr. K. Elango",
        "designation": "Professor & Head",
        "email": os.getenv("HOD_EMAIL_ENG", "hod.eng@ptu.edu.in"),
    },
    "EI": {
        "name": "Dr. M. Thirumaran",
        "designation": "Professor & Head",
        "email": os.getenv("HOD_EMAIL_EI", "hod.eie@ptu.edu.in"),
    },
}


def get_all_department_hods() -> dict:
    """Retrieve HOD information for all departments, merged with MongoDB overrides."""
    from database import get_feci_db
    result = {k: dict(v) for k, v in DEFAULT_DEPARTMENT_HODS.items()}
    try:
        db = get_feci_db()
        doc = db["process_status"].find_one({"_id": "department_hods"})
        if doc and "hods" in doc and isinstance(doc["hods"], dict):
            for dept, custom_info in doc["hods"].items():
                if dept in result:
                    result[dept].update(custom_info)
                else:
                    result[dept] = custom_info
    except Exception as e:
        print(f"[HOD FETCH WARN] Could not read custom HODs: {e}")

    default_env_email = os.getenv("DEFAULT_HOD_EMAIL")
    if default_env_email:
        for dept in result:
            if not result[dept].get("is_customized"):
                result[dept]["email"] = default_env_email

    return result


def get_department_hod(department: str) -> dict:
    """Get HOD info for a specific department."""
    all_hods = get_all_department_hods()
    return all_hods.get(department) or {
        "name": f"Head of Department ({department})",
        "designation": "Professor & Head",
        "email": os.getenv(f"HOD_EMAIL_{department.upper()}", f"hod.{department.lower()}@ptu.edu.in"),
    }


def update_department_hod(department: str, email: str, name: str = None, designation: str = None) -> dict:
    """Update and persist an HOD's email and details."""
    from database import get_feci_db
    is_valid, reason = validate_recipient_email(email)
    if not is_valid:
        raise ValueError(f"Invalid HOD email: {reason}")

    current = get_department_hod(department)
    update_data = {
        "email": email.strip(),
        "name": name.strip() if name else current.get("name"),
        "designation": designation.strip() if designation else current.get("designation"),
        "is_customized": True,
        "updatedAt": datetime.now().isoformat(),
    }

    try:
        db = get_feci_db()
        db["process_status"].update_one(
            {"_id": "department_hods"},
            {"$set": {f"hods.{department}": update_data}},
            upsert=True,
        )
    except Exception as e:
        print(f"[HOD SAVE WARN] Could not save HOD in MongoDB: {e}")

    current.update(update_data)
    return current


def build_hod_eligible_list_html(dept_code: str, hod_info: dict, candidates: list) -> str:
    """
    Builds the official communication HTML from the Director to the Head of Department (HOD).
    Includes:
      - University official header
      - Addressed to the respective HOD
      - Department-specific verification and interview schedule
      - Full table of eligible candidates in that department
      - Authorization directive for the HOD to broadcast interview call letters
    """
    dept_full = _dept_full(dept_code)
    sched = get_department_schedule(dept_code)
    email_date = sched["email_date_text"]
    interview_date = sched["interview_date_text"]
    session_time = sched["session"]
    reporting_time = sched["reporting_time"]
    venue = sched["venue"]

    hod_name = hod_info.get("name", "Head of the Department")
    hod_designation = hod_info.get("designation", "Professor & Head")
    hod_email = hod_info.get("email", "")

    ref_no = f"PTU/DIR-OFFICE/PhD-ADM/2026-27/{dept_code}/HOD-ELIGIBLE-LIST"

    # Build rows
    rows_html = ""
    for idx, c in enumerate(candidates):
        cid = c.get("applicantId") or c.get("applicant_id") or c.get("candidateId") or "—"
        cname = c.get("name", "Candidate")
        cemail = c.get("email") or c.get("mail_id") or "—"
        ccat = c.get("caste") or c.get("category") or "GENERAL"
        cgen = c.get("gender") or "—"
        cscore = c.get("entranceExamScore")
        if cscore is None:
            cscore = c.get("entranceScore", "—")

        rows_html += f"""
        <tr style="background-color: {'#f8fafc' if idx % 2 == 1 else '#ffffff'};">
          <td style="padding: 7px 8px; text-align: center; border: 1px solid #cbd5e1; font-weight: bold; color: #64748b;">{idx + 1}</td>
          <td style="padding: 7px 10px; border: 1px solid #cbd5e1; font-family: monospace; font-weight: bold; color: #003087;">{cid}</td>
          <td style="padding: 7px 10px; border: 1px solid #cbd5e1; font-weight: 600; color: #1e293b;">{cname}</td>
          <td style="padding: 7px 10px; border: 1px solid #cbd5e1; font-size: 8.8pt; color: #334155;">{cemail}</td>
          <td style="padding: 7px 8px; border: 1px solid #cbd5e1; text-align: center;"><span style="background-color: #f1f5f9; padding: 2px 6px; border-radius: 4px; font-weight: 600; font-size: 8.5pt;">{ccat}</span></td>
          <td style="padding: 7px 8px; border: 1px solid #cbd5e1; text-align: center; font-size: 8.8pt;">{cgen}</td>
          <td style="padding: 7px 8px; border: 1px solid #cbd5e1; text-align: center; font-weight: bold; color: #047857;">{cscore}</td>
          <td style="padding: 7px 8px; border: 1px solid #cbd5e1; text-align: center;"><span style="background-color: #d1fae5; color: #065f46; padding: 2px 8px; border-radius: 12px; font-weight: bold; font-size: 8.2pt;">Eligible</span></td>
        </tr>
        """

    return f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Eligible Candidates List — {dept_code}</title>
<style>
  @page {{ size: a4 portrait; margin: 10mm 12mm; }}
  body {{ margin: 0; padding: 0; font-family: Arial, Helvetica, sans-serif; background-color: #ffffff; color: #1e293b; font-size: 10pt; line-height: 1.45; }}
  .wrapper {{ width: 100%; max-width: 100%; margin: 0; padding: 0; background-color: #ffffff; border: none; }}
  .header-band {{ background-color: #003087; color: #ffffff; padding: 14px 20px; text-align: center; }}
  .univ-title {{ font-size: 14pt; font-weight: bold; letter-spacing: 0.5px; margin: 0 0 3px 0; color: #ffffff; }}
  .univ-sub {{ font-size: 8.8pt; color: #dbeafe; margin: 0; }}
  .gold-divider {{ height: 3px; background-color: #f59e0b; }}
  .content {{ padding: 14px 18px; }}
  .meta-table {{ width: 100%; margin-bottom: 10px; font-size: 9.5pt; }}
  .to-box {{ background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #003087; padding: 10px 14px; margin: 10px 0; font-size: 9.5pt; }}
  .subject-box {{ background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 6px; padding: 8px 12px; margin: 10px 0; font-weight: bold; color: #003087; font-size: 10pt; text-align: center; }}
  .sched-table {{ width: 100%; margin: 8px 0 12px 0; font-size: 9pt; }}
  .sched-table td {{ padding: 5px 8px; border: 1px solid #cbd5e1; }}
  .sched-table td.lbl {{ background-color: #f8fafc; font-weight: bold; width: 30%; color: #334155; }}
  .cands-table {{ width: 100%; margin: 10px 0; font-size: 8.8pt; }}
  .cands-table th {{ background-color: #003087; color: #ffffff; padding: 7px 5px; border: 1px solid #002266; font-size: 8.5pt; }}
  .instruction-box {{ background-color: #fffbeb; border: 1px solid #fde68a; border-left: 4px solid #f59e0b; padding: 8px 12px; font-size: 8.8pt; color: #92400e; margin: 10px 0; }}
  .sign-table {{ width: 100%; margin-top: 16px; font-size: 9pt; }}
  .footer-band {{ background-color: #003087; color: #93c5fd; text-align: center; font-size: 7.8pt; padding: 6px; margin-top: 14px; }}

  @media only screen and (max-width: 600px) {{
    body {{ font-size: 13px !important; line-height: 1.45 !important; }}
    .content {{ padding: 8px 10px !important; }}
    .header-band {{ padding: 10px 12px !important; }}
    .univ-title {{ font-size: 15px !important; }}
    .univ-sub {{ font-size: 10.5px !important; }}
    .to-box {{ font-size: 12px !important; }}
    .subject-box {{ font-size: 12px !important; }}
    .sched-table td {{ font-size: 11px !important; padding: 4px 5px !important; }}
    .cands-table th, .cands-table td {{ font-size: 11px !important; padding: 4px 4px !important; }}
    .instruction-box {{ font-size: 11px !important; }}
    .sign-table {{ font-size: 12px !important; }}
  }}
</style>
</head>
<body>
<div class="wrapper">
  <!-- Header -->
  <div class="header-band">
    <div class="univ-title">PONDICHERRY TECHNOLOGICAL UNIVERSITY</div>
    <div class="univ-sub">(A Government of Puducherry Institution &bull; Accredited by NAAC with &lsquo;A&rsquo; Grade)</div>
    <div class="univ-sub">Pillaichavady, Puducherry &ndash; 605 014, India</div>
    <div style="font-size: 9.2pt; font-weight: bold; color: #fef08a; margin-top: 4px;">Office of the Director &bull; Academic Research &bull; Ph.D. Admissions Committee 2026&ndash;27</div>
  </div>
  <div class="gold-divider"></div>

  <div class="content">
    <table class="meta-table">
      <tr>
        <td style="text-align: left;"><b>Ref. No.:</b> {ref_no}</td>
        <td style="text-align: right;"><b>Date:</b> {email_date}</td>
      </tr>
    </table>

    <div class="to-box">
      <b>TO:</b><br>
      <b>{hod_name}</b>, {hod_designation}<br>
      Department of {dept_full} ({dept_code})<br>
      Pondicherry Technological University, Puducherry &ndash; 605 014<br>
      <b>Official Email:</b> {hod_email}
    </div>

    <div class="subject-box">
      SUBJECT: Eligible Candidates List for Ph.D. Entrance Interview &bull; Department of {dept_full} ({dept_code})
    </div>

    <p style="font-size: 10pt; line-height: 1.5; margin-bottom: 12px; text-align: justify;">
      Dear Professor &amp; Head of Department,
    </p>

    <p style="font-size: 9.8pt; line-height: 1.5; margin-bottom: 12px; text-align: justify;">
      By direction of the Director, PTU, the entrance evaluation and application scrutiny for <b>Ph.D. Admissions 2026&ndash;27</b> have been concluded.
      Below is the finalized official list of <b>{len(candidates)} eligible candidate(s)</b> who have qualified for the Ph.D. Oral Interview and Presentation in the <b>Department of {dept_full}</b>.
    </p>

    <div style="font-weight: bold; color: #003087; margin-top: 14px; margin-bottom: 6px; font-size: 10pt;">
      &bull; Department Interview Schedule &amp; Verification Venue:
    </div>

    <table class="sched-table">
      <tr>
        <td class="lbl">Department</td>
        <td><b>{dept_code} &ndash; {dept_full}</b></td>
      </tr>
      <tr>
        <td class="lbl">Interview Date</td>
        <td><b style="color: #003087;">{interview_date}</b></td>
      </tr>
      <tr>
        <td class="lbl">Session &amp; Time</td>
        <td>{session_time}</td>
      </tr>
      <tr>
        <td class="lbl">Reporting &amp; Verification</td>
        <td><b>{reporting_time}</b> (Original Certificate Verification)</td>
      </tr>
      <tr>
        <td class="lbl">Venue</td>
        <td>{venue}</td>
      </tr>
    </table>

    <div style="font-weight: bold; color: #003087; margin-top: 16px; margin-bottom: 6px; font-size: 10pt;">
      &bull; Official List of Eligible Candidates ({len(candidates)} Total):
    </div>

    <table class="cands-table">
      <thead>
        <tr>
          <th style="width: 35px;">Sl.</th>
          <th>Applicant ID</th>
          <th>Candidate Name</th>
          <th>Registered Email</th>
          <th>Category</th>
          <th>Gender</th>
          <th>Entrance Score</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        {rows_html}
      </tbody>
    </table>

    <div class="instruction-box">
      <b>ACTION DIRECTIVES FOR THE HEAD OF DEPARTMENT (HOD):</b>
      <ol style="margin: 6px 0 0 16px; padding: 0; line-height: 1.5;">
        <li><b>Broadcast Call Letters:</b> As the Head of Department, you are kindly instructed to broadcast the official Ph.D. Interview Call Letters to all eligible candidates in your department using their registered email addresses.</li>
        <li><b>Original Certificate Verification:</b> Constitute the departmental scrutiny committee to physically verify original PG/UG degree certificates, consolidated marksheets, transfer certificate, community certificate, and GATE/NET scores if applicable.</li>
        <li><b>Research Presentation:</b> Ensure each candidate delivers an oral presentation (5&ndash;10 slides) covering their research objectives, proposed methodology, and literature survey before the Interview Committee.</li>
        <li><b>Marks Recording:</b> Record the interview marks (Max: 50 Marks) in the admission portal promptly upon completion to enable Merit Ranking finalization.</li>
      </ol>
    </div>

    <table class="sign-table">
      <tr>
        <td style="width: 50%; vertical-align: top;">
          <b>Copy To:</b><br>
          1. The Director, PTU<br>
          2. Dean (Academic Research)<br>
          3. Controller of Examinations<br>
          4. Department File
        </td>
        <td style="width: 50%; text-align: right; vertical-align: top;">
          <br><br>
          <b>DIRECTOR / ADMISSIONS COORDINATOR</b><br>
          Ph.D. Admission Committee 2026&ndash;27<br>
          Pondicherry Technological University
        </td>
      </tr>
    </table>
  </div>

  <div class="footer-band">
    Confidential Communication &bull; Pondicherry Technological University &bull; Ph.D. Admissions 2026&ndash;27 &bull; Generated from Admission Portal
  </div>
</div>
</body>
</html>"""


def send_dept_eligible_list_to_hod(department: str, hod_email: str = None, hod_name: str = None, notes: str = None) -> dict:
    """
    Sends the specified department's eligible candidates list to its respective HOD.
    Ensures that the HOD receives ONLY their department's list.
    """
    from database import get_feci_db
    from services.candidate_mapper import fetch_candidates, format_eligible_candidate

    db = get_feci_db()
    raw = fetch_candidates(db)
    all_candidates = [format_eligible_candidate(c) for c in raw]

    dept_eligible = [
        c for c in all_candidates
        if c.get("department") == department and c.get("eligibilityStatus") == "Eligible"
    ]

    if not dept_eligible:
        return {
            "success": False,
            "department": department,
            "delivered": False,
            "candidate_count": 0,
            "message": f"No eligible candidates found for department '{department}'.",
        }

    hod_info = get_department_hod(department)
    recipient_email = (hod_email or hod_info.get("email") or "").strip()
    if hod_name:
        hod_info["name"] = hod_name.strip()

    is_valid, reason = validate_recipient_email(recipient_email)
    if not is_valid:
        raise ValueError(f"HOD email for {department} ('{recipient_email}') is invalid: {reason}")

    # Build letterhead HTML and PDF
    dept_full = _dept_full(department)
    html = build_hod_eligible_list_html(department, hod_info, dept_eligible)
    pdf = generate_pdf(html)
    subject = f"PTU Ph.D. Admissions 2026–27 — Eligible Candidates List: {dept_full} ({department})"
    pdf_filename = f"PTU_PhD_Eligible_Candidates_List_{department}.pdf"

    # Send email
    res = send_email(recipient_email, subject, html, pdf, pdf_filename)
    delivered = res.get("delivered", False)
    status_text = "Delivered" if delivered else "Failed"

    now_iso = datetime.now().isoformat()
    dispatch_record = {
        "department": department,
        "hod_name": hod_info.get("name"),
        "hod_email": recipient_email,
        "candidate_count": len(dept_eligible),
        "status": status_text,
        "delivered": delivered,
        "timestamp": now_iso,
        "error": res.get("error"),
    }

    # Record dispatch status in MongoDB
    try:
        db["process_status"].update_one(
            {"_id": "director_hod_dispatches"},
            {"$set": {f"departments.{department}": dispatch_record}},
            upsert=True,
        )
    except Exception as db_err:
        print(f"[DISPATCH RECORD WARN] Could not save in MongoDB: {db_err}")

    if not delivered:
        err_msg = res.get("error") or "Failed to deliver email to HOD."
        return {
            "success": False,
            "department": department,
            "delivered": False,
            "hod_email": recipient_email,
            "candidate_count": len(dept_eligible),
            "message": f"Failed to send {department} list to HOD ({recipient_email}): {err_msg}",
            "error": err_msg,
            "data": dispatch_record,
        }

    return {
        "success": True,
        "department": department,
        "delivered": True,
        "hod_email": recipient_email,
        "candidate_count": len(dept_eligible),
        "message": f"Successfully sent {department} department's eligible candidates list ({len(dept_eligible)} candidates) to HOD at {recipient_email}.",
        "data": dispatch_record,
    }


def send_all_dept_lists_to_hods() -> dict:
    """
    Director bulk action: Sends each department's eligible candidates list
    to the respective HOD's email address. Ensures each HOD receives only their department's list.
    """
    from database import get_feci_db
    from services.candidate_mapper import fetch_candidates, format_eligible_candidate

    db = get_feci_db()
    raw = fetch_candidates(db)
    all_candidates = [format_eligible_candidate(c) for c in raw]

    dept_map = {}
    for c in all_candidates:
        if c.get("eligibilityStatus") == "Eligible":
            d = c.get("department") or "CSE"
            dept_map.setdefault(d, []).append(c)

    if not dept_map:
        return {
            "success": False,
            "totalDepartments": 0,
            "sentCount": 0,
            "failedCount": 0,
            "message": "No eligible candidates found in any department.",
            "details": [],
        }

    sent_list = []
    failed_list = []

    for dept in sorted(dept_map.keys()):
        try:
            res = send_dept_eligible_list_to_hod(dept)
            if res.get("delivered"):
                sent_list.append(res)
            else:
                failed_list.append(res)
        except Exception as e:
            failed_list.append({
                "department": dept,
                "delivered": False,
                "error": str(e),
                "message": f"Failed for {dept}: {e}",
            })

    total_depts = len(dept_map)
    sent_count = len(sent_list)
    failed_count = len(failed_list)
    success = sent_count > 0

    return {
        "success": success,
        "totalDepartments": total_depts,
        "sentCount": sent_count,
        "failedCount": failed_count,
        "message": f"Dispatched department lists to {sent_count} of {total_depts} HODs ({failed_count} failed).",
        "sent": sent_list,
        "failed": failed_list,
    }


def build_dept_broadcast_html(department: str, dept_eligible: list, sched: dict = None) -> str:
    """
    Builds the official department-wide PhD Interview Call Letter & Eligibility Notification HTML.
    Includes:
      - PTU official letterhead
      - Addressed to All Shortlisted & Eligible Candidates in {dept_full} ({department})
      - Dynamic system date and ref no
      - Certificate verification details & reporting time
      - Department-wise interview schedule
      - Official Shortlisted Candidates Roster table
      - Research proposal & presentation guidelines
      - Checklist of required original documents (17 items)
    """
    if not sched:
        sched = get_department_schedule(department)

    dept_full = sched["dept_full"]
    email_date = sched["email_date_text"]
    interview_date = sched["interview_date_text"]
    reporting_time = sched["reporting_time"]
    session_time = sched["session"]
    venue = sched["venue"]

    ref_no = f"PTU/PhD-Adm/2026-27/{department}/BROADCAST-ELIGIBLE"

    cands_rows = ""
    for idx, c in enumerate(dept_eligible):
        cid = c.get("applicantId") or c.get("applicant_id") or c.get("candidateId") or "—"
        cname = c.get("name", "Candidate")
        ccat = c.get("caste") or c.get("category") or "GENERAL"
        cscore = c.get("entranceExamScore")
        if cscore is None:
            cscore = c.get("entranceScore", "—")
        bg = "#f8fafc" if idx % 2 == 1 else "#ffffff"
        cands_rows += f"""
        <tr style="background-color: {bg};">
          <td style="text-align: center; font-weight: bold; color: #64748b; padding: 4px 6px; border: 1px solid #cbd5e1;">{idx + 1}</td>
          <td style="font-family: monospace; font-weight: bold; color: #003087; padding: 4px 6px; border: 1px solid #cbd5e1;">{cid}</td>
          <td style="font-weight: 600; color: #1e293b; padding: 4px 6px; border: 1px solid #cbd5e1;">{cname}</td>
          <td style="text-align: center; padding: 4px 6px; border: 1px solid #cbd5e1;"><span style="background-color: #f1f5f9; padding: 2px 6px; border-radius: 4px; font-weight: 600; font-size: 7.8pt;">{ccat}</span></td>
          <td style="text-align: center; font-weight: bold; color: #047857; padding: 4px 6px; border: 1px solid #cbd5e1;">{cscore}</td>
          <td style="text-align: center; padding: 4px 6px; border: 1px solid #cbd5e1;"><span style="background-color: #d1fae5; color: #065f46; padding: 2px 8px; border-radius: 12px; font-weight: bold; font-size: 7.8pt;">Eligible</span></td>
        </tr>"""

    return f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Official Ph.D. Interview Call Letter &amp; Eligibility Notification — Department of {dept_full} ({department})</title>
<style>
  @page {{ size: a4 portrait; margin: 8mm 12mm 8mm 12mm; }}
  body {{ margin: 0; padding: 0; font-family: Arial, Helvetica, sans-serif; background-color: #ffffff; color: #1e293b; font-size: 9.5pt; line-height: 1.4; }}
  .wrapper {{ width: 100%; max-width: 100%; margin: 0; padding: 0; background-color: #ffffff; border: none; }}
  .header-band {{ background-color: #003087; color: #ffffff; padding: 12px 18px; text-align: center; }}
  .univ-title {{ font-size: 14pt; font-weight: bold; letter-spacing: 0.5px; margin: 0 0 2px 0; color: #ffffff; }}
  .univ-sub {{ font-size: 8.2pt; color: #dbeafe; margin: 0; }}
  .gold-divider {{ height: 3px; background-color: #f59e0b; }}
  .content {{ padding: 10px 14px; }}
  .meta-table {{ width: 100%; margin-bottom: 8px; font-size: 9pt; }}
  .meta-table td {{ padding: 2px 0; }}
  .to-block {{ background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #003087; padding: 8px 12px; margin: 8px 0; font-size: 9pt; line-height: 1.35; }}
  .subject {{ font-size: 10pt; font-weight: bold; color: #003087; margin: 8px 0 6px 0; text-decoration: underline; text-align: center; }}
  .intro-text {{ font-size: 9.2pt; margin-bottom: 8px; text-align: justify; line-height: 1.35; }}
  .section-title {{ font-size: 9.8pt; font-weight: bold; color: #003087; background-color: #eff6ff; padding: 5px 8px; border-left: 3px solid #1d4ed8; margin-top: 10px; margin-bottom: 6px; }}
  .schedule-table {{ width: 100%; margin-bottom: 8px; font-size: 8.8pt; }}
  .schedule-table td {{ padding: 4px 8px; border: 1px solid #cbd5e1; }}
  .schedule-table td.label {{ font-weight: bold; background-color: #f8fafc; width: 30%; color: #334155; }}
  .schedule-table td.value {{ background-color: #ffffff; font-weight: 500; }}
  .cands-table {{ width: 100%; margin: 6px 0 10px 0; font-size: 8.5pt; border-collapse: collapse; }}
  .cands-table th {{ background-color: #003087; color: #ffffff; padding: 6px 6px; border: 1px solid #002266; font-size: 8.5pt; text-align: left; }}
  .page-break {{ page-break-before: always; }}
  .instruction-list {{ margin: 4px 0 8px 16px; padding: 0; font-size: 8.8pt; line-height: 1.35; }}
  .instruction-list li {{ margin-bottom: 3px; }}
  .note-box {{ background-color: #fffbeb; border: 1px solid #fde68a; border-left: 4px solid #f59e0b; padding: 6px 10px; font-size: 8.5pt; color: #92400e; margin: 8px 0; }}
  .req-table {{ width: 100%; margin-top: 4px; margin-bottom: 6px; font-size: 8pt; line-height: 1.25; }}
  .req-table td {{ border: 1px solid #64748b; padding: 3px 6px; vertical-align: top; }}
  .req-num {{ width: 22px; text-align: center; font-weight: bold; color: #1e293b; }}
  .req-check {{ width: 28px; }}
  .mandate-note {{ font-size: 7.8pt; color: #1e293b; margin: 6px 0 8px 0; line-height: 1.3; text-align: justify; }}
  .sign-table {{ width: 100%; margin-top: 10px; font-size: 8.8pt; }}
  .footer-band {{ background-color: #003087; color: #93c5fd; text-align: center; font-size: 7.5pt; padding: 6px; margin-top: 10px; }}

  @media only screen and (max-width: 600px) {{
    body {{ font-size: 13px !important; line-height: 1.45 !important; }}
    .content {{ padding: 8px 10px !important; }}
    .header-band {{ padding: 12px 14px !important; }}
    .univ-title {{ font-size: 15px !important; }}
    .univ-sub {{ font-size: 10.5px !important; }}
    .to-block {{ font-size: 12px !important; padding: 8px 10px !important; }}
    .subject {{ font-size: 13px !important; }}
    .section-title {{ font-size: 13px !important; }}
    .schedule-table td {{ font-size: 12px !important; padding: 5px 6px !important; }}
    .cands-table th, .cands-table td {{ font-size: 11px !important; padding: 4px 4px !important; }}
    .instruction-list {{ font-size: 12px !important; }}
    .req-table td {{ font-size: 11px !important; padding: 4px 5px !important; }}
    .mandate-note {{ font-size: 11px !important; }}
    .sign-table {{ font-size: 12px !important; }}
  }}
</style>
</head>
<body>
<div class="wrapper">
  <!-- University Header Letterhead -->
  <div class="header-band">
    <div class="univ-title">PONDICHERRY TECHNOLOGICAL UNIVERSITY</div>
    <div class="univ-sub">(A Government of Puducherry Institution &bull; Accredited by NAAC with &lsquo;A&rsquo; Grade)</div>
    <div class="univ-sub">Pillaichavady, Puducherry &ndash; 605 014, India</div>
    <div style="font-size: 8.5pt; font-weight: bold; color: #fef08a; margin-top: 2px;">Office of Academic Research &bull; Ph.D. Admission Committee 2026&ndash;27</div>
  </div>
  <div class="gold-divider"></div>

  <div class="content">
    <table class="meta-table">
      <tr>
        <td style="text-align: left;"><b>Ref. No.:</b> {ref_no}</td>
        <td style="text-align: right;"><b>Date:</b> {email_date}</td>
      </tr>
    </table>

    <div class="to-block">
      <b>To:</b><br>
      <b>All Shortlisted &amp; Eligible Candidates</b><br>
      <b>Department:</b> {dept_full} ({department})<br>
      <b>Total Shortlisted Candidates:</b> {len(dept_eligible)}
    </div>

    <div class="subject">
      CALL LETTER &amp; ELIGIBILITY NOTIFICATION FOR Ph.D. INTERVIEW &amp; CERTIFICATE VERIFICATION (ACADEMIC YEAR 2026&ndash;27)
    </div>

    <div class="intro-text">
      Dear Candidates,<br>
      We are pleased to inform you that based on your performance in the Ph.D. Entrance Examination 2026&ndash;27 and application scrutiny,
      you have qualified and are hereby shortlisted to appear for the <b>Certificate Verification and Interview / Oral Presentation</b>
      for admission to the Ph.D. Program in the <b>Department of {dept_full} ({department})</b> at Pondicherry Technological University.
    </div>

    <div class="section-title">1. CERTIFICATE VERIFICATION &amp; REPORTING DETAILS</div>
    <table class="schedule-table">
      <tr>
        <td class="label">Verification Venue</td>
        <td class="value">{venue}</td>
      </tr>
      <tr>
        <td class="label">Reporting Time</td>
        <td class="value"><b>{reporting_time} Sharp</b> (30 minutes prior to session start)</td>
      </tr>
      <tr>
        <td class="label">Verification Process</td>
        <td class="value">Physical scrutiny and authentication of all original educational, community, identity, and employment credentials prior to the interview.</td>
      </tr>
    </table>

    <div class="section-title">2. INTERVIEW &amp; ORAL PRESENTATION SCHEDULE</div>
    <table class="schedule-table">
      <tr>
        <td class="label">Department</td>
        <td class="value"><b>{dept_full} ({department})</b></td>
      </tr>
      <tr>
        <td class="label">Interview Date</td>
        <td class="value"><b>{interview_date}</b></td>
      </tr>
      <tr>
        <td class="label">Scheduled Session</td>
        <td class="value">{session_time}</td>
      </tr>
      <tr>
        <td class="label">Interview Venue</td>
        <td class="value">{venue}</td>
      </tr>
      <tr>
        <td class="label">Interview Committee</td>
        <td class="value">Departmental Doctoral Selection Committee, PTU</td>
      </tr>
    </table>

    <div class="section-title">3. SHORTLISTED CANDIDATES ROSTER &mdash; {dept_full} ({department})</div>
    <table class="cands-table">
      <thead>
        <tr>
          <th style="width: 28px; text-align: center;">Sl.</th>
          <th>Applicant ID</th>
          <th>Candidate Name</th>
          <th style="text-align: center;">Category</th>
          <th style="text-align: center;">Entrance Score</th>
          <th style="text-align: center;">Eligibility</th>
        </tr>
      </thead>
      <tbody>
        {cands_rows}
      </tbody>
    </table>

    <div class="page-break"></div>

    <div class="section-title">4. RESEARCH PROPOSAL &amp; PRESENTATION INSTRUCTIONS</div>
    <ol class="instruction-list">
      <li><b>Research Proposal Write-Up:</b> You must bring <b>two printed copies</b> of a brief Research Proposal / Statement of Purpose (500&ndash;1000 words / 2&ndash;3 pages) detailing:
        <ul style="margin: 2px 0 2px 14px;">
          <li>Proposed Research Area, Domain, and Problem Statement</li>
          <li>Research Objectives and Proposed Methodology / Work Plan</li>
          <li>Expected Research Contributions and Key Literature References</li>
        </ul>
      </li>
      <li><b>PowerPoint Presentation:</b> Prepare a concise <b>10-minute presentation</b> (maximum 8&ndash;10 slides) to present before the Interview Committee summarizing your academic background, research interests, and proposed topic.</li>
      <li><b>Technical Viva:</b> The interview committee will assess your conceptual depth in core PG subject fundamentals and research aptitude.</li>
    </ol>

    <div class="section-title">5. REQUIRED DOCUMENTS (CHECKLIST)</div>
    <table class="req-table">
      <tbody>
        <tr>
          <td class="req-num">1.</td>
          <td>High School/Higher Secondary Certificate/Birth Certificate for verification of Date of Birth</td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">2.</td>
          <td>H.Sc. Mark sheet</td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">3.</td>
          <td>B.E /B.Tech/ B.Sc/ B.A Degree Certificate</td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">4.</td>
          <td>M.E/M.Tech./M.Sc/MCA/M.A Degree Certificate</td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">5.</td>
          <td>PG Mark sheets</td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">6.</td>
          <td>Transfer Certificate &amp; Conduct Certificate</td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">7.</td>
          <td>Residence Certificate to claim Puducherry U.T (to be endorsed/obtained on or after 24.08.2023)</td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">8.</td>
          <td>Community / Freedom Fighter / Ex-Serviceman/ Person with Disabilities/Sports certificates, if applicable</td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">9.</td>
          <td>Research proposal not exceeding 2 pages. (8 copies)</td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">10.</td>
          <td>Reprint of Research Publications (if any)</td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">11.</td>
          <td><em><b>Additional Documents For Part Time candidates only:</b></em></td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">12.</td>
          <td>No Objection Certificate as given in Form(i) (attached)</td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">13.</td>
          <td>
            Experience Certificate as given in Form(ii)<br>
            <em>(Experience will be counted after obtaining qualifying degree (PG))</em>
          </td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">14.</td>
          <td>Proof of AICTE affiliation of Institute / Centrally Funded Research Institute candidates</td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">15.</td>
          <td>
            <em><b>Additional Documents For Other state candidates who claim OBC (if applicable)</b></em><br>
            <em>To claim OBC status, non creamy layer OBC certificate dated on or after 24.08.2023 is to be produced.</em>
          </td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">16.</td>
          <td>
            <em><b>Additional Document for candidates who have applied under Foreign Nationals (FN):</b></em><br>
            <em>Sponsorship certificate by Government of India or respective Government on exchange programme.</em>
          </td>
          <td class="req-check"></td>
        </tr>
        <tr>
          <td class="req-num">17.</td>
          <td>
            <em><b>Additional Comments/ Remarks:</b></em><br>
            <em>1. Polytechnic/school candidates considered for Full-Time mode only &bull; 2. Part-time candidates considered only if Institute is recognized PTU Research Centre &bull; 3. Coursework in PTU campus offline.</em>
          </td>
          <td class="req-check"></td>
        </tr>
      </tbody>
    </table>

    <div class="mandate-note">
      Please note that any request for change in the date and time of interview will not be entertained. If you do not report for the interview as per the schedule indicated above or if you do not submit all necessary documents your candidature for admission will stand cancelled.
    </div>

    <!-- Official Signature Block -->
    <table class="sign-table">
      <tr>
        <td style="width: 50%;">
          <b>Head of Department</b><br>
          Department of {dept_full}<br>
          Pondicherry Technological University
        </td>
        <td style="width: 50%; text-align: right;">
          <b>Yours faithfully,</b><br><br>
          <b>Dean (Academic Research) &amp; Convener</b><br>
          Ph.D. Admission Committee<br>
          Pondicherry Technological University
        </td>
      </tr>
    </table>
  </div>

  <!-- Bottom Footer Banner -->
  <div class="footer-band">
    Pondicherry Technological University &bull; Ph.D. Admissions 2026&ndash;27 &bull; Official Department Broadcast Communication
  </div>
</div>
</body>
</html>"""


def broadcast_dept_eligible_candidates(department: str) -> dict:
    """
    HOD Action: Broadcast interview call letters to all eligible candidates in the specified department
    in a SINGLE department-wise email broadcast with all eligible students in the 'To' field.
    - Dynamically retrieves eligible candidates belonging exclusively to the specified department.
    - Excludes empty, null, and invalid email addresses, and prevents duplicate entries.
    - Treats each email address as a separate recipient in the recipient list, formatted as:
      "Candidate Name" <email@domain.com>, properly comma-separated in the 'To' header.
    - Dispatches a single department-wise broadcast carrying the official notification and PDF attachment.
    - Updates MongoDB process_status with delivery details and returns an appropriate status message.
    """
    from database import get_feci_db
    from services.candidate_mapper import fetch_candidates, format_eligible_candidate

    db = get_feci_db()
    raw = fetch_candidates(db)
    all_candidates = [format_eligible_candidate(c) for c in raw]

    # 1. Retrieve all eligible candidates for the selected department ONLY (prevent mixing)
    dept_eligible = [
        c for c in all_candidates
        if (c.get("department") == department or c.get("category") == department)
        and c.get("eligibilityStatus") == "Eligible"
    ]

    if not dept_eligible:
        return {
            "success": False,
            "department": department,
            "totalEligible": 0,
            "sentCount": 0,
            "failedCount": 0,
            "skippedCount": 0,
            "recipients": [],
            "toHeader": "",
            "message": f"No eligible candidates found in {department} department.",
            "details": [],
            "failures": [],
            "skipped": [],
        }

    # 2. Extract, validate, deduplicate student email addresses
    seen_emails = set()
    valid_candidates = []
    envelope_emails = []
    formatted_recipients = []
    skipped_results = []

    for cand in dept_eligible:
        cid = cand.get("applicantId") or cand.get("applicant_id") or cand.get("candidateId") or "—"
        name = (cand.get("name") or "Candidate").strip()
        raw_email = (cand.get("email") or cand.get("mail_id") or "").strip()

        # Exclude empty or null values
        if not raw_email or raw_email.lower() in ("null", "none", "undefined", "(missing)"):
            skipped_results.append({
                "applicantId": cid,
                "name": name,
                "email": "(missing)",
                "department": department,
                "reason": "Missing or blank email address",
            })
            continue

        # Validate recipient email format
        is_valid, validation_reason = validate_recipient_email(raw_email)
        if not is_valid:
            skipped_results.append({
                "applicantId": cid,
                "name": name,
                "email": raw_email,
                "department": department,
                "reason": validation_reason,
            })
            continue

        norm_email = raw_email.lower()
        if norm_email in seen_emails:
            # Avoid duplicate email addresses
            continue
        seen_emails.add(norm_email)

        envelope_emails.append(raw_email)
        formatted_recipients.append(formataddr((name, raw_email)))
        valid_candidates.append(cand)

    # 3. Verify all intended recipients before triggering send
    if not envelope_emails:
        return {
            "success": False,
            "department": department,
            "totalEligible": len(dept_eligible),
            "sentCount": 0,
            "failedCount": len(dept_eligible),
            "skippedCount": len(skipped_results),
            "recipients": [],
            "toHeader": "",
            "message": f"No valid recipient email addresses found for eligible candidates in {department} department.",
            "details": [],
            "failures": skipped_results,
            "skipped": skipped_results,
        }

    cfg = get_smtp_config()
    is_configured, config_msg = verify_email_service_configuration()

    # 4. Build department broadcast HTML and PDF
    sched = get_department_schedule(department)
    dept_full = sched["dept_full"]

    html = build_dept_broadcast_html(department, dept_eligible, sched)
    pdf = generate_pdf(html)

    subject = f"Interview Call Letter & Eligibility Results — Ph.D. Admissions 2026–27 | Department of {dept_full} ({department})"
    pdf_name = f"PTU_PhD_Call_Letter_Broadcast_{department}.pdf"
    to_header_str = ", ".join(formatted_recipients)

    print(f"[HOD BROADCAST] Triggering single department broadcast for {department} to {len(envelope_emails)} recipients: {to_header_str}")

    # 5. Send single department-wise broadcast with multiple recipients in the To field
    dispatch_res = send_email(
        to_addr=envelope_emails,
        subject=subject,
        html_body=html,
        pdf_bytes=pdf,
        pdf_filename=pdf_name,
        to_display=to_header_str,
    )

    delivered = dispatch_res.get("delivered", False)
    refused = dispatch_res.get("refused") or {}

    if delivered:
        refused_emails = set(refused.keys())
        delivered_count = len([e for e in envelope_emails if e not in refused_emails])
        failed_count = len(refused_emails)
        success = delivered_count > 0
    else:
        delivered_count = 0
        failed_count = len(envelope_emails)
        success = False

    total_eligible = len(dept_eligible)
    skipped_count = len(skipped_results)

    # 6. Record broadcast in MongoDB process_status
    now_iso = datetime.now().isoformat()
    broadcast_record = {
        "department": department,
        "totalEligible": total_eligible,
        "sentCount": delivered_count,
        "failedCount": failed_count,
        "skippedCount": skipped_count,
        "recipients": envelope_emails,
        "toHeader": to_header_str,
        "timestamp": now_iso,
        "status": "Completed" if success else "Failed",
        "mode": dispatch_res.get("mode"),
    }

    try:
        db["process_status"].update_one(
            {"_id": "hod_broadcasts"},
            {"$set": {f"departments.{department}": broadcast_record}},
            upsert=True,
        )
    except Exception as db_err:
        print(f"[BROADCAST RECORD WARN] Could not save in MongoDB: {db_err}")

    # 7. Formulate appropriate user notification message
    if not is_configured:
        msg = f"Email service not configured. 0 of {total_eligible} candidates received broadcast."
    elif success:
        msg = f"Successfully broadcasted Ph.D. eligibility results to all {delivered_count} eligible {department} students in a single department broadcast ({', '.join(envelope_emails)})."
    else:
        msg = f"Broadcast failed for {department}: {dispatch_res.get('error') or 'SMTP delivery error'}"

    failures_list = []
    if refused:
        failures_list = [{"email": e, "error": refused.get(e)} for e in refused]
    elif not success and dispatch_res.get("error"):
        failures_list = [{"error": dispatch_res.get("error")}]

    return {
        "success": success,
        "department": department,
        "totalEligible": total_eligible,
        "sentCount": delivered_count,
        "failedCount": failed_count,
        "skippedCount": skipped_count,
        "recipients": envelope_emails,
        "toHeader": to_header_str,
        "message": msg,
        "details": [
            {
                "applicantId": c.get("applicantId") or c.get("applicant_id") or c.get("candidateId"),
                "name": c.get("name"),
                "email": c.get("email"),
                "department": department,
                "status": "Delivered" if success and (c.get("email") or "").strip().lower() not in refused else "Failed",
            }
            for c in valid_candidates
        ],
        "failures": failures_list,
        "skipped": skipped_results,
        "summary": broadcast_record,
    }


def get_email_status_overview() -> dict:
    """Return latest Director-to-HOD and HOD broadcast status across all departments."""
    from database import get_feci_db
    db = get_feci_db()
    hod_dispatches = {}
    hod_broadcasts = {}
    try:
        d1 = db["process_status"].find_one({"_id": "director_hod_dispatches"})
        if d1 and "departments" in d1:
            hod_dispatches = d1["departments"]
        d2 = db["process_status"].find_one({"_id": "hod_broadcasts"})
        if d2 and "departments" in d2:
            hod_broadcasts = d2["departments"]
    except Exception as e:
        print(f"[STATUS OVERVIEW WARN] Could not read status: {e}")

    all_hods = get_all_department_hods()
    return {
        "directorDispatches": hod_dispatches,
        "hodBroadcasts": hod_broadcasts,
        "hods": all_hods,
    }


