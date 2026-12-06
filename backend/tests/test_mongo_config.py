import os
import unittest
from unittest.mock import patch

from fastapi import HTTPException

from backend.services import mongo


class MongoConfigurationTests(unittest.TestCase):
    def test_investigation_client_uses_mongo_uri(self) -> None:
        expected_client = object()
        with patch.dict(
            os.environ,
            {
                "MONGO_URI": "mongodb://investigations",
                "MONGO_URI_AUTH": "mongodb://metadata",
            },
            clear=False,
        ):
            with patch.object(mongo, "_client", return_value=expected_client) as client_factory:
                self.assertIs(mongo.get_mongo_client(), expected_client)

        client_factory.assert_called_once_with("mongodb://investigations")

    def test_metadata_collection_uses_auth_uri_and_database(self) -> None:
        expected_collection = object()
        with patch.dict(
            os.environ,
            {
                "MONGO_URI": "mongodb://investigations",
                "MONGO_URI_AUTH": "mongodb://metadata",
                "APP_METADATA_DATABASE": "authdb",
            },
            clear=False,
        ):
            with patch.object(
                mongo, "_metadata_collection", return_value=expected_collection
            ) as collection_factory:
                self.assertIs(mongo.get_case_metadata_collection(), expected_collection)

        collection_factory.assert_called_once_with("mongodb://metadata", "authdb")

    def test_metadata_requires_its_own_uri(self) -> None:
        with patch.dict(
            os.environ,
            {"MONGO_URI": "mongodb://investigations", "MONGO_URI_AUTH": ""},
            clear=False,
        ):
            with self.assertRaises(HTTPException) as raised:
                mongo.get_case_metadata_collection()

        self.assertEqual(raised.exception.status_code, 503)


if __name__ == "__main__":
    unittest.main()
