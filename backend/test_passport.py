
from tempfile import TemporaryDirectory
from pathlib import Path
from unittest.mock import patch

import passport_manager as pm

from database import (
    initialize_database,
    database_connection
)


# ==========================================
# ELECTROBRIDGE PASSPORT TEST V0.1
# ==========================================

def run_tests():

    with TemporaryDirectory() as directory:

        test_db = (
            Path(directory) / "test_passport.db"
        )

        initialize_database(test_db)

        # Redirect Passport Manager to a temporary
        # test database, not the real user database.

        with patch.object(
            pm,
            "database_connection",
            side_effect=lambda: database_connection(
                test_db
            )
        ):

            # TEST 01: CREATE

            passport = pm.create_passport(
                name="Test Rectifier Diode",
                part_number="1n4007",
                manufacturer="MCCSEMI",
                category="Diode",
                package="DO-41"
            )

            passport_id = passport["id"]

            assert passport["part_number"] == "1N4007"

            assert passport["source_count"] == 0

            assert (
                passport["verification_status"]
                == "unverified"
            )

            print("[PASS] Create passport")


            # TEST 02: READ

            result = pm.get_passport(passport_id)

            assert result is not None

            assert result["id"] == passport_id

            print("[PASS] Read passport")


            # TEST 03: SEARCH

            results = pm.list_passports(
                search="1N4007"
            )

            assert len(results) == 1

            print("[PASS] Search passport")


            # TEST 04: UPDATE

            result = pm.update_passport(
                passport_id,
                {
                    "name": "Test Silicon Rectifier Diode"
                }
            )

            assert (
                result["name"]
                == "Test Silicon Rectifier Diode"
            )

            print("[PASS] Update passport")


            # TEST 05: FINDER SOURCE
            # Synthetic data for testing only.

            finder_payload = {
                "identified": True,
                "name": "Test Rectifier Diode",
                "part_number": "1N4007",
                "identification_level": "exact",
                "verification_status": "unverified"
            }

            result = pm.add_source(
                passport_id,
                "component_finder",
                finder_payload
            )

            assert result["source_count"] == 1

            assert (
                result["verification_status"]
                == "unverified"
            )

            print("[PASS] Attach finder source")


            # TEST 06: DATASHEET SOURCE

            datasheet_payload = {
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

            result = pm.add_source(
                passport_id,
                "datasheet_decoder",
                datasheet_payload,
                "synthetic-test.pdf"
            )

            assert result["source_count"] == 2

            assert (
                result["verification_status"]
                == "review_required"
            )

            print("[PASS] Attach datasheet source")


            # TEST 07: IDENTITY CONFLICT

            wrong_payload = {
                **datasheet_payload,
                "part_number": "BM1P10CFJ"
            }

            try:

                pm.add_source(
                    passport_id,
                    "datasheet_decoder",
                    wrong_payload
                )

            except ValueError:

                print("[PASS] Reject identity conflict")

            else:

                raise AssertionError(
                    "Identity conflict was accepted."
                )


            # TEST 08: BLOCKED TECHNICAL DATA

            blocked_payload = {
                **datasheet_payload,
                "technical_data_blocked": True
            }

            try:

                pm.add_source(
                    passport_id,
                    "datasheet_decoder",
                    blocked_payload
                )

            except ValueError:

                print("[PASS] Reject blocked data")

            else:

                raise AssertionError(
                    "Blocked source was accepted."
                )


            # TEST 09: IDENTITY CHANGE PROTECTION

            try:

                pm.update_passport(
                    passport_id,
                    {
                        "part_number": "NE555"
                    }
                )

            except ValueError:

                print("[PASS] Protect passport identity")

            else:

                raise AssertionError(
                    "Passport identity was changed."
                )


            # TEST 10: DELETE SOURCE

            passport = pm.get_passport(
                passport_id
            )

            datasheet_source = next(
                source
                for source in passport["sources"]
                if source["source_type"]
                == "datasheet_decoder"
            )

            deleted = pm.delete_source(
                passport_id,
                datasheet_source["id"]
            )

            assert deleted is True

            passport = pm.get_passport(
                passport_id
            )

            assert passport["source_count"] == 1

            assert (
                passport["verification_status"]
                == "unverified"
            )

            print("[PASS] Delete source")


            # TEST 11: DELETE PASSPORT

            assert pm.delete_passport(
                passport_id
            ) is True

            assert pm.get_passport(
                passport_id
            ) is None

            print("[PASS] Delete passport")


            # TEST 12: CASCADE DELETE

            with database_connection(test_db) as conn:

                remaining = conn.execute(
                    """
                    SELECT COUNT(*)

                    FROM passport_sources

                    WHERE passport_id = ?
                    """,
                    (passport_id,)
                ).fetchone()[0]

            assert remaining == 0

            print("[PASS] Cascade delete")


    print()
    print("ALL 12 PASSPORT TESTS PASSED")


if __name__ == "__main__":

    run_tests()
