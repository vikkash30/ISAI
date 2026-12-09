# MY CONNECT — Centralized Multi-Branch Telecalling ERP & CRM (OK BOZ)
 

 cd backend
python -m uvicorn app.main:app --reload --port 8000

cd frontend
npm run dev -- --port 5173

## 1. System Architecture
MY CONNECT enforces **strictly ONE organization-wide telephony account** for OK BOZ (`telephony_accounts` singleton table) with two shared virtual numbers (`+91-80-4500-1000` Inbound, `+91-80-4500-2000` Outbound). Every branch and employee routes through this central account using a globally unique internal extension (`EXT-100`–`EXT-400`).

```mermaid
flowchart LR
  UI["React + Vite + Tailwind (Light Mode)"] -->|JWT Bearer| API["FastAPI + RBAC & Branch Isolation"]
  API --> DB[("SQLite / SQLAlchemy")]
  API --> TEL["TelephonyProvider Interface"]
  TEL --> SIM["SimulatedTelephonyProvider (Active)"]
  TEL -.-> EXO["Exotel / Plivo Hooks (Stubbed)"]
```

## 2. Tech Stack & Local Startup
- **Backend:** Python 3.11+, FastAPI, SQLite, SQLAlchemy, Pydantic, PyJWT, bcrypt, openpyxl
- **Frontend:** React (Vite), Tailwind CSS (UI/UX Pro Max tokens), Lucide React, Recharts, Axios

### Start Backend (Port 8000)
```powershell
cd backend
python -m uvicorn app.main:app --reload --port 8000
```

### Start Frontend (Port 5173)
```powershell
cd frontend
npm run dev -- --port 5173
```

### Run Automated RBAC & Lifecycle Tests
```powershell
cd backend
python -m pytest test_rbac_and_flow.py -v
```

## 3. Security Controls
- **JWT Authentication:** Tokens carry `user_id`, `role`, `branch_id`, and `extension`.
- **Branch Isolation:** Non-Super-Admin requests targeting another branch return **HTTP `403 Forbidden`**.
- **Recording Access Guard:** `Employee` and `Team Leader` roles receive **HTTP `403 Forbidden`** on `/api/calls/{id}/recording`, and `recording_url` is stripped from `/api/calls` responses.

## 4. Honest MVP Limitations
- Uses local SQLite (`my_connect.db`) instead of managed PostgreSQL.
- Telephony and call recordings are **simulated** (`SIMULATED TELEPHONY — DEMO MODE` + synthetic WAV tone); live SIP/PSTN carrier webhooks (Exotel/Plivo) are stubbed in `backend/app/telephony.py`.

## 5. Scaling Roadmap (Web & Mobile)
1. **Database:** Migrate SQLite to PostgreSQL with Row-Level Security (RLS) keyed on `branch_id`.
2. **Real-Time Telephony:** Add Redis + WebSockets for live incoming call screen-pops and agent presence.
3. **Live Carrier Integration:** Enable `ExotelTelephonyProvider` / `PlivoTelephonyProvider` with signed webhook verification.
4. **Encrypted Recordings:** Store call audio in private S3 buckets with short-lived pre-signed URLs for authorized admins.
5. **Mobile App:** Build a React Native / Flutter mobile app consuming the same FastAPI REST & WebSocket endpoints.
