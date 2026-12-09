import logging
from app.database.connection import get_database

logger = logging.getLogger("phd_admission")

def ensure_indexes(db_name: str = None):
    """
    Creates necessary collection indexes for the single `applicants` collection.
    """
    try:
        db = get_database(db_name)
        
        # applicants indexes
        db.applicants.create_index("email", unique=True)
        try:
            db.applicants.create_index(
                "applicant_id",
                unique=True,
                partialFilterExpression={"applicant_id": {"$type": "string"}}
            )
        except Exception:
            try:
                db.applicants.drop_index("applicant_id_1")
                db.applicants.create_index(
                    "applicant_id",
                    unique=True,
                    partialFilterExpression={"applicant_id": {"$type": "string"}}
                )
            except Exception:
                pass
        db.applicants.create_index("applications.application_id")
        db.applicants.create_index("applications.permanent_application_id")
        db.applicants.create_index("applications.department_code")
        
        # eligible_candidates common collection index
        db.eligible_candidates.create_index("dept_id", unique=True)
        
        logger.info("Database indexes ensured successfully on applicants collection.")
    except Exception as e:
        logger.error(f"Error creating database indexes: {e}")
