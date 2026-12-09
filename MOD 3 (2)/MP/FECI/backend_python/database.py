"""
database.py
===========
Manages database connections for FECI.
Supports both Cloud Online Mode (MongoDB Atlas) and Seamless Offline Mode (Local Storage):
  - When internet/Atlas is available: Connects to MongoDB Atlas and keeps local offline cache updated.
  - When internet/Atlas is unavailable: Automatically falls back to OfflineLocalDB with zero downtime.
  - Background Synchronizer: Periodically detects when connectivity returns and syncs offline changes.
"""

import os
import sys
import time
import socket
import threading
from pathlib import Path
from dotenv import load_dotenv
from pymongo import MongoClient
import pymongo.errors

from offline_db import (
    get_offline_db,
    get_pending_sync_count,
    sync_offline_mutations_to_cloud,
)

# Load .env from project root or local folder
root_env = Path(__file__).resolve().parent.parent / '.env'
if root_env.exists():
    load_dotenv(dotenv_path=root_env)
else:
    load_dotenv()

MONGODB_URI = os.getenv("MONGODB_URI")
if not MONGODB_URI:
    MONGODB_URI = "mongodb+srv://placeholder"

_client = None
_is_cloud_active = False
_last_check_time = 0
_CHECK_INTERVAL_SECONDS = 20
_sync_lock = threading.Lock()


def is_internet_available(host="8.8.8.8", port=53, timeout=0.8) -> bool:
    """Quick check if internet is reachable before trying slow DNS/Atlas."""
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        s.settimeout(timeout)
        s.connect((host, port))
        s.close()
        return True
    except Exception:
        return False


def _try_connect_cloud() -> bool:
    """Attempts to establish and verify connection to MongoDB Atlas."""
    global _client, _is_cloud_active
    if not MONGODB_URI or "placeholder" in MONGODB_URI:
        _is_cloud_active = False
        return False

    if not is_internet_available():
        _is_cloud_active = False
        return False

    try:
        if _client is None:
            _client = MongoClient(
                MONGODB_URI,
                serverSelectionTimeoutMS=2500,
                connectTimeoutMS=2500,
            )
        _client.admin.command("ping")
        _is_cloud_active = True
        return True
    except (
        pymongo.errors.PyMongoError,
        pymongo.errors.ConfigurationError,
        pymongo.errors.ServerSelectionTimeoutError,
        pymongo.errors.AutoReconnect,
        Exception,
    ) as e:
        _is_cloud_active = False
        if _client is not None:
            try:
                _client.close()
            except Exception:
                pass
            _client = None
        return False


def get_client() -> MongoClient:
    """Returns the MongoClient if online and connected, or None if in offline mode."""
    global _client, _is_cloud_active, _last_check_time
    now = time.time()

    # Re-verify or attempt reconnect if interval passed
    if _client is None or (now - _last_check_time > _CHECK_INTERVAL_SECONDS):
        _last_check_time = now
        success = _try_connect_cloud()
        if success:
            print("[DB] Connected to MongoDB Atlas cluster (Online Mode).")
        else:
            print("[DB] Operating in Offline Mode (Local Storage Active).")

    return _client if _is_cloud_active else None


def get_feci_db():
    """Returns cloud feci DB if online, else returns OfflineLocalDB('feci')."""
    client = get_client()
    if client is not None:
        try:
            return client["feci"]
        except Exception:
            pass
    return get_offline_db("feci")


def get_phd_db():
    """Returns cloud phd_admission_system DB if online, else returns OfflineLocalDB('phd_admission_system')."""
    client = get_client()
    if client is not None:
        try:
            return client["phd_admission_system"]
        except Exception:
            pass
    return get_offline_db("phd_admission_system")


def get_poe_db():
    """Returns cloud poe_rp_db DB if online, else returns OfflineLocalDB('poe_rp_db')."""
    client = get_client()
    if client is not None:
        try:
            return client["poe_rp_db"]
        except Exception:
            pass
    return get_offline_db("poe_rp_db")


def get_connection_status() -> dict:
    """Exposes current connectivity and offline pending count."""
    is_online = _is_cloud_active
    pending = get_pending_sync_count()
    return {
        "online": is_online,
        "mode": "cloud" if is_online else "offline",
        "pendingSyncCount": pending,
        "database": "MongoDB Atlas" if is_online else "Local Offline Cache",
    }


def trigger_sync() -> dict:
    """Manually or automatically triggers synchronization with MongoDB Atlas."""
    if not MONGODB_URI or "placeholder" in MONGODB_URI:
        return {"success": False, "error": "MONGODB_URI not configured."}
    return sync_offline_mutations_to_cloud(MONGODB_URI)


def close_connections():
    global _client, _is_cloud_active
    if _client is not None:
        try:
            _client.close()
        except Exception:
            pass
        _client = None
        _is_cloud_active = False
        print("[DB] Database connections closed.")


# ── Background Sync Worker ──────────────────────────────────────────────────
def _auto_sync_loop():
    """Background daemon thread to auto-sync offline data when internet is restored."""
    while True:
        try:
            time.sleep(20)
            pending = get_pending_sync_count()
            if pending > 0:
                # Try to connect and sync
                if _try_connect_cloud():
                    res = trigger_sync()
                    if res.get("success") and res.get("synced_count", 0) > 0:
                        print(f"[AUTO-SYNC] Connected to cloud. Synchronized {res.get('synced_count')} changes with MongoDB Atlas.")
        except Exception as e:
            # Continue running quietly
            pass


_sync_thread = threading.Thread(target=_auto_sync_loop, daemon=True)
_sync_thread.start()
