import os
import sys
import pymongo

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'backend'))

from app.database.connection import get_mongo_client, get_database

def migrate():
    print("============================================================")
    print(" PHASE 5: SAFELY MIGRATING DATA FROM LOCAL TO ATLAS")
    print("============================================================")

    # 1. Connect to Local MongoDB
    local_client = pymongo.MongoClient('mongodb://localhost:27017/', serverSelectionTimeoutMS=3000)
    local_client.admin.command('ping')
    local_db = local_client['phd_admission_system']

    # 2. Connect to Atlas MongoDB
    atlas_client = get_mongo_client()
    atlas_client.admin.command('ping')
    atlas_db = get_database()

    print("Source (Local):", local_db.name, "at localhost:27017")
    print("Destination (Atlas):", atlas_db.name, "at PTU-PhD-Cluster")
    print("------------------------------------------------------------")

    collections = ['applicants', 'applications', 'academic_details', 'documents', 'payments', 'counters']
    stats = {}

    for col_name in collections:
        local_docs = list(local_db[col_name].find())
        inserted_or_updated = 0
        skipped = 0

        for doc in local_docs:
            doc_id = doc['_id']
            # Safely upsert into Atlas using _id to preserve ObjectIds & avoid duplicates
            result = atlas_db[col_name].replace_one({'_id': doc_id}, doc, upsert=True)
            if result.upserted_id or result.modified_count > 0:
                inserted_or_updated += 1
            else:
                skipped += 1

        atlas_count = atlas_db[col_name].count_documents({})
        stats[col_name] = {
            'local_count': len(local_docs),
            'atlas_count': atlas_count,
            'synced': inserted_or_updated,
            'already_in_sync': skipped
        }
        print(f"  [OK] Collection [{col_name}]: Local={len(local_docs)} | Atlas={atlas_count} | Synced={inserted_or_updated} | Existing={skipped}")

    # Preserve / ensure indexes in Atlas
    print("\nEnsuring Indexes in Atlas...")
    atlas_db.applicants.create_index("email", unique=True)
    atlas_db.applications.create_index("application_id", unique=True)
    atlas_db.applications.create_index("applicant_id")
    atlas_db.payments.create_index("transaction_id", unique=True)
    atlas_db.counters.create_index([("year", 1), ("department_code", 1)], unique=True)
    print("  [OK] Indexes verified.")

    print("\nMigration Complete Successfully!")
    return stats

if __name__ == '__main__':
    migrate()
