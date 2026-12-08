from typing import Any, Literal, Optional
from pydantic import BaseModel, Field


class AssistantRequest(BaseModel):
    session_id: str = Field(default="default", min_length=1, max_length=64)
    message: str = Field(..., min_length=1, max_length=1000)


class SearchMenuArgs(BaseModel):
    vegetarian: Optional[bool] = Field(
        default=None,
        description="True for vegetarian only, False for non-veg only, None for any.",
    )
    max_budget: Optional[int] = Field(
        default=None,
        ge=0,
        le=100000,
        description="Inclusive maximum budget in INR.",
    )
    query: Optional[str] = Field(default=None, max_length=100)


class PrepareOrderArgs(BaseModel):
    item_id: str = Field(..., min_length=1, max_length=32)
    max_budget: Optional[int] = Field(default=None, ge=0, le=100000)
    requested_vegetarian: Optional[bool] = None


class RequestDirectionsArgs(BaseModel):
    order_id: Optional[str] = Field(default=None, max_length=64)


class ConfirmProposalRequest(BaseModel):
    idempotency_key: str = Field(..., min_length=8, max_length=128)


class AdminItemPatch(BaseModel):
    available: Optional[bool] = None
    price: Optional[int] = Field(default=None, ge=1, le=100000)


class ProposalOut(BaseModel):
    id: str
    session_id: str
    run_id: Optional[str] = None
    item_id: str
    restaurant_id: str
    item_name: str
    restaurant_name: str
    vegetarian: bool
    quoted_price: int
    quantity: int
    max_budget: Optional[int] = None
    requested_vegetarian: Optional[bool] = None
    status: Literal["pending", "confirmed", "cancelled", "stale", "superseded"]
    fulfilment: str
    created_at: str
    updated_at: str


class OrderOut(BaseModel):
    id: str
    proposal_id: str
    idempotency_key: str
    item_id: str
    restaurant_id: str
    item_name: str
    restaurant_name: str
    latitude: float
    longitude: float
    total_inr: int
    quantity: int
    fulfilment: str
    status: str
    created_at: str


class DirectionsAction(BaseModel):
    order_id: str
    restaurant_id: str
    restaurant_name: str
    latitude: float
    longitude: float


class RunStepOut(BaseModel):
    step_index: int
    tool_name: str
    validated_input: dict[str, Any]
    outcome_status: str
    outcome_summary: str
    timestamp: str


class AgentRunOut(BaseModel):
    id: str
    session_id: str
    user_text: str
    status: str
    summary: str
    provider: str
    model: str
    latency_ms: int
    created_at: str
    completed_at: str
    steps: list[RunStepOut] = []


class AssistantResponse(BaseModel):
    run_id: str
    reply: str
    needs_follow_up: bool = False
    proposal: Optional[ProposalOut] = None
    directions_action: Optional[DirectionsAction] = None
    directions_pending_confirmation: bool = False
    run_summary: AgentRunOut
