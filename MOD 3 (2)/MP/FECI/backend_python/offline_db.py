"""
offline_db.py
==============
Provides a fully operational offline fallback database layer for FECI.
When an active internet connection to MongoDB Atlas is unavailable:
  1. Reads from and writes to persistent local JSON snapshots in offline_cache/.
  2. Tracks all mutations (updates, inserts, deletions) in an offline sync journal.
  3. Seamlessly flushes offline changes to MongoDB Atlas as soon as internet connectivity is restored.
"""

import os
import time
import copy
import uuid
import threading
from datetime import datetime
from pathlib import Path
from bson import json_util, ObjectId
from pymongo import MongoClient, UpdateOne, ReplaceOne

CACHE_DIR = Path(__file__).resolve().parent / "offline_cache"
CACHE_DIR.mkdir(parents=True, exist_ok=True)
SYNC_LOG_FILE = CACHE_DIR / "offline_sync_log.json"

_db_lock = threading.RLock()


def _get_nested(doc: dict, path: str):
    """Retrieve value from a nested dict using dot notation."""
    parts = path.split(".")
    curr = doc
    for p in parts:
        if isinstance(curr, dict) and p in curr:
            curr = curr[p]
        else:
            return None
    return curr


def _set_nested(doc: dict, path: str, value):
    """Set value in a nested dict using dot notation."""
    parts = path.split(".")
    curr = doc
    for i, p in enumerate(parts[:-1]):
        if p not in curr or not isinstance(curr[p], dict):
            curr[p] = {}
        curr = curr[p]
    curr[parts[-1]] = value


def _unset_nested(doc: dict, path: str):
    """Unset value in a nested dict using dot notation."""
    parts = path.split(".")
    curr = doc
    for p in parts[:-1]:
        if isinstance(curr, dict) and p in curr:
            curr = curr[p]
        else:
            return
    if isinstance(curr, dict) and parts[-1] in curr:
        del curr[parts[-1]]


def _matches_filter(doc: dict, query: dict) -> bool:
    """Matches a MongoDB query dict against a document."""
    if not query:
        return True

    for key, expected in query.items():
        if key == "$or":
            if not isinstance(expected, list) or not any(_matches_filter(doc, sub) for sub in expected):
                return False
            continue

        if key == "$and":
            if not isinstance(expected, list) or not all(_matches_filter(doc, sub) for sub in expected):
                return False
            continue

        val = _get_nested(doc, key) if "." in key else doc.get(key)

        # Handle ObjectId vs string comparison for _id
        if key == "_id":
            doc_id = doc.get("_id")
            exp_id = expected
            doc_id_str = str(doc_id) if doc_id is not None else None
            exp_id_str = str(exp_id) if exp_id is not None else None
            if isinstance(expected, dict):
                # e.g. {"$ne": None}
                pass
            else:
                if doc_id_str != exp_id_str:
                    return False
                continue

        if isinstance(expected, dict):
            for op, op_val in expected.items():
                if op == "$ne":
                    if val == op_val or (op_val is None and (val is None or val == "")):
                        return False
                elif op == "$eq":
                    if val != op_val:
                        return False
                elif op == "$in":
                    if val not in op_val:
                        return False
                elif op == "$nin":
                    if val in op_val:
                        return False
                elif op == "$gt":
                    if val is None or val <= op_val:
                        return False
                elif op == "$gte":
                    if val is None or val < op_val:
                        return False
                elif op == "$lt":
                    if val is None or val >= op_val:
                        return False
                elif op == "$lte":
                    if val is None or val > op_val:
                        return False
                elif op == "$exists":
                    exists = val is not None
                    if exists != bool(op_val):
                        return False
        else:
            # Direct value match
            if val != expected:
                # Fallback: check string representation for IDs
                if str(val) != str(expected):
                    return False

    return True


class OfflineCursor:
    """Cursor wrapper mimicking PyMongo Cursor."""
    def __init__(self, docs: list):
        self._docs = docs
        self._pos = 0

    def __iter__(self):
        return iter(self._docs)

    def __len__(self):
        return len(self._docs)

    def __getitem__(self, index):
        return self._docs[index]

    def count(self):
        return len(self._docs)

    def sort(self, key_or_list, direction=None):
        if isinstance(key_or_list, str):
            key = key_or_list
            reverse = direction == -1 if direction is not None else False
            self._docs.sort(key=lambda d: _get_nested(d, key) or 0, reverse=reverse)
        return self


class OfflineCollection:
    """Emulates a PyMongo collection using local JSON files."""

    def __init__(self, db_name: str, coll_name: str):
        self.db_name = db_name
        self.name = coll_name
        self.file_path = CACHE_DIR / f"{coll_name}.json"
        self._docs = None
        self._load()

    def _load(self):
        with _db_lock:
            if self.file_path.exists():
                try:
                    with open(self.file_path, "r", encoding="utf-8") as f:
                        content = f.read().strip()
                        self._docs = json_util.loads(content) if content else []
                except Exception as e:
                    print(f"[OFFLINE DB WARN] Error reading {self.file_path}: {e}")
                    self._docs = []
            else:
                self._docs = []

    def _save(self):
        with _db_lock:
            try:
                temp_path = self.file_path.with_suffix(".tmp")
                with open(temp_path, "w", encoding="utf-8") as f:
                    f.write(json_util.dumps(self._docs, indent=2))
                os.replace(temp_path, self.file_path)
            except Exception as e:
                print(f"[OFFLINE DB ERROR] Error saving {self.file_path}: {e}")

    def _log_mutation(self, op: str, filter_dict: dict, update_dict: dict = None, doc: dict = None, upsert: bool = False):
        """Append a write operation to offline_sync_log.json for later cloud sync."""
        with _db_lock:
            log_entries = []
            if SYNC_LOG_FILE.exists():
                try:
                    with open(SYNC_LOG_FILE, "r", encoding="utf-8") as f:
                        content = f.read().strip()
                        log_entries = json_util.loads(content) if content else []
                except Exception:
                    log_entries = []

            entry = {
                "id": str(uuid.uuid4()),
                "timestamp": datetime.now().isoformat(),
                "db": self.db_name,
                "collection": self.name,
                "op": op,
                "filter": filter_dict,
                "update": update_dict,
                "doc": doc,
                "upsert": upsert,
            }
            log_entries.append(entry)
            try:
                with open(SYNC_LOG_FILE, "w", encoding="utf-8") as f:
                    f.write(json_util.dumps(log_entries, indent=2))
            except Exception as e:
                print(f"[OFFLINE DB] Failed to write mutation log: {e}")

    def find(self, filter: dict = None, sort=None) -> OfflineCursor:
        self._load()
        q = filter or {}
        matches = [copy.deepcopy(d) for d in self._docs if _matches_filter(d, q)]
        cursor = OfflineCursor(matches)
        if sort:
            if isinstance(sort, list) and len(sort) > 0:
                k, d = sort[0]
                cursor.sort(k, d)
            elif isinstance(sort, tuple):
                cursor.sort(sort[0], sort[1] if len(sort) > 1 else 1)
        return cursor

    def find_one(self, filter: dict = None) -> dict:
        self._load()
        q = filter or {}
        for d in self._docs:
            if _matches_filter(d, q):
                return copy.deepcopy(d)
        return None

    def count_documents(self, filter: dict = None) -> int:
        self._load()
        q = filter or {}
        return sum(1 for d in self._docs if _matches_filter(d, q))

    def update_one(self, filter: dict, update: dict, upsert: bool = False):
        self._load()
        matched = False
        with _db_lock:
            for d in self._docs:
                if _matches_filter(d, filter):
                    matched = True
                    self._apply_update(d, update)
                    break

            if not matched and upsert:
                new_doc = copy.deepcopy(filter)
                if "_id" not in new_doc:
                    new_doc["_id"] = ObjectId()
                self._apply_update(new_doc, update)
                self._docs.append(new_doc)
                matched = True

            if matched:
                self._save()
                self._log_mutation("update_one", filter, update, upsert=upsert)

        class Result:
            matched_count = 1 if matched else 0
            modified_count = 1 if matched else 0
            upserted_id = None
        return Result()

    def update_many(self, filter: dict, update: dict):
        self._load()
        mod_count = 0
        with _db_lock:
            for d in self._docs:
                if _matches_filter(d, filter):
                    self._apply_update(d, update)
                    mod_count += 1
            if mod_count > 0:
                self._save()
                self._log_mutation("update_many", filter, update)

        class Result:
            matched_count = mod_count
            modified_count = mod_count
        return Result()

    def _apply_update(self, doc: dict, update: dict):
        if not isinstance(update, dict):
            return

        if "$set" in update:
            for k, v in update["$set"].items():
                if k == "_id":
                    continue  # In MongoDB, _id is immutable and cannot be updated via $set
                _set_nested(doc, k, copy.deepcopy(v))

        if "$unset" in update:
            for k in update["$unset"].keys():
                _unset_nested(doc, k)

        # Direct set without operators
        for k, v in update.items():
            if not k.startswith("$"):
                _set_nested(doc, k, copy.deepcopy(v))

    def insert_one(self, doc: dict):
        with _db_lock:
            self._load()
            new_doc = copy.deepcopy(doc)
            if "_id" not in new_doc:
                new_doc["_id"] = ObjectId()
            self._docs.append(new_doc)
            self._save()
            self._log_mutation("insert_one", {"_id": new_doc["_id"]}, doc=new_doc)

            class InsertResult:
                inserted_id = new_doc["_id"]
            return InsertResult()

    def insert_many(self, docs: list):
        with _db_lock:
            self._load()
            inserted_ids = []
            for d in docs:
                new_doc = copy.deepcopy(d)
                if "_id" not in new_doc:
                    new_doc["_id"] = ObjectId()
                self._docs.append(new_doc)
                inserted_ids.append(new_doc["_id"])
                self._log_mutation("insert_one", {"_id": new_doc["_id"]}, doc=new_doc)
            self._save()

            class InsertManyResult:
                inserted_ids = inserted_ids
            return InsertManyResult()

    def delete_one(self, filter: dict):
        with _db_lock:
            self._load()
            for idx, d in enumerate(self._docs):
                if _matches_filter(d, filter):
                    del self._docs[idx]
                    self._save()
                    self._log_mutation("delete_one", filter)
                    break

    def delete_many(self, filter: dict):
        with _db_lock:
            self._load()
            orig_len = len(self._docs)
            self._docs = [d for d in self._docs if not _matches_filter(d, filter)]
            del_count = orig_len - len(self._docs)
            if del_count > 0:
                self._save()
                self._log_mutation("delete_many", filter)

    def bulk_write(self, requests: list):
        """Processes a list of PyMongo UpdateOne / ReplaceOne operations."""
        with _db_lock:
            self._load()
            modified = 0
            for req in requests:
                if isinstance(req, UpdateOne):
                    f = getattr(req, "_filter", None) or getattr(req, "filter", {})
                    u = getattr(req, "_doc", None) or getattr(req, "doc", {})
                    upsert = getattr(req, "_upsert", False)
                    res = self.update_one(f, u, upsert=upsert)
                    modified += res.modified_count
                elif isinstance(req, ReplaceOne):
                    f = getattr(req, "_filter", None)
                    r = getattr(req, "_doc", None)
                    self.delete_one(f)
                    self.insert_one(r)
                    modified += 1

            class BulkResult:
                modified_count = modified
                matched_count = modified
                upserted_count = 0
                inserted_count = 0
                deleted_count = 0
            return BulkResult()

    def watch(self, pipeline=None, **kwargs):
        class OfflineChangeStream:
            def __enter__(self):
                return self
            def __exit__(self, exc_type, exc_val, exc_tb):
                pass
            def __iter__(self):
                return self
            def __next__(self):
                time.sleep(30)
                raise StopIteration
        return OfflineChangeStream()


class OfflineLocalDB:
    """Emulates a MongoDB database containing offline collections."""

    def __init__(self, db_name: str):
        self.name = db_name
        self._collections = {}

    def __getitem__(self, coll_name: str) -> OfflineCollection:
        if coll_name not in self._collections:
            self._collections[coll_name] = OfflineCollection(self.name, coll_name)
        return self._collections[coll_name]

    def list_collection_names(self) -> list:
        found = []
        for p in CACHE_DIR.glob("*.json"):
            stem = p.stem
            if stem != "offline_sync_log":
                found.append(stem)
        return found


# Singleton cache instances
_offline_feci_db = OfflineLocalDB("feci")
_offline_phd_db = OfflineLocalDB("phd_admission_system")


def get_offline_db(db_name: str) -> OfflineLocalDB:
    if db_name == "feci":
        return _offline_feci_db
    return _offline_phd_db


def get_pending_sync_count() -> int:
    """Returns number of uncommitted offline mutations waiting to be synced to cloud."""
    if not SYNC_LOG_FILE.exists():
        return 0
    try:
        with open(SYNC_LOG_FILE, "r", encoding="utf-8") as f:
            content = f.read().strip()
            entries = json_util.loads(content) if content else []
            return len(entries)
    except Exception:
        return 0


def sync_offline_mutations_to_cloud(mongo_uri: str) -> dict:
    """
    Connects to cloud MongoDB Atlas and replays any mutations recorded in offline_sync_log.json.
    Clears the journal upon successful synchronization.
    """
    if not SYNC_LOG_FILE.exists():
        return {"success": True, "synced_count": 0, "message": "No pending offline mutations."}

    with _db_lock:
        try:
            with open(SYNC_LOG_FILE, "r", encoding="utf-8") as f:
                content = f.read().strip()
                entries = json_util.loads(content) if content else []
        except Exception as e:
            return {"success": False, "error": f"Failed to read sync log: {e}"}

        if not entries:
            return {"success": True, "synced_count": 0, "message": "No mutations to sync."}

        try:
            client = MongoClient(mongo_uri, serverSelectionTimeoutMS=4000, connectTimeoutMS=4000)
            client.admin.command("ping")
        except Exception as e:
            return {"success": False, "error": f"Cannot reach MongoDB Atlas cluster: {e}"}

        synced_count = 0
        failed_entries = []

        for entry in entries:
            db_name = entry.get("db", "feci")
            coll_name = entry.get("collection", "candidate")
            op = entry.get("op")
            filter_dict = entry.get("filter", {})
            update_dict = entry.get("update", {})
            doc = entry.get("doc")

            coll = client[db_name][coll_name]
            try:
                if op == "update_one":
                    if "$set" in update_dict and isinstance(update_dict["$set"], dict):
                        update_dict = copy.deepcopy(update_dict)
                        update_dict["$set"].pop("_id", None)
                    is_upsert = bool(entry.get("upsert", False))
                    coll.update_one(filter_dict, update_dict, upsert=is_upsert)
                elif op == "update_many":
                    if "$set" in update_dict and isinstance(update_dict["$set"], dict):
                        update_dict = copy.deepcopy(update_dict)
                        update_dict["$set"].pop("_id", None)
                    coll.update_many(filter_dict, update_dict)
                elif op == "insert_one":
                    if doc:
                        doc_clean = copy.deepcopy(doc)
                        if "_id" in doc_clean:
                            coll.replace_one({"_id": doc_clean["_id"]}, doc_clean, upsert=True)
                        else:
                            coll.insert_one(doc_clean)
                elif op == "delete_one":
                    coll.delete_one(filter_dict)
                elif op == "delete_many":
                    coll.delete_many(filter_dict)
                synced_count += 1
            except Exception as ex:
                print(f"[SYNC ERR] Failed to replay mutation {entry.get('id')}: {ex}")
                failed_entries.append(entry)

        # Save remaining failed entries or clear log
        try:
            with open(SYNC_LOG_FILE, "w", encoding="utf-8") as f:
                f.write(json_util.dumps(failed_entries, indent=2))
        except Exception:
            pass

        # Update local snapshots with fresh cloud data
        for coll_name in ["candidate", "candidates", "applications", "certificate_verifications", "interview_evaluations", "merit_rankings", "process_status", "shortlisted_candidates", "consolidated_collection"]:
            try:
                fresh_docs = list(client["feci"][coll_name].find({}))
                file_path = CACHE_DIR / f"{coll_name}.json"
                with open(file_path, "w", encoding="utf-8") as f:
                    f.write(json_util.dumps(fresh_docs, indent=2))
            except Exception:
                pass

        client.close()
        print(f"[OFFLINE SYNC] Replayed {synced_count} offline mutations to MongoDB Atlas cluster.")
        return {
            "success": True,
            "synced_count": synced_count,
            "remaining_unmerged": len(failed_entries),
            "message": f"Successfully synchronized {synced_count} changes with MongoDB Atlas.",
        }
