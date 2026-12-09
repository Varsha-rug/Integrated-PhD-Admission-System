import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'backend'))

from app.database.connection import get_database

def view_db():
    try:
        db = get_database()
        print("\n============================================================")
        print(" MONGODB ATLAS LIVE DATABASE VIEWER: phd_admission_system")
        print("============================================================\n")

        print("--- 1. APPLICANTS COLLECTION ---")
        applicants = list(db.applicants.find())
        if not applicants:
            print("No applicants found.")
        for idx, app in enumerate(applicants, 1):
            print(f"{idx}. ID: {app.get('applicant_id')} | Name: {app.get('name')} | Email: {app.get('email')} | Category: {app.get('category', 'General')} | State: {app.get('state_ut_os')}")

        print("\n--- 2. ACADEMIC DETAILS COLLECTION ---")
        academics = list(db.academic_details.find())
        if not academics:
            print("No academic details found.")
        for idx, ac in enumerate(academics, 1):
            print(f"{idx}. App ID: {ac.get('applicant_id')} | UG: {ac.get('ug_degree')} ({ac.get('ug_branch')}) - Marks: {ac.get('ug_mark_value')} ({ac.get('ug_mark_type')}) [Std: {ac.get('ug_percentage')}%] | PG: {ac.get('pg_degree')} ({ac.get('pg_branch')}) - Marks: {ac.get('pg_mark_value')} ({ac.get('pg_mark_type')}) [Std: {ac.get('pg_percentage')}%]")

        print("\n--- 3. APPLICATIONS COLLECTION ---")
        applications = list(db.applications.find())
        if not applications:
            print("No applications found.")
        for idx, app in enumerate(applications, 1):
            print(f"{idx}. App ID: {app.get('application_id')} | Dept: {app.get('department')} | Status: {app.get('status')}")

        print("\n--- 4. DOCUMENTS COLLECTION ---")
        documents = list(db.documents.find())
        if not documents:
            print("No documents found.")
        for idx, doc in enumerate(documents, 1):
            print(f"{idx}. Doc ID: {doc.get('document_id')} | App ID: {doc.get('application_id')} | Type: {doc.get('document_type')} | Status: {doc.get('verification_status')}")

        print("\n--- 5. PAYMENTS COLLECTION ---")
        payments = list(db.payments.find())
        if not payments:
            print("No payments found.")
        for idx, pay in enumerate(payments, 1):
            print(f"{idx}. Txn ID: {pay.get('transaction_id')} | App ID: {pay.get('application_id')} | Amount: Rs.{pay.get('amount')} | Method: {pay.get('payment_method')} | Status: {pay.get('payment_status')}")

        print("\n--- 6. COUNTERS COLLECTION ---")
        counters = list(db.counters.find())
        if not counters:
            print("No counters found.")
        for idx, cnt in enumerate(counters, 1):
            print(f"{idx}. Year: {cnt.get('year')} | Dept: {cnt.get('department_code')} | Sequence: {cnt.get('current_sequence')}")

        print("\n============================================================\n")
    except Exception as e:
        print("Error connecting to database:", e)

if __name__ == "__main__":
    view_db()
