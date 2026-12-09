import os
import json
import pymongo
from bson import json_util

BACKUP_DIR = os.path.join(os.path.dirname(__file__), '..', 'backup')
os.makedirs(BACKUP_DIR, exist_ok=True)

def backup_local_database():
    print("============================================================")
    print(" PHASE 4: BACKING UP LOCAL DATABASE (localhost:27017)")
    print("============================================================")
    
    local_client = pymongo.MongoClient('mongodb://localhost:27017/', serverSelectionTimeoutMS=3000)
    local_client.admin.command('ping')
    
    local_db = local_client['phd_admission_system']
    collections = ['applicants', 'applications', 'academic_details', 'documents', 'payments', 'counters']
    
    backup_summary = {}
    
    for col_name in collections:
        docs = list(local_db[col_name].find())
        file_path = os.path.join(BACKUP_DIR, f"{col_name}.json")
        
        with open(file_path, 'w', encoding='utf-8') as f:
            f.write(json_util.dumps(docs, indent=2))
        
        backup_summary[col_name] = len(docs)
        print(f"  [OK] Exported {len(docs)} documents from [{col_name}] -> {file_path}")
    
    print("\nBackup Completed Successfully! Files saved in:", os.path.abspath(BACKUP_DIR))
    return backup_summary

if __name__ == '__main__':
    backup_local_database()
