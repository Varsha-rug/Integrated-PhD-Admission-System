import os
from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle

SAMPLE_DIR = os.path.join(os.path.dirname(__file__), "..", "sample_documents")
os.makedirs(SAMPLE_DIR, exist_ok=True)

DOC_TYPES = [
    ("1_birth_or_hs_certificate_sample.pdf", "BIRTH / HIGH SCHOOL CERTIFICATE", "Date of Birth: 15/08/1998. High School Certificate Examination Passed with First Class Distinction. Successfully Completed 10th Standard Secondary School Education."),
    ("2_hsc_mark_sheet_sample.pdf", "HSC MARK SHEET (10+2)", "Higher Secondary Course Mark Sheet. Total Marks: 1120/1200. Passed in all subjects with No Arrears. Status: Successfully Completed."),
    ("3_ug_degree_certificate_sample.pdf", "UG DEGREE CERTIFICATE", "Bachelor of Technology (B.Tech) in Computer Science & Engineering. Degree Awarded with First Class Distinction. Successfully Completed all requirements in 2020. No Arrears."),
    ("4_pg_degree_certificate_sample.pdf", "PG DEGREE CERTIFICATE", "Master of Technology (M.Tech) in Information Technology. Degree Awarded with First Class Distinction. Successfully Completed all course requirements in 2022. Passed with 84.5% marks. Zero Arrears."),
    ("5_pg_mark_sheets_sample.pdf", "PG CONSOLIDATED MARK SHEET", "Consolidated Mark Statement for Master of Technology. CGPA: 8.65 / 10.0. All semesters Passed cleanly with No Arrears."),
    ("6_tc_conduct_certificate_sample.pdf", "TRANSFER & CONDUCT CERTIFICATE", "Transfer Certificate & Character Conduct Certificate. Conduct and Character: Exemplary / Good. Course Completed Successfully. No Disciplinary Case Pending."),
    ("7_residence_certificate_sample.pdf", "RESIDENCE / NATIVITY CERTIFICATE", "Government of Puducherry Revenue Department. Nativity & Residence Certificate. Certified that the scholar is a Bona Fide Resident of Puducherry Union Territory."),
    ("8_community_certificate_sample.pdf", "COMMUNITY CERTIFICATE (OBC/SC/ST)", "Government of Puducherry Revenue Department. Community / Caste Certificate. Certified that the scholar belongs to Other Backward Classes (OBC) recognized by Government."),
    ("9_research_proposal_sample.pdf", "RESEARCH PROPOSAL (Ph.D.)", "Title: Machine Learning and Deep Neural Network Optimization Algorithms for Scalable Cyber-Physical Security. Abstract: This research proposal outlines novel frameworks for real-time anomaly detection. Status: Completed & Approved Proposal."),
    ("10_research_publications_sample.pdf", "RESEARCH PUBLICATIONS PROOF", "IEEE / Springer International Journal Publication Certificate. Title: Advanced Deep Learning Architectures for Cloud Security. Status: Accepted and Published in Peer-Reviewed Journal."),
    ("11_noc_certificate_sample.pdf", "NO OBJECTION CERTIFICATE (NOC)", "Employer No Objection Certificate. This institution has No Objection to the candidate pursuing Ph.D. Programme at Puducherry Technological University under Part-Time mode."),
    ("12_experience_certificate_sample.pdf", "SERVICE & EXPERIENCE CERTIFICATE", "Teaching & Research Experience Certificate. Certified that the candidate has served as Assistant Professor for 4 Years (2020 - 2024). Service Completed Satisfactorily."),
    ("13_aicte_affiliation_proof_sample.pdf", "AICTE AFFILIATION PROOF", "All India Council for Technical Education (AICTE) Extension of Approval (EOA). Certified that the parent institution is approved by AICTE for Degree Engineering Courses."),
    ("14_other_state_obc_certificate_sample.pdf", "OTHER STATE OBC NCL CERTIFICATE", "Government of India / State Authority. Other State OBC Non-Creamy Layer Certificate. Certified that the candidate belongs to OBC Non-Creamy Layer under Central List."),
    ("15_fn_sponsorship_certificate_sample.pdf", "FOREIGN NATIONAL SPONSORSHIP CERTIFICATE", "Embassy / Government Foreign Sponsorship Certificate. Certified that the Foreign National applicant is sponsored for Doctoral Studies in Puducherry Technological University.")
]

def generate_sample_pdf(filename: str, doc_name: str, body_content: str):
    filepath = os.path.join(SAMPLE_DIR, filename)
    doc = SimpleDocTemplate(filepath, pagesize=letter, rightMargin=36, leftMargin=36, topMargin=36, bottomMargin=36)
    styles = getSampleStyleSheet()

    banner_style = ParagraphStyle(
        'Banner',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=12,
        leading=15,
        alignment=1,
        textColor=colors.red
    )

    header_style = ParagraphStyle(
        'Header',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=14,
        leading=18,
        alignment=1,
        textColor=colors.HexColor('#002147')
    )

    body_style = ParagraphStyle(
        'Body',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=11,
        leading=16,
        textColor=colors.black
    )

    story = []

    # Watermark Banner
    story.append(Paragraph("********************************************************************************", banner_style))
    story.append(Paragraph("SAMPLE / DEMO DOCUMENT - NOT A VALID OFFICIAL DOCUMENT", banner_style))
    story.append(Paragraph("FOR TESTING & DEMONSTRATION PURPOSES ONLY", banner_style))
    story.append(Paragraph("********************************************************************************", banner_style))
    story.append(Spacer(1, 20))

    # Header
    story.append(Paragraph("PUDUCHERRY TECHNOLOGICAL UNIVERSITY", header_style))
    story.append(Paragraph(f"DEMO DOCUMENT: {doc_name}", header_style))
    story.append(Spacer(1, 15))

    # Fictional Test Details Table
    details = [
        [Paragraph("<b>Scholar Name</b>", body_style), Paragraph(":", body_style), Paragraph("Demo Scholar (Test User)", body_style)],
        [Paragraph("<b>Application ID</b>", body_style), Paragraph(":", body_style), Paragraph("APP-DEMO2026", body_style)],
        [Paragraph("<b>Degree & Branch</b>", body_style), Paragraph(":", body_style), Paragraph("B.Tech / M.Tech (Computer Science & Engg)", body_style)],
        [Paragraph("<b>University / Institute</b>", body_style), Paragraph(":", body_style), Paragraph("Puducherry Technological University", body_style)],
        [Paragraph("<b>Verification Keywords</b>", body_style), Paragraph(":", body_style), Paragraph("Degree Awarded, Passed, Successfully Completed, No Arrears", body_style)]
    ]
    t = Table(details, colWidths=[160, 15, 345])
    t.setStyle(TableStyle([
        ('VALIGN', (0,0), (-1,-1), 'TOP'),
        ('PADDING', (0,0), (-1,-1), 5),
    ]))
    story.append(t)
    story.append(Spacer(1, 20))

    # Content
    story.append(Paragraph(f"<b>Document Summary & Verification Text:</b>", body_style))
    story.append(Spacer(1, 8))
    story.append(Paragraph(body_content, body_style))
    story.append(Spacer(1, 30))

    story.append(Paragraph("Issued by Competent Authority (Demo Seal)", body_style))
    story.append(Paragraph("Date: 2026-09-24", body_style))

    doc.build(story)
    print(f"Generated sample: {filename}")

if __name__ == "__main__":
    for fn, name, content in DOC_TYPES:
        generate_sample_pdf(fn, name, content)
    print("All 15 sample documents generated successfully in sample_documents directory.")
