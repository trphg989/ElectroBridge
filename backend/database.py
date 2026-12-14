
import sqlite3

from pathlib import Path
from contextlib import contextmanager


# ==========================================
# ELECTROBRIDGE DATABASE V0.1
# DIGITAL COMPONENT PASSPORT
# ==========================================


DATA_DIR = Path(__file__).resolve().parent / "data"

DB_PATH = DATA_DIR / "electrobridge.db"


# ==========================================
# DATABASE CONNECTION
# ==========================================

@contextmanager
def database_connection(db_path: Path = DB_PATH):

    db_path = Path(db_path)

    db_path.parent.mkdir(
        parents=True,
        exist_ok=True
    )

    connection = sqlite3.connect(
        db_path,
        timeout=10
    )

    connection.row_factory = sqlite3.Row

    try:

        connection.execute(
            "PRAGMA foreign_keys = ON"
        )

        yield connection

        connection.commit()

    except Exception:

        connection.rollback()

        raise

    finally:

        connection.close()


# ==========================================
# DATABASE INITIALIZATION
# ==========================================

def initialize_database(db_path: Path = DB_PATH):

    with database_connection(db_path) as conn:

        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS component_passports (

                id TEXT PRIMARY KEY,

                name TEXT NOT NULL,

                part_number TEXT,

                manufacturer TEXT,

                category TEXT,

                package TEXT,

                verification_status TEXT NOT NULL
                    DEFAULT 'unverified'
                    CHECK (
                        verification_status IN (
                            'unverified',
                            'review_required'
                        )
                    ),

                created_at TEXT NOT NULL
                    DEFAULT (
                        strftime(
                            '%Y-%m-%dT%H:%M:%fZ',
                            'now'
                        )
                    ),

                updated_at TEXT NOT NULL
                    DEFAULT (
                        strftime(
                            '%Y-%m-%dT%H:%M:%fZ',
                            'now'
                        )
                    )
            );


            CREATE TABLE IF NOT EXISTS passport_sources (

                id TEXT PRIMARY KEY,

                passport_id TEXT NOT NULL,

                source_type TEXT NOT NULL
                    CHECK (
                        source_type IN (
                            'component_finder',
                            'datasheet_decoder'
                        )
                    ),

                source_filename TEXT,

                payload_json TEXT NOT NULL,

                created_at TEXT NOT NULL
                    DEFAULT (
                        strftime(
                            '%Y-%m-%dT%H:%M:%fZ',
                            'now'
                        )
                    ),

                FOREIGN KEY (passport_id)

                    REFERENCES component_passports(id)

                    ON DELETE CASCADE
            );


            CREATE INDEX IF NOT EXISTS
                idx_passports_part_number

                ON component_passports(part_number);


            CREATE INDEX IF NOT EXISTS
                idx_sources_passport_id

                ON passport_sources(passport_id);
            """
        )


# ==========================================
# STANDALONE DATABASE TEST
# ==========================================

if __name__ == "__main__":

    initialize_database()

    with database_connection() as conn:

        tables = conn.execute(
            """
            SELECT name

            FROM sqlite_master

            WHERE type = 'table'

            ORDER BY name
            """
        ).fetchall()

        print(
            "Database ready:",
            DB_PATH
        )

        for table in tables:

            print("-", table["name"])
