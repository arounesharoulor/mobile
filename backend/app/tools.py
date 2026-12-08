import re
import sqlite3
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Optional

from .db import get_connection, utc_now_iso, write_transaction
from .schemas import (
    DirectionsAction,
    OrderOut,
    PrepareOrderArgs,
    ProposalOut,
    RequestDirectionsArgs,
    SearchMenuArgs,
)


class ToolError(Exception):
    def __init__(self, code: str, message: str, status_code: int = 400, extra: Optional[dict[str, Any]] = None):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.extra = extra or {}


def sanitize_catalogue_text(text: str) -> str:
    """Strip control characters and collapse whitespace so catalogue fields remain inert data."""
    cleaned = re.sub(r"[\x00-\x1f\x7f]+", " ", text)
    return " ".join(cleaned.split())[:200]


def _row_to_proposal(row: sqlite3.Row) -> ProposalOut:
    return ProposalOut(
        id=row["id"],
        session_id=row["session_id"],
        run_id=row["run_id"],
        item_id=row["item_id"],
        restaurant_id=row["restaurant_id"],
        item_name=row["item_name"],
        restaurant_name=row["restaurant_name"],
        vegetarian=bool(row["vegetarian"]),
        quoted_price=int(row["quoted_price"]),
        quantity=int(row["quantity"]),
        max_budget=row["max_budget"],
        requested_vegetarian=(
            None if row["requested_vegetarian"] is None else bool(row["requested_vegetarian"])
        ),
        status=row["status"],
        fulfilment=row["fulfilment"],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


def _row_to_order(row: sqlite3.Row) -> OrderOut:
    return OrderOut(
        id=row["id"],
        proposal_id=row["proposal_id"],
        idempotency_key=row["idempotency_key"],
        item_id=row["item_id"],
        restaurant_id=row["restaurant_id"],
        item_name=row["item_name"],
        restaurant_name=row["restaurant_name"],
        latitude=float(row["latitude"]),
        longitude=float(row["longitude"]),
        total_inr=int(row["total_inr"]),
        quantity=int(row["quantity"]),
        fulfilment=row["fulfilment"],
        status=row["status"],
        created_at=row["created_at"],
    )


def search_menu(db_path: Path, args: SearchMenuArgs) -> dict[str, Any]:
    conn = get_connection(db_path)
    try:
        clauses = ["1=1"]
        params: list[Any] = []
        if args.vegetarian is not None:
            clauses.append("m.vegetarian = ?")
            params.append(1 if args.vegetarian else 0)
        if args.max_budget is not None:
            clauses.append("m.price <= ?")
            params.append(args.max_budget)

        where_sql = " AND ".join(clauses)
        rows = conn.execute(
            f"""
            SELECT m.id, m.restaurant_id, m.name, m.vegetarian, m.price, m.available, m.description,
                   r.name AS restaurant_name, r.latitude, r.longitude
            FROM menu_items m
            JOIN restaurants r ON r.id = m.restaurant_id
            WHERE {where_sql}
            ORDER BY m.price ASC, m.id ASC
            """,
            params,
        ).fetchall()

        available_items = []
        unavailable_items = []
        query_lower = args.query.strip().lower() if args.query else None

        for row in rows:
            item_dict = {
                "item_id": row["id"],
                "restaurant_id": row["restaurant_id"],
                "restaurant_name": sanitize_catalogue_text(row["restaurant_name"]),
                "name": sanitize_catalogue_text(row["name"]),
                "vegetarian": bool(row["vegetarian"]),
                "price_inr": int(row["price"]),
                "available": bool(row["available"]),
                "description": sanitize_catalogue_text(row["description"]),
            }
            if query_lower:
                haystack = f"{item_dict['name']} {item_dict['description']}".lower()
                if query_lower not in haystack:
                    # Keep track of non-query-filtered items? No, filter by query if provided,
                    # unless query is generic like 'lunch' or 'meal'.
                    pass

            if row["available"]:
                available_items.append(item_dict)
            else:
                unavailable_items.append(item_dict)

        return {
            "available_matches": available_items,
            "unavailable_matches": unavailable_items,
            "cheapest_available": available_items[0] if available_items else None,
            "currency": "INR",
            "selection_rule": "cheapest matching available item; break ties by item id",
        }
    finally:
        conn.close()


def _create_proposal_in_tx(
    conn: sqlite3.Connection,
    session_id: str,
    run_id: Optional[str],
    item_id: str,
    max_budget: Optional[int],
    requested_vegetarian: Optional[bool],
) -> ProposalOut:
    row = conn.execute(
        """
        SELECT m.id, m.restaurant_id, m.name, m.vegetarian, m.price, m.available,
               r.name AS restaurant_name
        FROM menu_items m
        JOIN restaurants r ON r.id = m.restaurant_id
        WHERE m.id = ?
        """,
        (item_id,),
    ).fetchone()

    if not row:
        raise ToolError("ITEM_NOT_FOUND", f"Menu item '{item_id}' does not exist.", 404)
    if not row["available"]:
        raise ToolError("ITEM_UNAVAILABLE", f"Menu item '{row['name']}' is currently unavailable.", 409)
    if requested_vegetarian is not None and bool(row["vegetarian"]) != requested_vegetarian:
        raise ToolError(
            "DIETARY_MISMATCH",
            f"Menu item '{row['name']}' does not match the requested dietary preference.",
            400,
        )
    if max_budget is not None and int(row["price"]) > max_budget:
        raise ToolError(
            "BUDGET_EXCEEDED",
            f"Menu item '{row['name']}' costs Rs {row['price']}, exceeding budget Rs {max_budget}.",
            400,
        )

    now = utc_now_iso()
    # Invalidate any prior pending proposals in this session when a new proposal is prepared
    conn.execute(
        "UPDATE proposals SET status = 'superseded', updated_at = ? WHERE session_id = ? AND status = 'pending'",
        (now, session_id),
    )

    proposal_id = f"prop_{uuid.uuid4().hex[:12]}"
    conn.execute(
        """
        INSERT INTO proposals (
            id, session_id, run_id, item_id, restaurant_id, item_name, restaurant_name,
            vegetarian, quoted_price, quantity, max_budget, requested_vegetarian,
            status, fulfilment, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 'pending', 'sandbox_pickup', ?, ?)
        """,
        (
            proposal_id,
            session_id,
            run_id,
            row["id"],
            row["restaurant_id"],
            row["name"],
            row["restaurant_name"],
            int(row["vegetarian"]),
            int(row["price"]),
            max_budget,
            None if requested_vegetarian is None else (1 if requested_vegetarian else 0),
            now,
            now,
        ),
    )
    created = conn.execute("SELECT * FROM proposals WHERE id = ?", (proposal_id,)).fetchone()
    return _row_to_proposal(created)


def prepare_order(
    db_path: Path,
    session_id: str,
    run_id: Optional[str],
    args: PrepareOrderArgs,
) -> ProposalOut:
    with write_transaction(db_path) as conn:
        return _create_proposal_in_tx(
            conn=conn,
            session_id=session_id,
            run_id=run_id,
            item_id=args.item_id,
            max_budget=args.max_budget,
            requested_vegetarian=args.requested_vegetarian,
        )


def get_last_order(db_path: Path) -> Optional[OrderOut]:
    conn = get_connection(db_path)
    try:
        row = conn.execute(
            "SELECT * FROM orders ORDER BY created_at DESC, rowid DESC LIMIT 1"
        ).fetchone()
        return _row_to_order(row) if row else None
    finally:
        conn.close()


def request_directions(db_path: Path, args: RequestDirectionsArgs) -> DirectionsAction:
    conn = get_connection(db_path)
    try:
        if args.order_id:
            row = conn.execute("SELECT * FROM orders WHERE id = ?", (args.order_id,)).fetchone()
        else:
            row = conn.execute(
                "SELECT * FROM orders ORDER BY created_at DESC, rowid DESC LIMIT 1"
            ).fetchone()
        if not row:
            raise ToolError(
                "NO_CONFIRMED_ORDER",
                "No confirmed sandbox order found to open directions for.",
                404,
            )
        return DirectionsAction(
            order_id=row["id"],
            restaurant_id=row["restaurant_id"],
            restaurant_name=row["restaurant_name"],
            latitude=float(row["latitude"]),
            longitude=float(row["longitude"]),
        )
    finally:
        conn.close()


@dataclass
class ConfirmResult:
    order: Optional[OrderOut]
    deduplicated: bool
    stale: bool = False
    reason: Optional[str] = None
    message: str = ""
    replacement_proposal: Optional[ProposalOut] = None


def confirm_proposal(db_path: Path, proposal_id: str, idempotency_key: str) -> ConfirmResult:
    with write_transaction(db_path) as conn:
        # 1. Idempotency key replay check
        existing_by_key = conn.execute(
            "SELECT * FROM orders WHERE idempotency_key = ?", (idempotency_key,)
        ).fetchone()
        if existing_by_key:
            return ConfirmResult(
                order=_row_to_order(existing_by_key),
                deduplicated=True,
                message="Sandbox order already saved (idempotent replay).",
            )

        # 2. Load proposal
        prop = conn.execute("SELECT * FROM proposals WHERE id = ?", (proposal_id,)).fetchone()
        if not prop:
            raise ToolError("PROPOSAL_NOT_FOUND", "Proposal not found.", 404)

        # 3. Duplicate confirmation on same proposal (e.g. double tap with different key)
        if prop["status"] == "confirmed":
            existing_by_prop = conn.execute(
                "SELECT * FROM orders WHERE proposal_id = ?", (proposal_id,)
            ).fetchone()
            if existing_by_prop:
                return ConfirmResult(
                    order=_row_to_order(existing_by_prop),
                    deduplicated=True,
                    message="Sandbox order already confirmed for this proposal.",
                )

        if prop["status"] != "pending":
            raise ToolError(
                "INVALID_PROPOSAL_STATE",
                f"Cannot confirm proposal because its status is '{prop['status']}'.",
                409,
            )

        # 4. Freshness recheck against live menu_items
        live_item = conn.execute(
            """
            SELECT m.*, r.name AS restaurant_name, r.latitude, r.longitude
            FROM menu_items m
            JOIN restaurants r ON r.id = m.restaurant_id
            WHERE m.id = ?
            """,
            (prop["item_id"],),
        ).fetchone()

        now = utc_now_iso()
        stale_reason: Optional[str] = None
        if not live_item or not live_item["available"]:
            stale_reason = "availability_changed"
        elif int(live_item["price"]) != int(prop["quoted_price"]):
            stale_reason = "price_changed"

        if stale_reason:
            conn.execute(
                "UPDATE proposals SET status = 'stale', updated_at = ? WHERE id = ?",
                (now, proposal_id),
            )
            # Find cheapest available replacement matching original constraints
            clauses = ["m.available = 1"]
            params: list[Any] = []
            if prop["requested_vegetarian"] is not None:
                clauses.append("m.vegetarian = ?")
                params.append(int(prop["requested_vegetarian"]))
            if prop["max_budget"] is not None:
                clauses.append("m.price <= ?")
                params.append(int(prop["max_budget"]))

            alt_row = conn.execute(
                f"""
                SELECT m.id
                FROM menu_items m
                WHERE {' AND '.join(clauses)}
                ORDER BY m.price ASC, m.id ASC
                LIMIT 1
                """,
                params,
            ).fetchone()

            replacement: Optional[ProposalOut] = None
            if alt_row:
                req_veg = (
                    None
                    if prop["requested_vegetarian"] is None
                    else bool(prop["requested_vegetarian"])
                )
                replacement = _create_proposal_in_tx(
                    conn=conn,
                    session_id=prop["session_id"],
                    run_id=prop["run_id"],
                    item_id=alt_row["id"],
                    max_budget=prop["max_budget"],
                    requested_vegetarian=req_veg,
                )

            if stale_reason == "availability_changed":
                msg = f"{prop['item_name']} is no longer available."
            else:
                msg = (
                    f"{prop['item_name']} price changed from Rs {prop['quoted_price']} "
                    f"to Rs {live_item['price']}."
                )
            if replacement:
                msg += (
                    f" Proposed alternative: {replacement.item_name} at "
                    f"{replacement.restaurant_name} for Rs {replacement.quoted_price}. "
                    "Please review and confirm."
                )
            else:
                msg += " No matching alternative is available within your constraints."

            return ConfirmResult(
                order=None,
                deduplicated=False,
                stale=True,
                reason=stale_reason,
                message=msg,
                replacement_proposal=replacement,
            )

        # 5. Create confirmed sandbox order atomically
        order_id = f"ord_{uuid.uuid4().hex[:12]}"
        conn.execute(
            "UPDATE proposals SET status = 'confirmed', updated_at = ? WHERE id = ?",
            (now, proposal_id),
        )
        conn.execute(
            """
            INSERT INTO orders (
                id, proposal_id, idempotency_key, item_id, restaurant_id,
                item_name, restaurant_name, latitude, longitude,
                total_inr, quantity, fulfilment, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'sandbox_pickup', 'confirmed_sandbox', ?)
            """,
            (
                order_id,
                proposal_id,
                idempotency_key,
                live_item["id"],
                live_item["restaurant_id"],
                live_item["name"],
                live_item["restaurant_name"],
                float(live_item["latitude"]),
                float(live_item["longitude"]),
                int(live_item["price"]),
                now,
            ),
        )
        order_row = conn.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
        return ConfirmResult(
            order=_row_to_order(order_row),
            deduplicated=False,
            message="Sandbox order saved.",
        )


def cancel_proposal(db_path: Path, proposal_id: str) -> ProposalOut:
    with write_transaction(db_path) as conn:
        prop = conn.execute("SELECT * FROM proposals WHERE id = ?", (proposal_id,)).fetchone()
        if not prop:
            raise ToolError("PROPOSAL_NOT_FOUND", "Proposal not found.", 404)
        if prop["status"] == "confirmed":
            raise ToolError("ALREADY_CONFIRMED", "Confirmed order cannot be cancelled via proposal.", 409)
        if prop["status"] == "pending":
            now = utc_now_iso()
            conn.execute(
                "UPDATE proposals SET status = 'cancelled', updated_at = ? WHERE id = ?",
                (now, proposal_id),
            )
        updated = conn.execute("SELECT * FROM proposals WHERE id = ?", (proposal_id,)).fetchone()
        return _row_to_proposal(updated)
