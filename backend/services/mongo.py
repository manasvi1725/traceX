import os
from functools import lru_cache

from fastapi import HTTPException, status
from pymongo import ASCENDING, MongoClient
from pymongo.collection import Collection
from pymongo.database import Database
from pymongo.errors import PyMongoError


@lru_cache(maxsize=4)
def _client(uri: str) -> MongoClient:
    return MongoClient(uri, serverSelectionTimeoutMS=5000)


def get_mongo_client() -> MongoClient:
    uri = os.getenv("MONGO_URI", "").strip()
    if not uri:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Investigation MongoDB is not configured",
        )
    return _client(uri)


@lru_cache(maxsize=4)
def _metadata_collection(uri: str, database_name: str) -> Collection:
    collection = _client(uri)[database_name]["case_metadata"]
    collection.create_index(
        [("investigator_id", ASCENDING), ("case_id", ASCENDING)],
        unique=True,
        name="investigator_case_unique",
    )
    return collection


def get_case_metadata_collection() -> Collection:
    uri = os.getenv("MONGO_URI_AUTH", "").strip()
    if not uri:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Metadata MongoDB is not configured",
        )

    database_name = os.getenv("APP_METADATA_DATABASE", "tracex_app").strip()
    if not database_name:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Application metadata database is not configured",
        )

    try:
        return _metadata_collection(uri, database_name)
    except PyMongoError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Application metadata storage is unavailable",
        )


def get_registry_collection() -> Collection:
    try:
        return get_mongo_client()["evidence_registry"]["investigations"]
    except PyMongoError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Investigation registry is unavailable",
        )


def get_case_database(database_name: str) -> Database:
    try:
        return get_mongo_client()[database_name]
    except PyMongoError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Investigation database is unavailable",
        )
