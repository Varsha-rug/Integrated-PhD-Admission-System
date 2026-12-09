import io
from datetime import datetime
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, KeepTogether, PageBreak
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle

def format_boxed_digits(val_str, max_len=5):
    """Formats digits e.g. 78.50 as '[ 7 ] [ 8 ] . [ 5 ] [ 0 ]' matching Image 2."""
    if val_str is None or val_str == "":
        chars = [" "] * max_len
    else:
        chars = list(str(val_str).strip())
        while len(chars) < max_len:
            chars.insert(0, ' ')
        chars = chars[:max_len]
    
    parts = []
    for c in chars:
        if c == '.':
            parts.append(" . ")
        elif c == ' ':
            parts.append("[ &nbsp; ]")
        else:
            parts.append(f"[ <b>{c}</b> ]")
    return "&nbsp;&nbsp;".join(parts)

def generate_ptu_admission_form_pdf(
    applicant_data: dict,
    academic_data: dict,
    application_data: dict,
    payment_data: dict = None
) -> bytes:
    """
    Generates official PTU Ph.D. Admission Form & Certificate Verification Checklist PDF
    matching exact replicas of Image 2 (Admission Form) and Image 3 (Checklist).
    """
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=36,
        leftMargin=36,
        topMargin=30,
        bottomMargin=30
    )

    styles = getSampleStyleSheet()

    # Typography matching Image 2 & 3
    univ_main_header = ParagraphStyle(
        'UnivMainHeader',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=12,
        leading=15,
        alignment=1, # Center
        textColor=colors.black
    )

    dept_header = ParagraphStyle(
        'DeptHeader',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=11,
        leading=14,
        alignment=1,
        textColor=colors.black
    )

    title_bold = ParagraphStyle(
        'TitleBold',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=11,
        leading=14,
        alignment=1,
        textColor=colors.black
    )

    form_label = ParagraphStyle(
        'FormLabel',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=9,
        leading=12,
        textColor=colors.black
    )

    form_val = ParagraphStyle(
        'FormVal',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=9,
        leading=12,
        textColor=colors.black
    )

    formula_text = ParagraphStyle(
        'FormulaText',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=7.5,
        leading=10,
        textColor=colors.black
    )

    box_label = ParagraphStyle(
        'BoxLabel',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=8.5,
        leading=11,
        textColor=colors.black
    )

    table_cell = ParagraphStyle(
        'TableCell',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8,
        leading=11,
        textColor=colors.black
    )

    table_cell_bold = ParagraphStyle(
        'TableCellBold',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=8,
        leading=11,
        textColor=colors.black
    )

    story = []

    # =========================================================================
    # PAGE 1: EXACT REPLICA OF IMAGE 2 (Ph.D. ADMISSION FORM)
    # =========================================================================

    dept_name = str(application_data.get("department", "Information Technology")).strip()
    candidate_name = str(applicant_data.get("name", "N/A")).upper()
    reg_no = str(application_data.get("application_id", "N/A")).upper()
    
    # Header
    story.append(Paragraph("PUDUCHERRY TECHNOLOGICAL UNIVERSITY", univ_main_header))
    story.append(Paragraph("PUDUCHERRY", univ_main_header))
    story.append(Spacer(1, 4))
    story.append(Paragraph(f"Department of {dept_name}", dept_header))
    story.append(Spacer(1, 4))
    story.append(Paragraph("Ph.D. ADMISSION 2026 – 2027", title_bold))
    story.append(Spacer(1, 14))

    # Basic Info
    info_data = [
        [
            Paragraph("Name of the Candidate<br/>(in BLOCK letters)", form_label),
            Paragraph(":", form_label),
            Paragraph(f"<b>{candidate_name}</b>", form_val)
        ],
        [
            Paragraph("Reg. No", form_label),
            Paragraph(":", form_label),
            Paragraph(f"<b>{reg_no}</b>", form_val)
        ]
    ]
    t_info = Table(info_data, colWidths=[200, 15, 308])
    t_info.setStyle(TableStyle([
        ('VALIGN', (0,0), (-1,-1), 'TOP'),
        ('PADDING', (0,0), (-1,-1), 4),
    ]))
    story.append(t_info)
    story.append(Spacer(1, 10))

    # Calculated CGPA & Marks
    pg_std_pct = academic_data.get("pg_percentage", 0.0)
    pg_mark_str = f"{pg_std_pct:.2f}" if pg_std_pct else ""

    normalized_20 = 0.0
    if pg_std_pct and pg_std_pct >= 60.0:
        normalized_20 = max(0.0, ((pg_std_pct - 55.0) / 45.0) * 20.0)
    norm_20_str = f"{normalized_20:.2f}" if normalized_20 > 0 else "0.00"

    ent_marks = application_data.get("entrance_marks")
    ent_str = f"{ent_marks:.2f}" if ent_marks is not None else ""

    int_marks = application_data.get("interview_marks")
    int_str = f"{int_marks:.2f}" if int_marks is not None else ""

    cgpa_boxed_html = format_boxed_digits(pg_mark_str, 5)
    norm20_boxed_html = format_boxed_digits(norm_20_str, 4)

    marks_data = [
        [
            Paragraph("CGPA /Percentage in Qualifying<br/>PG exam:", form_label),
            Paragraph(":", form_label),
            Paragraph(cgpa_boxed_html, form_val)
        ],
        [
            Paragraph("Marks scored in qualifying post graduate degree examination over and above the minimum prescribed marks (20)", form_label),
            Paragraph(":", form_label),
            Paragraph(norm20_boxed_html, form_val)
        ]
    ]
    t_marks = Table(marks_data, colWidths=[240, 15, 268])
    t_marks.setStyle(TableStyle([
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ('PADDING', (0,0), (-1,-1), 4),
    ]))
    story.append(t_marks)
    story.append(Spacer(1, 4))

    # Formula explanation text (Exact text from Image 2)
    formula_box = [
        [Paragraph("(In case of CGPA (A= (((CGPA*10)-60)/40)*20.<br/>In case of Percentage = ((Percentage-55)/45)*20.<br/>In case of CGPA=less than 6 or percentage less than 60%, the normalized merit mark Is Zero.)", formula_text)]
    ]
    t_formula = Table(formula_box, colWidths=[523])
    t_formula.setStyle(TableStyle([('PADDING', (0,0), (-1,-1), 2)]))
    story.append(t_formula)
    story.append(Spacer(1, 10))

    # Entrance & Interview Marks
    ent_boxed_html = format_boxed_digits(ent_str, 4)
    int_boxed_html = format_boxed_digits(int_str, 4)

    exam_data = [
        [
            Paragraph("Entrance Marks", form_label),
            Paragraph(":", form_label),
            Paragraph(ent_boxed_html, form_val)
        ],
        [
            Paragraph("Interview Marks (30)", form_label),
            Paragraph(":", form_label),
            Paragraph(int_boxed_html, form_val)
        ]
    ]
    t_exam = Table(exam_data, colWidths=[200, 15, 308])
    t_exam.setStyle(TableStyle([
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ('PADDING', (0,0), (-1,-1), 4),
    ]))
    story.append(t_exam)
    story.append(Spacer(1, 10))

    # Mode Category (FT, PT Int, PT Ext)
    app_mode = str(application_data.get("admission_mode", "Full Time")).strip().upper()
    is_ft = "FULL" in app_mode or app_mode == "FT"
    is_pt_int = "INTERNAL" in app_mode or app_mode == "PT(INT.)" or app_mode == "PT_INT"
    is_pt_ext = "EXTERNAL" in app_mode or app_mode == "PT(EXT.)" or app_mode == "PT_EXT"

    ft_b = "[ <b>FT</b> ]" if is_ft else "[ &nbsp;FT&nbsp; ]"
    pt_int_b = "[ <b>PT(Int.)</b> ]" if is_pt_int else "[ &nbsp;PT(Int.)&nbsp; ]"
    pt_ext_b = "[ <b>PT(Ext.)</b> ]" if is_pt_ext else "[ &nbsp;PT(Ext.)&nbsp; ]"

    mode_html = f"{ft_b}&nbsp;&nbsp;&nbsp;&nbsp;{pt_int_b}&nbsp;&nbsp;&nbsp;&nbsp;{pt_ext_b}"

    mode_data = [
        [
            Paragraph("Category under<br/>Which seat is claimed", form_label),
            Paragraph(":", form_label),
            Paragraph(mode_html, form_val)
        ]
    ]
    t_mode = Table(mode_data, colWidths=[200, 15, 308])
    t_mode.setStyle(TableStyle([
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ('PADDING', (0,0), (-1,-1), 4),
    ]))
    story.append(t_mode)
    story.append(Spacer(1, 10))

    # Regional Claim (Puducherry State vs Other State)
    state_str = str(applicant_data.get("state_ut_os", "")).strip()
    raw_cat = str(applicant_data.get("category", "GE")).strip().upper()
    is_os = raw_cat.startswith("OS-") or "OTHER" in state_str.upper()
    is_puducherry = not is_os and ("puducherry" in state_str.lower() or state_str.lower() in ["py", "pondy", "ut"])

    norm_cat = raw_cat
    for pfx in ("OS-", "OS_", "OS "):
        if norm_cat.startswith(pfx):
            norm_cat = norm_cat[len(pfx):].strip()
    if norm_cat in ("OTHER", "OTHERS", "OPEN", "OC", "UR", "UNRESERVED", "GENERAL"):
        norm_cat = "GE"

    reg_claim_text = "<b>: Puducherry</b>" if is_puducherry else "<b>: Other</b>"

    if is_puducherry:
        cats = ["GE", "OBC", "BCM", "MBC", "EBC", "BT", "SC", "ST", "EWS"]
    else:
        cats = ["GE", "OBC", "MBC", "SC", "ST", "EWS", "BCM", "EBC", "BT"]

    cat_html_list = []
    for c in cats:
        active = False
        if c == norm_cat:
            active = True
        elif c == "GE" and norm_cat in ["GE", "GENERAL", "OPEN", "OC", "UR", "OTHER"]:
            active = True
        elif c == "SC" and norm_cat in ["SC/ST"]:
            active = True
        elif c == "OBC" and norm_cat in ["BC", "OBC-NCL"]:
            active = True
        elif c == "EBC" and norm_cat in ["EWS"]:
            active = True
        elif c == "EWS" and norm_cat in ["EBC"]:
            active = True

        if active:
            cat_html_list.append(f"[ <b>{c}</b> ]")
        else:
            cat_html_list.append(f"[ {c} ]")

    cat_boxes_str = "&nbsp;&nbsp;".join(cat_html_list)

    reg_data = [
        [
            Paragraph("Regional Claim<br/>Puducherry State", form_label),
            Paragraph(reg_claim_text, form_label)
        ],
        [
            "",
            Paragraph(cat_boxes_str, form_val)
        ]
    ]
    t_reg = Table(reg_data, colWidths=[200, 323])
    t_reg.setStyle(TableStyle([
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ('PADDING', (0,0), (-1,-1), 4),
    ]))
    story.append(t_reg)
    story.append(Spacer(1, 20))

    # Declaration / Candidate & DRC Signatures
    sig_data = [
        [
            Paragraph("<b>Signature of Candidate</b>", box_label),
            Paragraph("<b>Scrutiny Committee</b>", box_label),
            Paragraph("<b>Head of Department</b>", box_label),
            Paragraph("<b>Director (Research)</b>", box_label)
        ],
        [
            Paragraph("<br/><br/>Date: _____________", formula_text),
            Paragraph("<br/><br/>1. ________________<br/>2. ________________", formula_text),
            Paragraph("<br/><br/>Signature & Seal", formula_text),
            Paragraph("<br/><br/>PTU DoR", formula_text)
        ]
    ]
    t_sig = Table(sig_data, colWidths=[130, 130, 130, 133])
    t_sig.setStyle(TableStyle([
        ('BOX', (0,0), (-1,-1), 1, colors.black),
        ('INNERGRID', (0,0), (-1,-1), 0.5, colors.black),
        ('ALIGN', (0,0), (-1,-1), 'CENTER'),
        ('PADDING', (0,0), (-1,-1), 6),
    ]))
    story.append(KeepTogether(t_sig))

    # =========================================================================
    # PAGE 2: EXACT REPLICA OF IMAGE 3 (CERTIFICATE VERIFICATION CHECK LIST)
    # =========================================================================
    story.append(PageBreak())

    story.append(Paragraph("PUDUCHERRY TECHNOLOGICAL UNIVERSITY, PUDUCHERRY", univ_main_header))
    story.append(Spacer(1, 4))
    story.append(Paragraph("CERTIFICATE VERIFICATION CHECK LIST :(Strike out whichever is not applicable)", title_bold))
    story.append(Spacer(1, 10))

    chk_headers = [
        Paragraph("<b>S.No.</b>", table_cell_bold),
        Paragraph("<b>Certificates / Documents Description</b>", table_cell_bold),
        Paragraph("<b>Verification Status</b>", table_cell_bold)
    ]

    checklist_rows = [
        chk_headers,
        [Paragraph("1.", table_cell), Paragraph("High School/Higher Secondary Certificate/Birth Certificate for verification of Date of Birth", table_cell), Paragraph("[ &nbsp; ] Verified", table_cell)],
        [Paragraph("2.", table_cell), Paragraph("H.Sc. Mark sheet", table_cell), Paragraph("[ &nbsp; ] Verified", table_cell)],
        [Paragraph("3.", table_cell), Paragraph("B.E /B.Tech/B.Sc/B.A Degree Certificate", table_cell), Paragraph("[ &nbsp; ] Verified", table_cell)],
        [Paragraph("4.", table_cell), Paragraph("M.E/M.Tech./M.Sc/MCA/M.A Degree Certificate", table_cell), Paragraph("[ &nbsp; ] Verified", table_cell)],
        [Paragraph("5.", table_cell), Paragraph("PG Mark sheets", table_cell), Paragraph("[ &nbsp; ] Verified", table_cell)],
        [Paragraph("6.", table_cell), Paragraph("Transfer Certificate & Conduct Certificate", table_cell), Paragraph("[ &nbsp; ] Verified", table_cell)],
        [Paragraph("7.", table_cell), Paragraph("Residence Certificate to claim Puducherry U.T (to be endorsed/obtained on or after 24.08.2021)", table_cell), Paragraph("[ &nbsp; ] " + ("Verified (UT)" if is_puducherry else "N/A (Other State)"), table_cell)],
        [Paragraph("8.", table_cell), Paragraph("Community / Freedom Fighter / Ex-Serviceman/ Person with Disabilities/Sports certificates, if applicable", table_cell), Paragraph("[ &nbsp; ] Verified", table_cell)],
        [Paragraph("9.", table_cell), Paragraph("Research proposal not exceeding 2 pages. (8 copies)", table_cell), Paragraph("[ &nbsp; ] Verified", table_cell)],
        [Paragraph("10.", table_cell), Paragraph("Reprint of Research Publications( if any)", table_cell), Paragraph("[ &nbsp; ] Verified", table_cell)],
        [Paragraph("11.", table_cell_bold), Paragraph("<b>Additional Documents For Part Time candidates only:</b>", table_cell_bold), Paragraph("", table_cell)],
        [Paragraph("12.", table_cell), Paragraph("No Objection Certificate as given in Form(i) (attached)", table_cell), Paragraph("[ &nbsp; ] " + ("Verified" if not is_ft else "N/A (Full Time)"), table_cell)],
        [Paragraph("13.", table_cell), Paragraph("Experience Certificate as given in Form(ii) (<i>Experience will be counted after obtaining qualifying degree (PG)</i>)", table_cell), Paragraph("[ &nbsp; ] " + ("Verified" if not is_ft else "N/A (Full Time)"), table_cell)],
        [Paragraph("14.", table_cell), Paragraph("Proof of AICTE affiliation of Institute / Centrally Funded Research Institute candidates", table_cell), Paragraph("[ &nbsp; ] " + ("Verified" if not is_ft else "N/A (Full Time)"), table_cell)],
        [Paragraph("15.", table_cell_bold), Paragraph("<b>Additional Documents For Other state candidates who claim OBC (if applicable)</b><br/><i>To claim OBC status,(if applicable) non creamy layer OBC certificate dated on or after 24.08.2022 is to be produced</i>", table_cell), Paragraph("[ &nbsp; ] " + ("Verified (OBC)" if (not is_puducherry and candidate_cat == "OBC") else "N/A"), table_cell)],
        [Paragraph("16.", table_cell_bold), Paragraph("<b>Additional Document for the candidate who have applied under FN only:</b><br/><i>Sponsorship certificate by Government of India or their respective Government on any exchange programme are admitted in this category.</i>", table_cell), Paragraph("[ &nbsp; ] N/A", table_cell)],
        [Paragraph("17.", table_cell_bold), Paragraph("<b>Additional Comments/ Remarks</b><br/>1. <i>Candidates from Polytechnic colleges and school will be considered only for Full –Time Ph.D mode</i><br/>2. <i>The shortlisted candidates for Part time mode will be considered for admission only if their institute is recognized as Research centre by PTU fulfilling the conditions as in PTU Ph.D regulations.</i><br/>3. <i>Admitted candidates (both part-time and full-time) have to do the coursework in PTU campus as per regulation (in offline mode only)</i>", table_cell), Paragraph("", table_cell)]
    ]

    t_chk = Table(checklist_rows, colWidths=[35, 368, 120])
    t_chk.setStyle(TableStyle([
        ('BOX', (0,0), (-1,-1), 1, colors.black),
        ('INNERGRID', (0,0), (-1,-1), 0.5, colors.black),
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#f1f5f9')),
        ('BACKGROUND', (0,11), (-1,11), colors.HexColor('#f8fafc')),
        ('SPAN', (1,11), (2,11)),
        ('BACKGROUND', (0,15), (-1,15), colors.HexColor('#f8fafc')),
        ('SPAN', (1,17), (2,17)),
        ('PADDING', (0,0), (-1,-1), 3),
        ('VALIGN', (0,0), (-1,-1), 'TOP'),
    ]))
    story.append(t_chk)
    story.append(Spacer(1, 10))

    now_str = datetime.now().strftime("%d-%m-%Y %H:%M:%S")
    story.append(Paragraph(
        f"<font size=7 color='#64748b'>Note: Official PTU Directorate of Research Admission Document. Candidate: {candidate_name} ({reg_no}). Generated on {now_str}.</font>",
        ParagraphStyle('FootNote2', parent=styles['Normal'], alignment=1)
    ))

    doc.build(story)
    pdf_bytes = buffer.getvalue()
    buffer.close()
    return pdf_bytes
