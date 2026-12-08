# Pocket Operator

A voice-driven mobile assistant (React Native + Expo SDK 56) backed by a FastAPI + SQLite bounded agent service that searches a fictional INR food catalogue, prepares sandbox pickup proposals, enforces explicit user confirmation with freshness & idempotency checks, persists orders and run traces, and hands off to Android Maps.

---

## Architecture

- **Mobile App (`mobile/`)**: React Native + Expo Go SDK 56 (`expo@~56.0.24`, TypeScript).
  - **Assistant**: Push-to-talk voice recording (`expo-audio`), visible recording timer, server-side transcription (`POST /api/transcribe`) shown in an editable text box before submission, quick prompt chips, inline Proposal card, and Maps handoff status banners.
  - **Review**: Dedicated review tab showing the exact restaurant, meal, quantity (`1`), total (`INR`), and `SANDBOX PICKUP` label with **Confirm Order** and **Cancel**.
  - **History & Activity**: Persistent saved orders (surviving app restarts) with **Open Directions** button, plus an observable **Activity Trace** view showing `run_id`, provider/model, latency, tool names, validated inputs, outcomes, and timestamps.
- **Backend (`backend/`)**: Python 3.12 + FastAPI + SQLite (`WAL` mode + `BEGIN IMMEDIATE` write transactions).
  - **Bounded Agent (`app/llm_agent.py`)**: Supports **Gemini** (`gemini-2.5-flash`), **OpenAI-compatible** (`gpt-4o-mini`), or deterministic `rule_fallback` when no API key is set. Enforces `MAX_AGENT_ITERATIONS=6` and `LLM_TIMEOUT_SECONDS=15`. The model can only call allowlisted read/prepare tools (`search_menu`, `prepare_order`, `get_last_order`, `request_directions`) — it **cannot** authorize order confirmation.
  - **Correctness & Trust (`app/tools.py`)**:
    - Explicit approval required via `POST /api/proposals/{id}/confirm`.
    - Freshness recheck at confirmation: if availability or price changed, returns `409 STALE_PROPOSAL`, marks the old proposal `stale`, and proposes the next cheapest valid alternative requiring fresh approval.
    - Atomic duplicate protection: `idempotency_key` + `UNIQUE(proposal_id)` + `BEGIN IMMEDIATE` transaction guarantees concurrent double-taps create at most one order.
- **Seed Data (`catalog.json`)**: Fictional restaurants (`r1`, `r2`) and 6 menu items (`m1`–`m6`).

---

## Prerequisites

- **Python** 3.12+
- **Node.js** 20+ & npm
- **Expo Go** (SDK 56) on Android device/emulator, or EAS CLI / Android Studio for APK builds

---

## Setup & Run

### 1. Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
# Optional: add GEMINI_API_KEY or OPENAI_API_KEY in backend/.env
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### 2. Evaluation Commands (Modify Catalogue / Reset Seed)

Via CLI:
```powershell
cd backend
# Make Veg Lunch Box (m4) unavailable
.\.venv\Scripts\python.exe -m app.seed --item m4 --available false

# Change price of m4
.\.venv\Scripts\python.exe -m app.seed --item m4 --price 195

# Reset catalogue to catalog.json
.\.venv\Scripts\python.exe -m app.seed --reset
```

Via HTTP API:
```bash
curl -X PATCH http://localhost:8000/api/admin/items/m4 \
  -H "Content-Type: application/json" \
  -d '{"available": false}'

curl -X POST http://localhost:8000/api/admin/reset
```

### 3. Mobile App (Expo SDK 56)

```powershell
cd mobile
npm install
npx expo start
```

- **Backend URL configuration**: Tap the `API Online / Offline` pill in the top-right header of the app:
  - Android Emulator: `http://10.0.2.2:8000` (default)
  - Physical Android Phone (Expo Go on same Wi-Fi): `http://<YOUR_PC_LAN_IP>:8000`
- **Building an Android APK**:
  - Using EAS Build: `cd mobile && npx eas build -p android --profile preview` (or `npx expo prebuild --platform android` + `./gradlew assembleRelease` with Android SDK installed).

---

## API Summary

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Health & active LLM provider status |
| `GET` | `/api/catalog` | Current restaurants and menu items |
| `POST` | `/api/transcribe` | Transcribe uploaded audio (`multipart/form-data`) |
| `POST` | `/api/assistant/turn` | Run bounded agent turn (`session_id`, `message`) |
| `POST` | `/api/proposals/{id}/confirm` | Confirm pending proposal (`idempotency_key`) |
| `POST` | `/api/proposals/{id}/cancel` | Cancel pending proposal |
| `GET` | `/api/orders` | List persisted sandbox orders |
| `GET` | `/api/runs` | List observable agent run traces & tool steps |
| `PATCH` | `/api/admin/items/{id}` | Update item `available` or `price` for evaluation |
| `POST` | `/api/admin/reset` | Reset catalogue to `catalog.json` |

---

## Verification

### Automated Backend Tests

```powershell
cd backend
.\.venv\Scripts\pytest.exe -v
```

Covers:
1. Example prompt selects `m4` (Veg Lunch Box, ₹160) without creating an order.
2. Cancel proposal leaves 0 orders and blocks subsequent confirmation (`409`).
3. Freshness check on availability change (`409 STALE_PROPOSAL`, suggests `m1` Veg Rice Bowl ₹180).
4. Freshness check on price change (`409 STALE_PROPOSAL`).
5. 8 concurrent duplicate confirmation requests create **exactly 1** order.
6. Deliberate second order creates a second order record.
7. Missing budget/dietary preference asks a short follow-up without inventing values.
8. Unsupported external order ("Order this on Swiggy") explains sandbox limit.
9. "Open directions for my last order." returns restaurant coordinates (`11.02, 76.96`).

### Manual Mobile Checklist

- [ ] **Voice permission denied**: Deny mic permission -> verify warning banner + "Open Settings" link appears and text input still works.
- [ ] **Empty / short recording**: Tap mic briefly (<0.5s) -> verify graceful notice, no crash.
- [ ] **Transcript before submit**: Speak request -> verify transcript appears in editable input box before tapping Send.
- [ ] **Background / foreground**: Prepare a proposal, background the app, reopen -> verify pending proposal is still intact in Review/Assistant.
- [ ] **Maps handoff & fallback**: Confirm order with directions -> verify `"Sandbox order saved · Maps opened"` (or `"Browser fallback opened"` when no Maps app is installed, without creating a duplicate order).

---

## Engineering Note

- **LLM Choice**: Gemini (`gemini-2.5-flash`) / OpenAI (`gpt-4o-mini`) via direct REST function-calling, with a deterministic `rule_fallback` planner when no API key is configured. Keeping tool execution and validation in Python (`Pydantic` + SQLite `BEGIN IMMEDIATE`) ensures catalogue prices, dietary flags, and order confirmation cannot be hallucinated or bypassed by prompt injection.
- **Latency & Cost**:
  - Deterministic fallback: `< 15 ms` per turn, `$0` cost.
  - Gemini 2.5 Flash (2-step tool loop, ~900 input + ~120 output tokens): ~0.8–1.8 s latency, ~\$0.0002 per run (assuming Gemini 2.5 Flash standard API pricing).
- **Known Limitations**:
  - Conversation memory (`_SESSION_MESSAGES`) is in-memory per backend process (orders, proposals, and run traces are persisted in SQLite).
  - Voice transcription requires a backend `GEMINI_API_KEY` or `OPENAI_API_KEY` (text input works without any key).
- **First Two Production Improvements**:
  1. Add user authentication (JWT/OAuth) with per-user session storage in Postgres/Redis instead of in-memory session history.
  2. Add structured rate limiting, OpenTelemetry export, and encrypted secret management (KMS/Vault).
