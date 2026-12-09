import io
from datetime import datetime
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from app.database.connection import get_database
from app.config import RAW_DEPARTMENTS

def generate_dept_result_pdf(dept_code: str) -> bytes:
    clean_code = str(dept_code).upper().strip()
    dept_name = RAW_DEPARTMENTS.get(clean_code, f"Department of {clean_code}")
    
    db = get_database("poe_rp_db")
    
    # 1. Fetch cleared candidates
    query = {"$or": [{"departmentShortName": clean_code}, {"dept_code": clean_code}], "isCleared": True}
    candidates = list(db.department_cleared_results.find(query))
    
    if not candidates:
        dept_lower = clean_code.lower()
        candidates = list(db[f"cleared_exam_can_{dept_lower}"].find({}))
    
    # Sort strictly descending by score
    def get_score(c):
        s150 = c.get("examinationScore150")
        if s150 is not None:
            return float(s150)
        tot = c.get("totalScore")
        if tot is not None:
            return float(tot)
        sc = c.get("exam_score")
        if sc is not None:
            return float(sc) * 5.0
        return 0.0

    candidates.sort(key=lambda c: (-get_score(c), str(c.get("app_id") or c.get("candidateAppId") or "")))
    
    # 2. Build PDF Document
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=30,
        rightMargin=30,
        topMargin=30,
        bottomMargin=30
    )
    
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        'DocTitle',
        parent=styles['Heading1'],
        fontName='Helvetica-Bold',
        fontSize=15,
        leading=18,
        alignment=1,
        textColor=colors.HexColor('#002147')
    )
    sub_style = ParagraphStyle(
        'DocSub',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=10,
        leading=13,
        alignment=1,
        textColor=colors.HexColor('#003366')
    )
    dept_style = ParagraphStyle(
        'DocDept',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=11,
        leading=15,
        alignment=1,
        textColor=colors.HexColor('#1e293b')
    )
    meta_style = ParagraphStyle(
        'DocMeta',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8.5,
        leading=11,
        alignment=1,
        textColor=colors.HexColor('#64748b')
    )
    cell_style = ParagraphStyle(
        'CellText',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8,
        leading=10,
        textColor=colors.HexColor('#0f172a')
    )
    cell_bold = ParagraphStyle(
        'CellBold',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=8,
        leading=10,
        textColor=colors.HexColor('#0f172a')
    )
    
    elements = []
    
    # University Header
    elements.append(Paragraph("PUDUCHERRY TECHNOLOGICAL UNIVERSITY", title_style))
    elements.append(Spacer(1, 3))
    elements.append(Paragraph("DIRECTORATE OF RESEARCH (DoR)", sub_style))
    elements.append(Spacer(1, 4))
    elements.append(Paragraph(f"FINAL ENTRANCE EXAMINATION RESULTS 2026–27", sub_style))
    elements.append(Spacer(1, 3))
    elements.append(Paragraph(f"DEPARTMENT: {dept_name.upper()} ({clean_code})", dept_style))
    elements.append(Spacer(1, 4))
    pub_date = datetime.now().strftime("%d %B %Y")
    elements.append(Paragraph(f"Official Publication Date: {pub_date}   |   Total Cleared Candidates: {len(candidates)}", meta_style))
    elements.append(Spacer(1, 14))
    
    # Table Header & Rows
    table_data = [
        [
            Paragraph("<b>S.No</b>", cell_bold),
            Paragraph("<b>Candidate ID</b>", cell_bold),
            Paragraph("<b>Candidate Name</b>", cell_bold),
            Paragraph("<b>Dept</b>", cell_bold),
            Paragraph("<b>Original<br/>(150 Marks)</b>", cell_bold),
            Paragraph("<b>Converted<br/>(30 Marks)</b>", cell_bold),
            Paragraph("<b>Dept. Rank</b>", cell_bold),
            Paragraph("<b>Outcome</b>", cell_bold),
        ]
    ]
    
    if not candidates:
        table_data.append([
            Paragraph("1", cell_style),
            Paragraph("-", cell_style),
            Paragraph("No cleared candidates scored > 60 in this department.", cell_style),
            Paragraph(clean_code, cell_style),
            Paragraph("-", cell_style),
            Paragraph("-", cell_style),
            Paragraph("-", cell_style),
            Paragraph("None", cell_style)
        ])
    else:
        for idx, c in enumerate(candidates, start=1):
            app_id = str(c.get("app_id") or c.get("candidateAppId") or "").strip()
            name = str(c.get("name") or c.get("candidateName") or "Candidate").strip()
            score150 = get_score(c)
            conv30 = (score150 / 150.0) * 30.0
            rank_str = str(idx)
            outcome = "CLEARED" if (c.get("isCleared") or score150 > 60) else "NOT CLEARED"
            
            table_data.append([
                Paragraph(str(idx), cell_style),
                Paragraph(f"<b>{app_id}</b>", cell_bold),
                Paragraph(name, cell_style),
                Paragraph(clean_code, cell_style),
                Paragraph(f"{score150:.2f}", cell_style),
                Paragraph(f"<b>{conv30:.2f}</b>", cell_bold),
                Paragraph(rank_str, cell_bold),
                Paragraph(f"<font color='#065f46'><b>{outcome}</b></font>", cell_bold),
            ])
            
    col_widths = [32, 85, 135, 55, 68, 68, 55, 62]
    result_table = Table(table_data, colWidths=col_widths, repeatRows=1)
    result_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#002147')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('ALIGN', (2, 1), (2, -1), 'LEFT'),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
        ('TOPPADDING', (0, 0), (-1, -1), 5),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#cbd5e1')),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#f8fafc')]),
    ]))
    
    elements.append(result_table)
    elements.append(Spacer(1, 30))
    
    # Signatures
    sig_data = [
        [
            Paragraph("<b>Convenor</b><br/>Ph.D. Entrance Examination", meta_style),
            Paragraph("<b>Associate Dean</b><br/>Directorate of Research", meta_style),
            Paragraph("<b>Director (Research)</b><br/>Puducherry Technological University", meta_style),
        ]
    ]
    sig_table = Table(sig_data, colWidths=[180, 180, 180])
    sig_table.setStyle(TableStyle([
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
    ]))
    elements.append(sig_table)
    
    doc.build(elements)
    buffer.seek(0)
    return buffer.getvalue()
