from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import uuid

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.db import init_db, seed_catalog
from app.llm_agent import clear_session_memory
from app.main import create_app


@pytest.fixture()
def client(tmp_path: Path) -> TestClient:
    clear_session_memory()
    repo_root = Path(__file__).resolve().parent.parent.parent
    db_path = tmp_path / "test_pocket.db"
    settings = Settings(
        llm_provider="rule_fallback",
        gemini_api_key="",
        gemini_model="gemini-2.5-flash",
        openai_api_key="",
        openai_base_url="https://api.openai.com/v1",
        openai_model="gpt-4o-mini",
        host="127.0.0.1",
        port=8000,
        db_path=db_path,
        catalog_path=repo_root / "catalog.json",
        max_agent_iterations=6,
        llm_timeout_seconds=15.0,
    )
    init_db(db_path)
    seed_catalog(db_path, settings.catalog_path, force_reset=True)
    app = create_app(settings)
    with TestClient(app) as tc:
        yield tc


def test_example_request_proposes_veg_lunch_box_without_creating_order(client: TestClient) -> None:
    resp = client.post(
        "/api/assistant/turn",
        json={
            "session_id": "s1",
            "message": "Find me the cheapest vegetarian lunch for no more than 200 rupees. Prepare an order and then show me how to get there.",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["proposal"] is not None
    assert data["proposal"]["item_id"] == "m4"
    assert data["proposal"]["item_name"] == "Veg Lunch Box"
    assert data["proposal"]["quoted_price"] == 160
    assert data["proposal"]["status"] == "pending"
    assert data["directions_pending_confirmation"] is True
    assert data["directions_action"] is None

    # No order exists before explicit confirmation
    orders = client.get("/api/orders").json()
    assert orders == []

    # Observable run trace recorded
    run = client.get(f"/api/runs/{data['run_id']}").json()
    assert run["status"] == "completed"
    tool_names = [s["tool_name"] for s in run["steps"]]
    assert "search_menu" in tool_names
    assert "prepare_order" in tool_names


def test_cancel_proposal_leaves_zero_orders_and_blocks_confirm(client: TestClient) -> None:
    turn = client.post(
        "/api/assistant/turn",
        json={"session_id": "s2", "message": "Cheapest veg meal under 200"},
    ).json()
    prop_id = turn["proposal"]["id"]

    cancel_resp = client.post(f"/api/proposals/{prop_id}/cancel")
    assert cancel_resp.status_code == 200
    assert cancel_resp.json()["status"] == "cancelled"

    # Zero orders saved
    assert client.get("/api/orders").json() == []

    # Confirming a cancelled proposal must be rejected
    confirm_resp = client.post(
        f"/api/proposals/{prop_id}/confirm",
        json={"idempotency_key": str(uuid.uuid4())},
    )
    assert confirm_resp.status_code == 409

    # Confirming a non-existent proposal must be rejected
    missing_resp = client.post(
        "/api/proposals/prop_does_not_exist/confirm",
        json={"idempotency_key": str(uuid.uuid4())},
    )
    assert missing_resp.status_code == 404


def test_freshness_recheck_on_availability_change(client: TestClient) -> None:
    turn = client.post(
        "/api/assistant/turn",
        json={"session_id": "s3", "message": "Cheapest veg lunch under 200"},
    ).json()
    prop_id = turn["proposal"]["id"]
    assert turn["proposal"]["item_id"] == "m4"

    # Make m4 unavailable before user taps Confirm
    patch = client.patch("/api/admin/items/m4", json={"available": False})
    assert patch.status_code == 200

    confirm_resp = client.post(
        f"/api/proposals/{prop_id}/confirm",
        json={"idempotency_key": str(uuid.uuid4())},
    )
    assert confirm_resp.status_code == 409
    err = confirm_resp.json()
    assert err["code"] == "STALE_PROPOSAL"
    assert err["reason"] == "availability_changed"
    # Must NOT silently create an order
    assert client.get("/api/orders").json() == []

    # Should propose next cheapest veg option (m1 Veg Rice Bowl at Rs 180)
    alt = err["replacement_proposal"]
    assert alt is not None
    assert alt["item_id"] == "m1"
    assert alt["quoted_price"] == 180
    assert alt["status"] == "pending"

    # Fresh approval on replacement creates the order
    confirm_alt = client.post(
        f"/api/proposals/{alt['id']}/confirm",
        json={"idempotency_key": str(uuid.uuid4())},
    )
    assert confirm_alt.status_code == 201
    assert confirm_alt.json()["order"]["item_id"] == "m1"


def test_freshness_recheck_on_price_change(client: TestClient) -> None:
    turn = client.post(
        "/api/assistant/turn",
        json={"session_id": "s4", "message": "Cheapest veg lunch under 200"},
    ).json()
    prop_id = turn["proposal"]["id"]

    # Increase m4 price from 160 to 195 before Confirm
    client.patch("/api/admin/items/m4", json={"price": 195})

    confirm_resp = client.post(
        f"/api/proposals/{prop_id}/confirm",
        json={"idempotency_key": str(uuid.uuid4())},
    )
    assert confirm_resp.status_code == 409
    err = confirm_resp.json()
    assert err["code"] == "STALE_PROPOSAL"
    assert err["reason"] == "price_changed"
    assert client.get("/api/orders").json() == []


def test_concurrent_duplicate_confirmation_creates_exactly_one_order(client: TestClient) -> None:
    turn = client.post(
        "/api/assistant/turn",
        json={"session_id": "s5", "message": "Cheapest veg lunch under 200"},
    ).json()
    prop_id = turn["proposal"]["id"]
    shared_key = str(uuid.uuid4())

    def send_confirm(idx: int):
        # Mix same idempotency key and distinct keys to test both double-tap & retry
        key = shared_key if idx % 2 == 0 else str(uuid.uuid4())
        return client.post(
            f"/api/proposals/{prop_id}/confirm",
            json={"idempotency_key": key},
        )

    with ThreadPoolExecutor(max_workers=8) as pool:
        responses = list(pool.map(send_confirm, range(8)))

    assert all(r.status_code in (200, 201) for r in responses)
    order_ids = {r.json()["order"]["id"] for r in responses}
    assert len(order_ids) == 1

    orders = client.get("/api/orders").json()
    assert len(orders) == 1


def test_deliberate_second_order_creates_second_record(client: TestClient) -> None:
    t1 = client.post(
        "/api/assistant/turn",
        json={"session_id": "s6", "message": "Cheapest veg lunch under 200"},
    ).json()
    c1 = client.post(
        f"/api/proposals/{t1['proposal']['id']}/confirm",
        json={"idempotency_key": str(uuid.uuid4())},
    )
    assert c1.status_code == 201

    t2 = client.post(
        "/api/assistant/turn",
        json={"session_id": "s6b", "message": "Cheapest non-veg meal under 200"},
    ).json()
    assert t2["proposal"]["item_id"] == "m5"
    c2 = client.post(
        f"/api/proposals/{t2['proposal']['id']}/confirm",
        json={"idempotency_key": str(uuid.uuid4())},
    )
    assert c2.status_code == 201

    orders = client.get("/api/orders").json()
    assert len(orders) == 2


def test_missing_budget_or_diet_asks_followup(client: TestClient) -> None:
    r1 = client.post(
        "/api/assistant/turn",
        json={"session_id": "s7", "message": "Find me a cheap lunch"},
    ).json()
    assert r1["needs_follow_up"] is True
    assert r1["proposal"] is None

    r2 = client.post(
        "/api/assistant/turn",
        json={"session_id": "s7", "message": "Vegetarian under 200"},
    ).json()
    assert r2["proposal"] is not None
    assert r2["proposal"]["item_id"] == "m4"


def test_unsupported_swiggy_request_offers_sandbox(client: TestClient) -> None:
    r = client.post(
        "/api/assistant/turn",
        json={"session_id": "s8", "message": "Order this on Swiggy"},
    ).json()
    assert r["proposal"] is None
    assert "sandbox" in r["reply"].lower()


def test_directions_for_last_order(client: TestClient) -> None:
    t = client.post(
        "/api/assistant/turn",
        json={"session_id": "s9", "message": "Cheapest veg meal under 200"},
    ).json()
    client.post(
        f"/api/proposals/{t['proposal']['id']}/confirm",
        json={"idempotency_key": str(uuid.uuid4())},
    )
    d = client.post(
        "/api/assistant/turn",
        json={"session_id": "s9", "message": "Open directions for my last order."},
    ).json()
    assert d["directions_action"] is not None
    assert d["directions_action"]["restaurant_id"] == "r2"
    assert d["directions_action"]["latitude"] == 11.02
    assert d["directions_action"]["longitude"] == 76.96
