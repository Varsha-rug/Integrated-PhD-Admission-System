import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from app.database.indexes import ensure_indexes
from app.routes import (
    auth, applicants, departments, applications, documents, verification, payments, receipts
)

app = FastAPI(
    title="PhD Registration with Eligible Branch Allotment System",
    version="1.0.0",
    description="Full-stack PhD Admission System for Puducherry Technological University (PTU) Directorate of Research"
)

# CORS middleware configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from fastapi.responses import FileResponse, JSONResponse

# Disable browser caching and catch unhandled runtime/database errors cleanly as JSON
@app.middleware("http")
async def add_no_cache_header(request, call_next):
    try:
        response = await call_next(request)
    except RuntimeError as exc:
        response = JSONResponse(
            status_code=503,
            content={"detail": f"Database Error: {str(exc)}"}
        )
    except Exception as exc:
        err_msg = str(exc)
        if "SSL handshake failed" in err_msg or "TLSV1_ALERT_INTERNAL_ERROR" in err_msg or "ServerSelectionTimeoutError" in err_msg:
            detail = (
                "MongoDB Atlas Connection Error: Unable to connect to PTU-PhD-Cluster. "
                "Your current IP address is not allowed in MongoDB Atlas Network Access. "
                "Please add your current IP address (or 0.0.0.0/0) in MongoDB Atlas > Security > Network Access."
            )
        else:
            detail = f"Server Error: {err_msg}"
        response = JSONResponse(
            status_code=503,
            content={"detail": detail}
        )

    response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
    response.headers["Pragma"] = "no-cache"
    response.headers["Expires"] = "0"
    return response



# Include API Routers
app.include_router(auth.router)
app.include_router(applicants.router)
app.include_router(departments.router)
app.include_router(applications.router)
app.include_router(applications.admin_router)
app.include_router(documents.router)
app.include_router(verification.router)
app.include_router(payments.router)
app.include_router(receipts.router)


# Mount Frontend static files
FRONTEND_DIR = os.path.join(os.path.dirname(__file__), "..", "..", "frontend")
if os.path.exists(FRONTEND_DIR):
    app.mount("/static", StaticFiles(directory=FRONTEND_DIR), name="static")

@app.on_event("startup")
def on_startup():
    """Ensure database indexes exist without wiping data or resetting counters."""
    try:
        ensure_indexes()
    except Exception as e:
        print(f"[STARTUP WARNING] Database index setup deferred: {e}")

@app.get("/api/health")
def health_check():
    return {"status": "online", "system": "PhD Registration & Branch Allotment System v1.0"}

@app.get("/")
def serve_frontend_index():
    index_path = os.path.join(FRONTEND_DIR, "index.html")
    if os.path.exists(index_path):
        return FileResponse(index_path)
    return {"message": "PhD Admission Portal API is running. Access /docs for API Swagger UI."}

import urllib.request
import urllib.error
from fastapi.responses import Response

@app.get("/prospectus")
@app.get("/api/prospectus")
def serve_prospectus():
    pdf_path = os.path.join(FRONTEND_DIR, "assets", "ptu-phd-admission-prospectus-2026-27.pdf")
    if os.path.exists(pdf_path):
        return FileResponse(
            pdf_path,
            media_type="application/pdf",
            headers={"Content-Disposition": 'inline; filename="ptu-phd-admission-prospectus-2026-27.pdf"'}
        )
    return JSONResponse(status_code=404, content={"detail": "Prospectus PDF not found."})

@app.get("/api/results/departments")
def get_public_results_departments():
    # 1. Try to fetch from Module 2 API (port 5000)
    try:
        url = "http://127.0.0.1:5000/api/results/public/published-departments"
        req = urllib.request.Request(url, headers={"User-Agent": "PTU-Portal/1.0"})
        with urllib.request.urlopen(req, timeout=4) as resp:
            if resp.status == 200:
                import json
                data = json.loads(resp.read().decode())
                return data
    except Exception:
        pass

    # 2. Fallback using poe_rp_db directly
    from app.config import RAW_DEPARTMENTS
    try:
        from app.database.connection import get_database
        poe_db = get_database("poe_rp_db")
        pub_state = poe_db.publication_state.find_one({
            "$or": [{"academicYear": "2026-27"}, {"academicYear": "2026–27"}]
        })
        is_global = bool(pub_state and pub_state.get("isPublished"))
        dept_pubs = list(poe_db.department_publication_state.find({}))
        pub_map = {str(d.get("departmentCode", "")).upper().strip(): d for d in dept_pubs}

        dept_list = []
        for code, name in RAW_DEPARTMENTS.items():
            code_upper = code.upper().strip()
            pub_doc = pub_map.get(code_upper)
            is_pub = is_global or bool(pub_doc and pub_doc.get("isPublished"))
            pub_at = pub_doc.get("publishedAt") if pub_doc else (pub_state.get("publishedAt") if pub_state else None)
            dept_list.append({
                "code": code_upper,
                "name": name,
                "isPublished": is_pub,
                "publishedAt": pub_at.isoformat() if pub_at and hasattr(pub_at, "isoformat") else None,
                "pdfUrl": f"/api/results/department-pdf/{code_upper}"
            })
        return {
            "success": True,
            "isGloballyPublished": is_global,
            "departments": dept_list
        }
    except Exception as exc:
        dept_list = [
            {"code": code.upper(), "name": name, "isPublished": False, "pdfUrl": f"/api/results/department-pdf/{code.upper()}"}
            for code, name in RAW_DEPARTMENTS.items()
        ]
        return {"success": True, "departments": dept_list, "fallback": True, "error": str(exc)}

@app.get("/api/results/department-pdf/{department_code}")
def get_public_department_pdf(department_code: str):
    clean_dept = department_code.upper().strip()
    # 1. Fetch official PDF from Module 2 (POE-RP Express backend)
    try:
        url = f"http://127.0.0.1:5000/api/results/public/department-pdf?dept={clean_dept}"
        req = urllib.request.Request(url, headers={"User-Agent": "PTU-Portal/1.0"})
        with urllib.request.urlopen(req, timeout=8) as resp:
            if resp.status == 200:
                pdf_bytes = resp.read()
                return Response(
                    content=pdf_bytes,
                    media_type="application/pdf",
                    headers={"Content-Disposition": f'inline; filename="PTU_Consolidated_{clean_dept}_Results_2026.pdf"'}
                )
    except Exception:
        pass

    # 2. Fallback: generate department PDF using ReportLab
    try:
        from app.services.department_result_pdf_service import generate_dept_result_pdf
        pdf_bytes = generate_dept_result_pdf(clean_dept)
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f'inline; filename="PTU_Consolidated_{clean_dept}_Results_2026.pdf"'}
        )
    except Exception as gen_err:
        return JSONResponse(
            status_code=500,
            content={"success": False, "error": f"Failed to retrieve results PDF: {str(gen_err)}"}
        )

