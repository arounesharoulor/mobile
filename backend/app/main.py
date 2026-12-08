import json
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import Settings, get_settings
from .db import get_connection, init_db, seed_catalog, write_transaction
from .llm_agent import clear_session_memory, run_assistant_turn
from .schemas import (
    AdminItemPatch,
    AgentRunOut,
    AssistantRequest,
    AssistantResponse,
    ConfirmProposalRequest,
    OrderOut,
    ProposalOut,
    RunStepOut,
)
from .tools import ToolError, cancel_proposal, confirm_proposal
from .transcribe import TranscriptionError, transcribe_audio_bytes


def create_app(custom_settings: Settings | None = None) -> FastAPI:
    settings = custom_settings or get_settings()

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        init_db(settings.db_path)
        seed_catalog(settings.db_path, settings.catalog_path, force_reset=False)
        yield

    app = FastAPI(title="Pocket Operator API", version="1.0.0", lifespan=lifespan)
    app.state.settings = settings

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/api/health")
    def health() -> dict[str, Any]:
        return {
            "status": "ok",
            "llm_configured": bool(settings.gemini_api_key or settings.openai_api_key),
            "provider": (
                "gemini"
                if settings.gemini_api_key
                else ("openai" if settings.openai_api_key else "rule_fallback")
            ),
        }

    @app.get("/api/catalog")
    def get_catalog() -> dict[str, Any]:
        conn = get_connection(settings.db_path)
        try:
            restaurants = [
                dict(r) for r in conn.execute("SELECT * FROM restaurants ORDER BY id ASC").fetchall()
            ]
            items = [
                {
                    "id": row["id"],
                    "restaurant_id": row["restaurant_id"],
                    "restaurant_name": row["restaurant_name"],
                    "name": row["name"],
                    "vegetarian": bool(row["vegetarian"]),
                    "price": int(row["price"]),
                    "available": bool(row["available"]),
                    "description": row["description"],
                }
                for row in conn.execute(
                    """
                    SELECT m.*, r.name AS restaurant_name
                    FROM menu_items m
                    JOIN restaurants r ON r.id = m.restaurant_id
                    ORDER BY m.id ASC
                    """
                ).fetchall()
            ]
            return {"currency": "INR", "restaurants": restaurants, "items": items}
        finally:
            conn.close()

    @app.post("/api/transcribe")
    async def transcribe(audio: UploadFile = File(...)) -> dict[str, Any]:
        raw = await audio.read()
        try:
            transcript, engine = transcribe_audio_bytes(
                settings=settings,
                audio_bytes=raw,
                filename=audio.filename or "recording.m4a",
                content_type=audio.content_type or "audio/mp4",
            )
            return {"transcript": transcript, "engine": engine}
        except TranscriptionError as exc:
            raise HTTPException(status_code=exc.status_code, detail=exc.message)

    @app.post("/api/assistant/turn", response_model=AssistantResponse)
    def assistant_turn(req: AssistantRequest) -> AssistantResponse:
        try:
            return run_assistant_turn(settings, req.session_id, req.message.strip())
        except RuntimeError as exc:
            try:
                payload = json.loads(str(exc))
            except json.JSONDecodeError:
                payload = {"message": "Assistant workflow failed. Please retry."}
            return JSONResponse(status_code=502, content=payload)  # type: ignore[return-value]

    @app.post("/api/proposals/{proposal_id}/confirm")
    def confirm(proposal_id: str, body: ConfirmProposalRequest) -> JSONResponse:
        try:
            res = confirm_proposal(settings.db_path, proposal_id, body.idempotency_key)
        except ToolError as exc:
            raise HTTPException(
                status_code=exc.status_code,
                detail={"code": exc.code, "message": exc.message, **exc.extra},
            )

        if res.stale:
            return JSONResponse(
                status_code=409,
                content={
                    "code": "STALE_PROPOSAL",
                    "reason": res.reason,
                    "message": res.message,
                    "replacement_proposal": (
                        res.replacement_proposal.model_dump() if res.replacement_proposal else None
                    ),
                },
            )

        status_code = 200 if res.deduplicated else 201
        return JSONResponse(
            status_code=status_code,
            content={
                "status": "confirmed",
                "deduplicated": res.deduplicated,
                "message": res.message,
                "order": res.order.model_dump() if res.order else None,
            },
        )

    @app.post("/api/proposals/{proposal_id}/cancel", response_model=ProposalOut)
    def cancel(proposal_id: str) -> ProposalOut:
        try:
            return cancel_proposal(settings.db_path, proposal_id)
        except ToolError as exc:
            raise HTTPException(
                status_code=exc.status_code,
                detail={"code": exc.code, "message": exc.message},
            )

    @app.get("/api/orders", response_model=list[OrderOut])
    def list_orders() -> list[OrderOut]:
        conn = get_connection(settings.db_path)
        try:
            rows = conn.execute(
                "SELECT * FROM orders ORDER BY created_at DESC, rowid DESC"
            ).fetchall()
            return [
                OrderOut(
                    id=r["id"],
                    proposal_id=r["proposal_id"],
                    idempotency_key=r["idempotency_key"],
                    item_id=r["item_id"],
                    restaurant_id=r["restaurant_id"],
                    item_name=r["item_name"],
                    restaurant_name=r["restaurant_name"],
                    latitude=float(r["latitude"]),
                    longitude=float(r["longitude"]),
                    total_inr=int(r["total_inr"]),
                    quantity=int(r["quantity"]),
                    fulfilment=r["fulfilment"],
                    status=r["status"],
                    created_at=r["created_at"],
                )
                for r in rows
            ]
        finally:
            conn.close()

    @app.get("/api/proposals", response_model=list[ProposalOut])
    def list_proposals(limit: int = 50) -> list[ProposalOut]:
        conn = get_connection(settings.db_path)
        try:
            rows = conn.execute(
                "SELECT * FROM proposals ORDER BY created_at DESC, rowid DESC LIMIT ?",
                (max(1, min(limit, 100)),),
            ).fetchall()
            return [
                ProposalOut(
                    id=r["id"],
                    session_id=r["session_id"],
                    run_id=r["run_id"],
                    item_id=r["item_id"],
                    restaurant_id=r["restaurant_id"],
                    item_name=r["item_name"],
                    restaurant_name=r["restaurant_name"],
                    vegetarian=bool(r["vegetarian"]),
                    quoted_price=int(r["quoted_price"]),
                    quantity=int(r["quantity"]),
                    max_budget=r["max_budget"],
                    requested_vegetarian=(
                        None
                        if r["requested_vegetarian"] is None
                        else bool(r["requested_vegetarian"])
                    ),
                    status=r["status"],
                    fulfilment=r["fulfilment"],
                    created_at=r["created_at"],
                    updated_at=r["updated_at"],
                )
                for r in rows
            ]
        finally:
            conn.close()

    @app.get("/api/runs", response_model=list[AgentRunOut])
    def list_runs(limit: int = 50) -> list[AgentRunOut]:
        conn = get_connection(settings.db_path)
        try:
            run_rows = conn.execute(
                "SELECT * FROM agent_runs ORDER BY created_at DESC, rowid DESC LIMIT ?",
                (max(1, min(limit, 100)),),
            ).fetchall()
            result: list[AgentRunOut] = []
            for rr in run_rows:
                step_rows = conn.execute(
                    "SELECT * FROM run_steps WHERE run_id = ? ORDER BY step_index ASC",
                    (rr["id"],),
                ).fetchall()
                steps = [
                    RunStepOut(
                        step_index=sr["step_index"],
                        tool_name=sr["tool_name"],
                        validated_input=json.loads(sr["validated_input_json"]),
                        outcome_status=sr["outcome_status"],
                        outcome_summary=sr["outcome_summary"],
                        timestamp=sr["timestamp"],
                    )
                    for sr in step_rows
                ]
                result.append(
                    AgentRunOut(
                        id=rr["id"],
                        session_id=rr["session_id"],
                        user_text=rr["user_text"],
                        status=rr["status"],
                        summary=rr["summary"],
                        provider=rr["provider"],
                        model=rr["model"],
                        latency_ms=int(rr["latency_ms"]),
                        created_at=rr["created_at"],
                        completed_at=rr["completed_at"],
                        steps=steps,
                    )
                )
            return result
        finally:
            conn.close()

    @app.get("/api/runs/{run_id}", response_model=AgentRunOut)
    def get_run(run_id: str) -> AgentRunOut:
        runs = [r for r in list_runs(limit=100) if r.id == run_id]
        if not runs:
            raise HTTPException(status_code=404, detail="Run not found.")
        return runs[0]

    @app.patch("/api/admin/items/{item_id}")
    def admin_patch_item(item_id: str, patch: AdminItemPatch) -> dict[str, Any]:
        if patch.available is None and patch.price is None:
            raise HTTPException(status_code=400, detail="Provide available and/or price.")
        with write_transaction(settings.db_path) as conn:
            row = conn.execute("SELECT * FROM menu_items WHERE id = ?", (item_id,)).fetchone()
            if not row:
                raise HTTPException(status_code=404, detail=f"Item '{item_id}' not found.")
            new_avail = int(patch.available) if patch.available is not None else int(row["available"])
            new_price = int(patch.price) if patch.price is not None else int(row["price"])
            conn.execute(
                "UPDATE menu_items SET available = ?, price = ? WHERE id = ?",
                (new_avail, new_price, item_id),
            )
            updated = conn.execute("SELECT * FROM menu_items WHERE id = ?", (item_id,)).fetchone()
            return {
                "id": updated["id"],
                "name": updated["name"],
                "price": int(updated["price"]),
                "available": bool(updated["available"]),
            }

    @app.post("/api/admin/reset")
    def admin_reset() -> dict[str, Any]:
        clear_session_memory()
        return seed_catalog(settings.db_path, settings.catalog_path, force_reset=True)

    return app


app = create_app()
