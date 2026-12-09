import logging
import certifi
from pymongo import MongoClient
from pymongo.errors import ConnectionFailure, ServerSelectionTimeoutError
from app.config import settings

logger = logging.getLogger("phd_admission")

_client = None

def get_mongo_client():
    global _client
    if _client is None:
        try:
            _client = MongoClient(
                settings.MONGODB_URI,
                serverSelectionTimeoutMS=25000,
                connectTimeoutMS=25000,
                tlsCAFile=certifi.where()
            )
            _client.admin.command('ping')
            logger.info("Connected to MongoDB Atlas successfully.")
        except Exception as e:
            logger.error(f"MongoDB Atlas connection failed: {e}")
            raise RuntimeError(
                f"Failed to connect to MongoDB Atlas database. Error: {e}. "
                "Please verify MONGODB_URI in backend/.env and ensure network access is allowed in your MongoDB Atlas cluster settings."
            )
    return _client

def get_database(db_name: str = None):
    client = get_mongo_client()
    target_db_name = db_name if db_name else settings.DATABASE_NAME
    if client:
        return client[target_db_name]
    raise RuntimeError("MongoDB client is unavailable. Please verify MONGODB_URI in .env.")
