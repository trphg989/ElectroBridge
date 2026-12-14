
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from fastapi.testclient import TestClient

import passport_manager as pm

from database import (
    initialize_database,
    database_connection
)

from main import app


# ==========================================
# ELECTROBRIDGE
# PASSPORT API TEST SUITE V0.1
# ==========================================

API = "/api/passports"

passed_tests = 0


# ==========================================
# TEST HELPER
# ==========================================

def check(condition, message):

    global passed_tests

    if not condition:
        raise AssertionError(message)

    passed_tests += 1

    print(f"[PASS] {message}")


# ==========================================
# MAIN TEST SUITE
# ==========================================

def run_tests():

    global passed_tests

    passed_tests = 0

    print()
    print("=" * 50)
    print("ELECTROBRIDGE PASSPORT API TEST SUITE")
    print("=" * 50)
    print()

    with TemporaryDirectory() as directory:

        test_db = (
            Path(directory) / "test_api.db"
        )

        initialize_database(test_db)

        with patch.object(
            pm,
            "database_connection",
            side_effect=lambda: database_connection(
                test_db
            )
        ):

            with TestClient(app) as client:

                # ==================================
                # TEST 01: HEALTH CHECK
                # ==================================

                response = client.get(
                    "/api/health"
                )

                check(
                    response.status_code == 200
                    and response.json()["status"] == "ok",
                    "Backend health check"
                )


                # ==================================
                # TEST 02: OPENAPI REGISTRATION
                # ==================================

                response = client.get(
                    "/openapi.json"
                )

                paths = response.json()["paths"]

                expected_routes = [
                    (API, "post"),
                    (API, "get"),
                    (API + "/{passport_id}", "get"),
                    (API + "/{passport_id}", "patch"),
                    (API + "/{passport_id}", "delete"),
                    (
                        API + "/{passport_id}/sources",
                        "post"
                    ),
                    (
                        API + "/{passport_id}/sources",
                        "get"
                    ),
                    (
                        API + "/{passport_id}/sources/{source_id}",
                        "delete"
                    )
                ]

                check(
                    all(
                        method in paths.get(path, {})
                        for path, method in expected_routes
                    ),
                    "All 8 Passport endpoints registered"
                )


                # ==================================
                # TEST 03: EMPTY DATABASE
                # ==================================

                response = client.get(API)

                check(
                    response.status_code == 200
                    and response.json()["count"] == 0,
                    "Empty passport library"
                )


                # ==================================
                # TEST 04: CREATE PASSPORT
                # ==================================

                response = client.post(
                    API,
                    json={
                        "name": "Test Rectifier Diode",
                        "part_number": "1n4007",
                        "manufacturer": "MCCSEMI",
                        "category": "Diode",
                        "package": "DO-41"
                    }
                )

                check(
                    response.status_code == 201,
                    "Create passport"
                )

                passport = response.json()

                passport_id = passport["id"]

                passport_url = (
                    f"{API}/{passport_id}"
                )

                source_url = (
                    f"{passport_url}/sources"
                )


                # ==================================
                # TEST 05: NORMALIZATION
                # ==================================

                check(
                    passport["part_number"] == "1N4007",
                    "Part number normalization"
                )


                # ==================================
                # TEST 06: INITIAL STATUS
                # ==================================

                check(
                    passport["verification_status"]
                    == "unverified"
                    and passport["source_count"] == 0,
                    "Initial verification status"
                )


                # ==================================
                # TEST 07: GET PASSPORT
                # ==================================

                response = client.get(
                    passport_url
                )

                check(
                    response.status_code == 200
                    and response.json()["id"]
                    == passport_id,
                    "Get passport details"
                )


                # ==================================
                # TEST 08: SEARCH
                # ==================================

                response = client.get(
                    API,
                    params={
                        "search": "1N4007"
                    }
                )

                check(
                    response.status_code == 200
                    and response.json()["count"] == 1,
                    "Search passport"
                )


                # ==================================
                # TEST 09: UPDATE
                # ==================================

                response = client.patch(
                    passport_url,
                    json={
                        "name": "Updated Test Diode"
                    }
                )

                check(
                    response.status_code == 200
                    and response.json()["name"]
                    == "Updated Test Diode",
                    "Update passport"
                )


                # ==================================
                # TEST 10: INVALID PASSPORT
                # ==================================

                response = client.post(
                    API,
                    json={
                        "name": ""
                    }
                )

                check(
                    response.status_code == 422,
                    "Reject invalid passport"
                )


                # ==================================
                # TEST 11: UNKNOWN PASSPORT
                # ==================================

                response = client.get(
                    f"{API}/nonexistent-id"
                )

                check(
                    response.status_code == 404,
                    "Return 404 for unknown passport"
                )


                # ==================================
                # TEST 12: ATTACH FINDER SOURCE
                # ==================================

                finder_source = {
                    "source_type": "component_finder",
                    "payload": {
                        "identified": True,
                        "name": "Test Diode",
                        "part_number": "1N4007",
                        "identification_level": "exact",
                        "verification_status": "unverified"
                    }
                }

                response = client.post(
                    source_url,
                    json=finder_source
                )

                check(
                    response.status_code == 201
                    and response.json()["source_count"] == 1
                    and response.json()["verification_status"]
                    == "unverified",
                    "Attach Component Finder source"
                )


                # ==================================
                # TEST 13: ATTACH DATASHEET SOURCE
                # ==================================

                datasheet_source = {
                    "source_type": "datasheet_decoder",
                    "source_filename": "synthetic-test.pdf",
                    "payload": {
                        "part_number": "1N4007",
                        "manufacturer": "MCCSEMI",
                        "document_type": "evaluation_board_guide",
                        "technical_data_blocked": False,
                        "target_status": "secondary",
                        "specifications": [
                            {
                                "parameter": "BOM-listed current",
                                "value": "1",
                                "unit": "A",
                                "source_page": 7
                            }
                        ],
                        "verification_status": "review_required"
                    }
                }

                response = client.post(
                    source_url,
                    json=datasheet_source
                )

                check(
                    response.status_code == 201
                    and response.json()["source_count"] == 2,
                    "Attach Datasheet Decoder source"
                )


                # ==================================
                # TEST 14: VERIFICATION STATUS
                # ==================================

                check(
                    response.json()["verification_status"]
                    == "review_required",
                    "Update verification status"
                )


                # ==================================
                # TEST 15: GET DATA SOURCES
                # ==================================

                response = client.get(
                    source_url
                )

                sources = response.json()["sources"]

                check(
                    response.status_code == 200
                    and len(sources) == 2,
                    "Retrieve source history"
                )


                # ==================================
                # TEST 16: REJECT WRONG COMPONENT
                # ==================================

                wrong_source = {
                    **datasheet_source,
                    "payload": {
                        **datasheet_source["payload"],
                        "part_number": "BM1P10CFJ"
                    }
                }

                response = client.post(
                    source_url,
                    json=wrong_source
                )

                check(
                    response.status_code == 400,
                    "Reject component identity conflict"
                )


                # ==================================
                # TEST 17: REJECT WRONG MANUFACTURER
                # ==================================

                wrong_manufacturer = {
                    **datasheet_source,
                    "payload": {
                        **datasheet_source["payload"],
                        "manufacturer": "Different Manufacturer"
                    }
                }

                response = client.post(
                    source_url,
                    json=wrong_manufacturer
                )

                check(
                    response.status_code == 400,
                    "Reject manufacturer conflict"
                )


                # ==================================
                # TEST 18: REJECT BLOCKED DATA
                # ==================================

                blocked_source = {
                    **datasheet_source,
                    "payload": {
                        **datasheet_source["payload"],
                        "technical_data_blocked": True
                    }
                }

                response = client.post(
                    source_url,
                    json=blocked_source
                )

                check(
                    response.status_code == 400,
                    "Reject blocked technical data"
                )


                # ==================================
                # TEST 19: PROTECT COMPONENT IDENTITY
                # ==================================

                response = client.patch(
                    passport_url,
                    json={
                        "part_number": "NE555"
                    }
                )

                check(
                    response.status_code == 400,
                    "Protect component identity"
                )


                # ==================================
                # TEST 20: REJECT UNKNOWN SOURCE TYPE
                # ==================================

                response = client.post(
                    source_url,
                    json={
                        "source_type": "unknown_source",
                        "payload": {
                            "part_number": "1N4007"
                        }
                    }
                )

                check(
                    response.status_code == 422,
                    "Reject unsupported source type"
                )


                # ==================================
                # TEST 21: REJECT UNIDENTIFIED COMPONENT
                # ==================================

                response = client.post(
                    source_url,
                    json={
                        "source_type": "component_finder",
                        "payload": {
                            "identified": False,
                            "part_number": "1N4007"
                        }
                    }
                )

                check(
                    response.status_code == 400,
                    "Reject unidentified component"
                )


                # ==================================
                # TEST 22: DELETE DATASHEET SOURCE
                # ==================================

                response = client.get(
                    source_url
                )

                sources = response.json()["sources"]

                datasheet_id = next(
                    source["id"]
                    for source in sources
                    if source["source_type"]
                    == "datasheet_decoder"
                )

                response = client.delete(
                    f"{source_url}/{datasheet_id}"
                )

                check(
                    response.status_code == 204,
                    "Delete data source"
                )


                # ==================================
                # TEST 23: RECOMPUTE STATUS
                # ==================================

                response = client.get(
                    passport_url
                )

                check(
                    response.status_code == 200
                    and response.json()["source_count"] == 1
                    and response.json()["verification_status"]
                    == "unverified",
                    "Recompute verification status"
                )


                # ==================================
                # TEST 24: DELETE PASSPORT
                # ==================================

                response = client.delete(
                    passport_url
                )

                check(
                    response.status_code == 204,
                    "Delete passport"
                )


                # ==================================
                # TEST 25: CASCADE DELETE
                # ==================================

                with database_connection(test_db) as conn:

                    remaining = conn.execute(
                        """
                        SELECT COUNT(*)

                        FROM passport_sources

                        WHERE passport_id = ?
                        """,
                        (passport_id,)
                    ).fetchone()[0]

                check(
                    remaining == 0,
                    "Cascade delete source records"
                )


                # ==================================
                # TEST 26: CONFIRM DELETION
                # ==================================

                response = client.get(
                    passport_url
                )

                check(
                    response.status_code == 404,
                    "Confirm passport deletion"
                )


                # ==================================
                # TEST 27: CLEAN DATABASE
                # ==================================

                response = client.get(API)

                check(
                    response.status_code == 200
                    and response.json()["count"] == 0,
                    "Test database clean"
                )


                # ==================================
                # TEST 28: EXISTING AI MODULES
                # ==================================

                check(
                    "/api/identify" in paths
                    and "post" in paths["/api/identify"]
                    and "/api/datasheet/analyze" in paths
                    and "post" in paths["/api/datasheet/analyze"],
                    "Existing AI endpoints preserved"
                )


    print()
    print("=" * 50)
    print(f"ALL {passed_tests} API TESTS PASSED")
    print("=" * 50)


if __name__ == "__main__":

    run_tests()
