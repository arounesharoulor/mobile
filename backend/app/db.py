import json
import sqlite3
import threading
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator

_WRITE_LOCK = threading.RLock()


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def get_connection(db_path: Path) -> sqlite3.Connection:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), timeout=15.0, isolation_level=None, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    return conn


@contextmanager
def write_transaction(db_path: Path) -> Iterator[sqlite3.Connection]:
    """Acquire an in-process lock and a SQLite IMMEDIATE transaction for atomic writes."""
    with _WRITE_LOCK:
        conn = get_connection(db_path)
        try:
            conn.execute("BEGIN IMMEDIATE;")
            yield conn
            conn.execute("COMMIT;")
        except Exception:
            try:
                conn.execute("ROLLBACK;")
            except sqlite3.Error:
                pass
            raise
        finally:
            conn.close()


def init_db(db_path: Path) -> None:
    with _WRITE_LOCK:
        conn = get_connection(db_path)
        try:
            conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS restaurants (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                latitude REAL NOT NULL,
                longitude REAL NOT NULL
            );

            CREATE TABLE IF NOT EXISTS menu_items (
                id TEXT PRIMARY KEY,
                restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
                name TEXT NOT NULL,
                vegetarian INTEGER NOT NULL,
                price INTEGER NOT NULL,
                available INTEGER NOT NULL,
                description TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS proposals (
                id TEXT PRIMARY KEY,
                session_id TEXT NOT NULL,
                run_id TEXT,
                item_id TEXT NOT NULL REFERENCES menu_items(id),
                restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
                item_name TEXT NOT NULL,
                restaurant_name TEXT NOT NULL,
                vegetarian INTEGER NOT NULL,
                quoted_price INTEGER NOT NULL,
                quantity INTEGER NOT NULL DEFAULT 1,
                max_budget INTEGER,
                requested_vegetarian INTEGER,
                status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'cancelled', 'stale', 'superseded')),
                fulfilment TEXT NOT NULL DEFAULT 'sandbox_pickup',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS orders (
                id TEXT PRIMARY KEY,
                proposal_id TEXT NOT NULL UNIQUE REFERENCES proposals(id),
                idempotency_key TEXT NOT NULL UNIQUE,
                item_id TEXT NOT NULL REFERENCES menu_items(id),
                restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
                item_name TEXT NOT NULL,
                restaurant_name TEXT NOT NULL,
                latitude REAL NOT NULL,
                longitude REAL NOT NULL,
                total_inr INTEGER NOT NULL,
                quantity INTEGER NOT NULL DEFAULT 1,
                fulfilment TEXT NOT NULL DEFAULT 'sandbox_pickup',
                status TEXT NOT NULL DEFAULT 'confirmed_sandbox',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS agent_runs (
                id TEXT PRIMARY KEY,
                session_id TEXT NOT NULL,
                user_text TEXT NOT NULL,
                status TEXT NOT NULL,
                summary TEXT NOT NULL,
                provider TEXT NOT NULL,
                model TEXT NOT NULL,
                latency_ms INTEGER NOT NULL,
                created_at TEXT NOT NULL,
                completed_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS run_steps (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                run_id TEXT NOT NULL REFERENCES agent_runs(id) ON DELETE CASCADE,
                step_index INTEGER NOT NULL,
                tool_name TEXT NOT NULL,
                validated_input_json TEXT NOT NULL,
                outcome_status TEXT NOT NULL,
                outcome_summary TEXT NOT NULL,
                timestamp TEXT NOT NULL
            );
            """
            )
        finally:
            conn.close()


def seed_catalog(db_path: Path, catalog_path: Path, force_reset: bool = False) -> dict:
    data = json.loads(catalog_path.read_text(encoding="utf-8"))
    with write_transaction(db_path) as conn:
        existing = conn.execute("SELECT COUNT(*) AS cnt FROM menu_items").fetchone()["cnt"]
        if existing > 0 and not force_reset:
            return {"seeded": False, "reason": "already_populated", "items": existing}

        if force_reset:
            # Clear orders/proposals/runs only if resetting? No, keep order history or clear?
            # Resetting seed data restores catalogue restaurants/items; clear proposals/orders only if requested,
            # or update/replace catalogue rows cleanly without breaking FK if orders exist.
            # Actually, safest: disable FK temporarily or upsert restaurants & items so existing history stays intact,
            # OR delete orders/proposals if full reset. Let's upsert restaurants & menu_items so history is preserved
            # AND catalogue values match catalog.json!
            for r in data["restaurants"]:
                conn.execute(
                    """
                    INSERT INTO restaurants (id, name, latitude, longitude)
                    VALUES (?, ?, ?, ?)
                    ON CONFLICT(id) DO UPDATE SET
                        name = excluded.name,
                        latitude = excluded.latitude,
                        longitude = excluded.longitude
                    """,
                    (r["id"], r["name"], float(r["latitude"]), float(r["longitude"])),
                )
            for item in data["items"]:
                conn.execute(
                    """
                    INSERT INTO menu_items (id, restaurant_id, name, vegetarian, price, available, description)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(id) DO UPDATE SET
                        restaurant_id = excluded.restaurant_id,
                        name = excluded.name,
                        vegetarian = excluded.vegetarian,
                        price = excluded.price,
                        available = excluded.available,
                        description = excluded.description
                    """,
                    (
                        item["id"],
                        item["restaurant_id"],
                        item["name"],
                        1 if item["vegetarian"] else 0,
                        int(item["price"]),
                        1 if item["available"] else 0,
                        item["description"],
                    ),
                )
            # Mark any pending proposals as superseded on catalogue reset
            conn.execute(
                "UPDATE proposals SET status = 'superseded', updated_at = ? WHERE status = 'pending'",
                (utc_now_iso(),),
            )
            return {"seeded": True, "reset": True, "items": len(data["items"])}

        for r in data["restaurants"]:
            conn.execute(
                "INSERT INTO restaurants (id, name, latitude, longitude) VALUES (?, ?, ?, ?)",
                (r["id"], r["name"], float(r["latitude"]), float(r["longitude"])),
            )
        for item in data["items"]:
            conn.execute(
                """
                INSERT INTO menu_items (id, restaurant_id, name, vegetarian, price, available, description)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    item["id"],
                    item["restaurant_id"],
                    item["name"],
                    1 if item["vegetarian"] else 0,
                    int(item["price"]),
                    1 if item["available"] else 0,
                    item["description"],
                ),
            )
        return {"seeded": True, "reset": False, "items": len(data["items"])}
