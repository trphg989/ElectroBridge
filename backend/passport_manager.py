
import json

from uuid import uuid4
from datetime import datetime, timezone

from database import (
    database_connection,
    initialize_database
)


# ==========================================
# ELECTROBRIDGE
# DIGITAL COMPONENT PASSPORT MANAGER V0.1
# ==========================================

VERSION = "0.1.0"

ALLOWED_SOURCE_TYPES = {
    "component_finder",
    "datasheet_decoder"
}


# ==========================================
# HELPER FUNCTIONS
# ==========================================

def current_timestamp():

    return datetime.now(
        timezone.utc
    ).isoformat()


def clean_text(value):

    if value is None:
        return None

    if not isinstance(value, str):
        raise ValueError(
            "Text fields must be strings."
        )

    value = value.strip()

    return value or None


def normalize_part_number(value):

    value = clean_text(value)

    if value is None:
        return None

    return value.upper()


# ==========================================
# CREATE PASSPORT
# ==========================================

def create_passport(
    name,
    part_number=None,
    manufacturer=None,
    category=None,
    package=None
):

    name = clean_text(name)

    if not name:
        raise ValueError(
            "Component name is required."
        )

    passport_id = str(uuid4())

    timestamp = current_timestamp()

    with database_connection() as conn:

        conn.execute(
            """
            INSERT INTO component_passports (
                id,
                name,
                part_number,
                manufacturer,
                category,
                package,
                verification_status,
                created_at,
                updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                passport_id,
                name,
                normalize_part_number(part_number),
                clean_text(manufacturer),
                clean_text(category),
                clean_text(package),
                "unverified",
                timestamp,
                timestamp
            )
        )

    return get_passport(passport_id)


# ==========================================
# GET SINGLE PASSPORT
# ==========================================

def get_passport(passport_id):

    with database_connection() as conn:

        row = conn.execute(
            """
            SELECT *
            FROM component_passports
            WHERE id = ?
            """,
            (passport_id,)
        ).fetchone()

        if row is None:
            return None

        passport = dict(row)

        source_rows = conn.execute(
            """
            SELECT *
            FROM passport_sources
            WHERE passport_id = ?
            ORDER BY created_at DESC
            """,
            (passport_id,)
        ).fetchall()

        sources = []

        for source_row in source_rows:

            source = dict(source_row)

            source["payload"] = json.loads(
                source.pop("payload_json")
            )

            sources.append(source)

        passport["sources"] = sources

        passport["source_count"] = len(sources)

        return passport


# ==========================================
# LIST AND SEARCH PASSPORTS
# ==========================================

def list_passports(
    search="",
    limit=50,
    offset=0
):

    search = search.strip()

    limit = max(1, min(int(limit), 100))

    offset = max(0, int(offset))

    pattern = f"%{search}%"

    with database_connection() as conn:

        rows = conn.execute(
            """
            SELECT
                p.*,
                (
                    SELECT COUNT(*)
                    FROM passport_sources s
                    WHERE s.passport_id = p.id
                ) AS source_count

            FROM component_passports p

            WHERE
                p.name LIKE ?
                OR COALESCE(p.part_number, '') LIKE ?
                OR COALESCE(p.manufacturer, '') LIKE ?
                OR COALESCE(p.category, '') LIKE ?

            ORDER BY p.updated_at DESC

            LIMIT ? OFFSET ?
            """,
            (
                pattern,
                pattern,
                pattern,
                pattern,
                limit,
                offset
            )
        ).fetchall()

        return [
            dict(row)
            for row in rows
        ]


# ==========================================
# UPDATE PASSPORT
# ==========================================

def update_passport(
    passport_id,
    updates
):

    if not isinstance(updates, dict):
        raise ValueError(
            "Updates must be an object."
        )

    allowed_fields = {
        "name",
        "part_number",
        "manufacturer",
        "category",
        "package"
    }

    invalid_fields = (
        set(updates) - allowed_fields
    )

    if invalid_fields:
        raise ValueError(
            "Unsupported update fields."
        )

    with database_connection() as conn:

        existing = conn.execute(
            """
            SELECT *
            FROM component_passports
            WHERE id = ?
            """,
            (passport_id,)
        ).fetchone()

        if existing is None:
            return None

        source_count = conn.execute(
            """
            SELECT COUNT(*)
            FROM passport_sources
            WHERE passport_id = ?
            """,
            (passport_id,)
        ).fetchone()[0]

        values = dict(existing)

        for field, value in updates.items():

            if field == "part_number":

                value = normalize_part_number(value)

            else:

                value = clean_text(value)

            if (
                source_count > 0
                and field in {
                    "part_number",
                    "manufacturer"
                }
                and value != existing[field]
            ):

                raise ValueError(
                    "Cannot change component identity "
                    "after evidence has been attached. "
                    "Create a separate passport instead."
                )

            values[field] = value

        if not values["name"]:

            raise ValueError(
                "Component name cannot be empty."
            )

        conn.execute(
            """
            UPDATE component_passports

            SET
                name = ?,
                part_number = ?,
                manufacturer = ?,
                category = ?,
                package = ?,
                updated_at = ?

            WHERE id = ?
            """,
            (
                values["name"],
                values["part_number"],
                values["manufacturer"],
                values["category"],
                values["package"],
                current_timestamp(),
                passport_id
            )
        )

    return get_passport(passport_id)


# ==========================================
# ATTACH DATA SOURCE
# ==========================================

def add_source(
    passport_id,
    source_type,
    payload,
    source_filename=None
):

    if source_type not in ALLOWED_SOURCE_TYPES:

        raise ValueError(
            "Unsupported source type."
        )

    if not isinstance(payload, dict) or not payload:

        raise ValueError(
            "Source payload must be a non-empty object."
        )

    source_part_number = normalize_part_number(
        payload.get("part_number")
    )

    if source_type == "component_finder":

        if payload.get("identified") is not True:

            raise ValueError(
                "Unidentified components cannot "
                "be attached as component evidence."
            )

    if source_type == "datasheet_decoder":

        if (
            payload.get("technical_data_blocked")
            or payload.get("target_status") == "not_found"
        ):

            raise ValueError(
                "Blocked technical data cannot "
                "be attached to a passport."
            )

    payload_json = json.dumps(
        payload,
        ensure_ascii=False,
        allow_nan=False
    )

    if len(payload_json.encode("utf-8")) > 1024 * 1024:

        raise ValueError(
            "Source payload exceeds 1 MB."
        )

    with database_connection() as conn:

        passport = conn.execute(
            """
            SELECT *
            FROM component_passports
            WHERE id = ?
            """,
            (passport_id,)
        ).fetchone()

        if passport is None:
            return None

        passport_part_number = normalize_part_number(
            passport["part_number"]
        )

        if (
            not passport_part_number
            or not source_part_number
        ):

            raise ValueError(
                "Both passport and source must "
                "have a known part number."
            )

        if passport_part_number != source_part_number:

            raise ValueError(
                "Source part number does not "
                "match the passport identity."
            )

        passport_manufacturer = clean_text(
            passport["manufacturer"]
        )

        source_manufacturer = clean_text(
            payload.get("manufacturer")
        )

        if (
            passport_manufacturer
            and source_manufacturer
            and passport_manufacturer.casefold()
            != source_manufacturer.casefold()
        ):

            raise ValueError(
                "Source manufacturer does not "
                "match the passport manufacturer."
            )

        source_id = str(uuid4())

        timestamp = current_timestamp()

        conn.execute(
            """
            INSERT INTO passport_sources (
                id,
                passport_id,
                source_type,
                source_filename,
                payload_json,
                created_at
            )
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                source_id,
                passport_id,
                source_type,
                clean_text(source_filename),
                payload_json,
                timestamp
            )
        )

        verification_status = (
            passport["verification_status"]
        )

        if source_type == "datasheet_decoder":

            verification_status = "review_required"

        conn.execute(
            """
            UPDATE component_passports

            SET
                verification_status = ?,
                updated_at = ?

            WHERE id = ?
            """,
            (
                verification_status,
                timestamp,
                passport_id
            )
        )

    return get_passport(passport_id)


# ==========================================
# DELETE PASSPORT
# ==========================================

def delete_passport(passport_id):

    with database_connection() as conn:

        cursor = conn.execute(
            """
            DELETE FROM component_passports
            WHERE id = ?
            """,
            (passport_id,)
        )

        return cursor.rowcount > 0


# ==========================================
# DELETE SOURCE
# ==========================================

def delete_source(
    passport_id,
    source_id
):

    with database_connection() as conn:

        cursor = conn.execute(
            """
            DELETE FROM passport_sources

            WHERE id = ?
            AND passport_id = ?
            """,
            (
                source_id,
                passport_id
            )
        )

        if cursor.rowcount == 0:

            return False

        datasheet_count = conn.execute(
            """
            SELECT COUNT(*)

            FROM passport_sources

            WHERE passport_id = ?

            AND source_type = 'datasheet_decoder'
            """,
            (passport_id,)
        ).fetchone()[0]

        verification_status = (
            "review_required"
            if datasheet_count > 0
            else "unverified"
        )

        conn.execute(
            """
            UPDATE component_passports

            SET
                verification_status = ?,
                updated_at = ?

            WHERE id = ?
            """,
            (
                verification_status,
                current_timestamp(),
                passport_id
            )
        )

        return True


# ==========================================
# INITIALIZATION
# ==========================================

if __name__ == "__main__":

    initialize_database()

    print(
        "ElectroBridge Passport Manager",
        VERSION
    )

    print("Database connection ready.")

    print(
        "Stored passports:",
        len(list_passports(limit=100))
    )
