"""
FECI - PhD Admission System Backend (Python / FastAPI)
Replaces the Node.js/Express backend with an equivalent FastAPI application.

Run:
    uvicorn main:app --host 0.0.0.0 --port 5000
"""

import sys
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pathlib import Path

from database import close_connections
from services.poe_sync_service import poe_sync_service

from routes.candidates import router as candidates_router
from routes.applicants import router as applicants_router
from routes.results import router as results_router
from routes.interviews import router as interviews_router
from routes.merit_ranking import router as merit_ranking_router
from routes.process import router as process_router
from routes.email import router as email_router
from routes.auth import router as auth_router
from routes.consolidated import router as consolidated_router


# ── Startup / Shutdown ─────────────────────────────────────────────────────────

def _run_initial_sync():
    """Run full sync from poe_rp_db into feci in a background thread."""
    try:
        res = poe_sync_service.sync()
        print(f"[STARTUP] POE synchronization result: {res}")
    except Exception as e:
        print(f"[WARN] Initial POE synchronization warning: {e}")

    try:
        poe_sync_service.start_background_sync(interval_seconds=15)
    except Exception as e:
        print(f"[WARN] Background sync initialization warning: {e}")


@asynccontextmanager
async def lifespan(app: FastAPI):
    print("[SERVER] PhD Admission System Python Backend starting up...")

    # Perform initial sync in a daemon thread to avoid blocking ASGI startup
    sync_thread = threading.Thread(target=_run_initial_sync, daemon=True)
    sync_thread.start()

    yield  # — server is running here —

    print("[SHUTDOWN] Stopping background POE sync and closing database connections...")
    try:
        poe_sync_service.stop_background_sync()
    except Exception as e:
        print(f"[SHUTDOWN WARN] {e}")
    close_connections()
    print("[SHUTDOWN] Cleanup complete.")


# ── FastAPI App ────────────────────────────────────────────────────────────────

app = FastAPI(
    title="FECI - PhD Admission System",
    description="Filtered Eligible Candidates for Interview — Backend API",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ────────────────────────────────────────────────────────────────────

app.include_router(candidates_router, prefix="/api/candidates")
app.include_router(applicants_router, prefix="/api/applicants")
app.include_router(results_router, prefix="/api/results")
app.include_router(interviews_router, prefix="/api/interviews")
app.include_router(merit_ranking_router, prefix="/api/merit-ranking")
app.include_router(process_router, prefix="/api/process")
app.include_router(email_router, prefix="/api/email")
app.include_router(auth_router, prefix="/api/auth")
app.include_router(consolidated_router, prefix="/api/consolidated-collection")
app.include_router(consolidated_router, prefix="/api/consolidated")

# ── Static Admission Forms Mount ───────────────────────────────────────────────
forms_dir = Path(__file__).resolve().parent.parent / "frontend" / "public" / "admission_forms"
if forms_dir.exists():
    app.mount("/admission_forms", StaticFiles(directory=str(forms_dir)), name="admission_forms")

# ── Health Check & Root ────────────────────────────────────────────────────────

@app.get("/")
def root():
    return {"status": "ok", "message": "PhD Admission System Backend running"}

@app.get("/api/health")
def health():
    return {"status": "ok", "message": "PhD Admission System Backend running"}


# ── Dev entrypoint ─────────────────────────────────────────────────────────────

if __name__ == "__main__":
    import uvicorn
    import os

    port = int(os.getenv("PORT", 5001))
    print(f"[SERVER] Starting Uvicorn on http://localhost:{port}")
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)

