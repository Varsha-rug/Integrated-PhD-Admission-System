import io
import os
from datetime import datetime
from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable, Image
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from app.utils.number_to_words import number_to_words


def _resolve_ptu_logo_path():
    """Prefer the existing project PTU logo asset (frontend/assets)."""
    assets_dir = os.path.normpath(
        os.path.join(os.path.dirname(__file__), "..", "..", "..", "frontend", "assets")
    )
    for name in ("logo.png", "ptu-logo.png", "ptu_logo.png"):
        candidate = os.path.join(assets_dir, name)
        if os.path.isfile(candidate):
            return candidate
    return None

def generate_payment_receipt_pdf(payment_data: dict, application_data: dict, applicant_data: dict) -> bytes:
    """
    Generates downloadable Payment Receipt PDF matching PTU PhD Admission Receipt reference.
    Uses dynamic database data for applicant name, application ID, transaction ID, date, and fee amount.
    """
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        rightMargin=36,
        leftMargin=36,
        topMargin=36,
        bottomMargin=36
    )

    styles = getSampleStyleSheet()
    
    # Custom styles
    header_style = ParagraphStyle(
        'HeaderStyle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=14,
        leading=16,
        alignment=1, # Center
        textColor=colors.HexColor('#1a365d')
    )
    
    subheader_style = ParagraphStyle(
        'SubHeaderStyle',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=9,
        leading=12,
        alignment=1,
        textColor=colors.HexColor('#4a5568')
    )
    
    title_style = ParagraphStyle(
        'TitleStyle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=12,
        leading=15,
        alignment=1,
        textColor=colors.HexColor('#000000')
    )
    
    amount_bar_style = ParagraphStyle(
        'AmountBarStyle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=10,
        leading=13,
        textColor=colors.white
    )
    
    amount_words_style = ParagraphStyle(
        'AmountWordsStyle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=9,
        leading=12,
        textColor=colors.white
    )
    
    section_title_style = ParagraphStyle(
        'SectionTitleStyle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=10,
        leading=12,
        textColor=colors.HexColor('#1a365d')
    )
    
    label_style = ParagraphStyle(
        'LabelStyle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=9,
        leading=12,
        textColor=colors.HexColor('#2d3748')
    )
    
    val_style = ParagraphStyle(
        'ValStyle',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=9,
        leading=12,
        textColor=colors.HexColor('#1a202c')
    )
    
    footer_style = ParagraphStyle(
        'FooterStyle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=8,
        leading=10,
        textColor=colors.HexColor('#4a5568')
    )

    story = []

    # University Header
    story.append(Paragraph("Puducherry Technological University", header_style))
    story.append(Paragraph("East Coast Road, Pillaichavadi, Puducherry, 605014", subheader_style))
    story.append(Spacer(1, 6))
    receipt_title = payment_data.get("receipt_title", "PAYMENT RECEIPT")
    story.append(Paragraph(receipt_title, title_style))
    story.append(Spacer(1, 8))

    # Amount Paid Highlight Bar
    amount = float(payment_data.get("amount", 2000.0))
    amount_str = f"Rs. {amount:,.2f}"
    words_str = number_to_words(amount)

    amount_table_data = [
        [Paragraph(f"Amount Paid : {amount_str}", amount_bar_style)],
        [Paragraph(f"Amount in words : {words_str}", amount_words_style)]
    ]
    amount_table = Table(amount_table_data, colWidths=[540])
    amount_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#0284c7')),
        ('PADDING', (0,0), (-1,-1), 6),
        ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ('ALIGN', (0,0), (-1,-1), 'LEFT'),
    ]))
    story.append(amount_table)
    story.append(Spacer(1, 10))

    # Transaction Details Section
    txn_date = payment_data.get("payment_date")
    if isinstance(txn_date, datetime):
        txn_date_str = txn_date.strftime("%d-%m-%Y %H:%M:%S")
    else:
        txn_date_str = str(txn_date or datetime.now().strftime("%d-%m-%Y %H:%M:%S"))

    txn_data = [
        [Paragraph("Transaction Details", section_title_style), ""],
        [Paragraph("Transaction Status :", label_style), Paragraph(payment_data.get("payment_status", "SUCCESSFUL"), val_style)],
        [Paragraph("Transaction Date-Time :", label_style), Paragraph(txn_date_str, val_style)],
        [Paragraph("Transaction ID :", label_style), Paragraph(payment_data.get("transaction_id", "N/A"), val_style)],
        [Paragraph("Payment Ref No :", label_style), Paragraph(payment_data.get("payment_reference", "N/A"), val_style)]
    ]
    txn_table = Table(txn_data, colWidths=[180, 360])
    txn_table.setStyle(TableStyle([
        ('SPAN', (0,0), (1,0)),
        ('BACKGROUND', (0,0), (1,0), colors.HexColor('#e2e8f0')),
        ('PADDING', (0,0), (-1,-1), 4),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#cbd5e1'))
    ]))
    story.append(txn_table)
    story.append(Spacer(1, 10))

    # Student Details Section
    payment_type_label = payment_data.get("payment_type_label", "Application Fee")
    student_data = [
        [Paragraph("Student Details", section_title_style), ""],
        [Paragraph("Student Name :", label_style), Paragraph(applicant_data.get("name", "N/A"), val_style)],
        [Paragraph("Reg. No. :", label_style), Paragraph(application_data.get("application_id", "N/A"), val_style)],
        [Paragraph("Department :", label_style), Paragraph(application_data.get("department", "N/A"), val_style)],
        [Paragraph("Mode of Study :", label_style), Paragraph(applicant_data.get("mode_of_study", "Full-Time"), val_style)],
        [Paragraph("Category :", label_style), Paragraph(applicant_data.get("category", "General"), val_style)],
        [Paragraph("E Mail Id :", label_style), Paragraph(applicant_data.get("email", "N/A"), val_style)],
        [Paragraph("Mobile Number :", label_style), Paragraph(applicant_data.get("mobile_number", "N/A") or "N/A", val_style)],
        [Paragraph("Payment Type :", label_style), Paragraph(payment_type_label, val_style)],
        [Paragraph("Remarks. :", label_style), Paragraph("NA", val_style)]
    ]
    student_table = Table(student_data, colWidths=[180, 360])
    student_table.setStyle(TableStyle([
        ('SPAN', (0,0), (1,0)),
        ('BACKGROUND', (0,0), (1,0), colors.HexColor('#e2e8f0')),
        ('PADDING', (0,0), (-1,-1), 4),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#cbd5e1'))
    ]))
    story.append(student_table)
    story.append(Spacer(1, 10))

    # Payment Summary Section
    summary_data = [
        [Paragraph("Payment Summary", section_title_style), ""],
        [Paragraph("Total :", label_style), Paragraph(f"{amount:,.2f}", val_style)],
        [Paragraph("Net-total :", label_style), Paragraph(f"{amount:,.2f}", val_style)]
    ]
    summary_table = Table(summary_data, colWidths=[180, 360])
    summary_table.setStyle(TableStyle([
        ('SPAN', (0,0), (1,0)),
        ('BACKGROUND', (0,0), (1,0), colors.HexColor('#e2e8f0')),
        ('PADDING', (0,0), (-1,-1), 4),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#cbd5e1'))
    ]))
    story.append(summary_table)
    story.append(Spacer(1, 10))

    # Payment Description Section
    desc_data = [
        [Paragraph("Payment Description", section_title_style), "", ""],
        [Paragraph("Fee Details", label_style), Paragraph(f"Amount: {amount_str}", label_style), Paragraph(f"Total: {amount_str}", label_style)],
        [Paragraph("Fee (-)", val_style), Paragraph(f"Amount: {amount_str}", val_style), Paragraph(f"Total: {amount_str}", val_style)]
    ]
    desc_table = Table(desc_data, colWidths=[200, 170, 170])
    desc_table.setStyle(TableStyle([
        ('SPAN', (0,0), (2,0)),
        ('BACKGROUND', (0,0), (2,0), colors.HexColor('#0284c7')),
        ('TEXTCOLOR', (0,0), (2,0), colors.white),
        ('PADDING', (0,0), (-1,-1), 4),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#cbd5e1'))
    ]))
    story.append(desc_table)
    story.append(Spacer(1, 14))

    # Footer
    now_str = datetime.now().strftime("%d-%m-%Y %H:%M:%S")
    story.append(Paragraph("Note : This is a computer generated receipt and does not require signature.", footer_style))
    story.append(Spacer(1, 4))
    story.append(Paragraph(f"Receipt Generated Date & Time : {now_str}", footer_style))

    doc.build(story)
    pdf_bytes = buffer.getvalue()
    buffer.close()
    return pdf_bytes


def generate_department_eligible_candidates_pdf(dept_name: str, dept_code: str, candidates: list) -> bytes:
    """
    Generates official Department-wise Eligible Candidates PDF for PTU Ph.D. Admissions 2026-27.
    Uses Royal Blue + White styling.
    """
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        rightMargin=36,
        leftMargin=36,
        topMargin=36,
        bottomMargin=36
    )

    styles = getSampleStyleSheet()

    header_style = ParagraphStyle(
        'HeaderStyle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=14,
        leading=17,
        alignment=1,
        textColor=colors.HexColor('#1E3A8A')
    )
    subheader_style = ParagraphStyle(
        'SubHeaderStyle',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=10,
        leading=13,
        alignment=1,
        textColor=colors.HexColor('#475569')
    )
    title_style = ParagraphStyle(
        'TitleStyle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=12,
        leading=15,
        alignment=1,
        textColor=colors.HexColor('#0F172A')
    )
    table_header_style = ParagraphStyle(
        'THStyle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=9,
        leading=11,
        alignment=1,
        textColor=colors.white
    )
    cell_style = ParagraphStyle(
        'Cell',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8.5,
        leading=11,
        textColor=colors.HexColor('#1E293B')
    )
    center_cell_style = ParagraphStyle(
        'CenterCell',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8.5,
        leading=11,
        alignment=1,
        textColor=colors.HexColor('#1E293B')
    )
    footer_style = ParagraphStyle(
        'FootStyle',
        parent=styles['Normal'],
        fontName='Helvetica-Oblique',
        fontSize=8,
        leading=10,
        alignment=1,
        textColor=colors.HexColor('#64748B')
    )

    story = []
    logo_path = _resolve_ptu_logo_path()
    if logo_path:
        logo = Image(logo_path, width=54, height=54)
        logo.hAlign = "CENTER"
        story.append(logo)
        story.append(Spacer(1, 6))
    story.extend([
        Paragraph("PUDUCHERRY TECHNOLOGICAL UNIVERSITY", header_style),
        Paragraph("DIRECTORATE OF RESEARCH (DoR)", header_style),
        Spacer(1, 6),
        Paragraph("ADMISSION TO Ph.D. PROGRAMMES 2026–27", title_style),
        Paragraph(f"LIST OF PROVISIONALLY ELIGIBLE CANDIDATES — DEPARTMENT OF {dept_name.upper()} ({dept_code})", title_style),
        Spacer(1, 10),
        HRFlowable(width="100%", thickness=1.5, color=colors.HexColor('#1E3A8A'), spaceBefore=2, spaceAfter=10)
    ])

    # Table of Candidates
    table_data = [[
        Paragraph("S.No", table_header_style),
        Paragraph("Application ID", table_header_style),
        Paragraph("Scholar Name", table_header_style),
        Paragraph("Category", table_header_style),
        Paragraph("Status", table_header_style)
    ]]

    if not candidates:
        table_data.append([
            Paragraph("—", center_cell_style),
            Paragraph("No eligible candidates found for this department.", cell_style),
            Paragraph("—", center_cell_style),
            Paragraph("—", center_cell_style),
            Paragraph("—", center_cell_style)
        ])
    else:
        for idx, c in enumerate(candidates, 1):
            table_data.append([
                Paragraph(str(idx), center_cell_style),
                Paragraph(str(c.get("application_id", "-")), center_cell_style),
                Paragraph(str(c.get("scholar_name", "-")), cell_style),
                Paragraph(str(c.get("category", "General")), center_cell_style),
                Paragraph("ELIGIBLE", center_cell_style)
            ])

    t = Table(table_data, colWidths=[40, 110, 220, 90, 80])
    t.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#1E3A8A')),
        ('PADDING', (0,0), (-1,-1), 5),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#CBD5E1')),
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, colors.HexColor('#F8FAFC')])
    ]))
    story.append(t)
    story.append(Spacer(1, 18))

    now_str = datetime.now().strftime("%d-%m-%Y %H:%M:%S")
    story.append(Paragraph(f"Published by Directorate of Research, PTU on {now_str}. This is a computer-generated list.", footer_style))

    doc.build(story)
    pdf_bytes = buffer.getvalue()
    buffer.close()
    return pdf_bytes

