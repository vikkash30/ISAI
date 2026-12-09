import csv
import io
import math
import struct
import wave
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import List, Optional

import openpyxl
from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from sqlalchemy.orm import Session

from .auth import (
    assert_branch_access,
    create_access_token,
    get_current_user,
    hash_password,
    require_roles,
    verify_password,
)
from .database import Base, SessionLocal, engine, get_db
from .models import (
    Branch,
    CallLog,
    FollowUp,
    InteractionHistory,
    Lead,
    TelephonyAccount,
    User,
)
from .schemas import (
    BranchCreate,
    BranchOut,
    BulkAssignRequest,
    CallDispositionRequest,
    CallStartRequest,
    EmployeeCreate,
    LeadAssignRequest,
    LeadCreate,
    LeadUpdate,
    LoginRequest,
    TelephonyAccountOut,
    TelephonyAccountUpdate,
    TokenResponse,
    UserOut,
)
from .seed import seed_database
from .telephony import get_telephony_provider


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="MY CONNECT — OK BOZ Centralized Telecalling ERP & CRM",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _user_to_out(user: User, db: Session) -> UserOut:
    branch = db.query(Branch).filter(Branch.id == user.branch_id).first() if user.branch_id else None
    return UserOut(
        id=user.id,
        name=user.name,
        email=user.email,
        role=user.role,
        branch_id=user.branch_id,
        branch_name=branch.name if branch else "All Branches (HQ)",
        branch_code=branch.code if branch else "ORG",
        team_leader_id=user.team_leader_id,
        extension=user.extension,
        is_active=user.is_active,
    )


def _serialize_call(call: CallLog, current_user: User) -> dict:
    can_view_recording = current_user.role in ("super_admin", "branch_admin")
    return {
        "id": call.id,
        "telephony_account_id": call.telephony_account_id,
        "lead_id": call.lead_id,
        "lead_name": call.lead.name if call.lead else None,
        "user_id": call.user_id,
        "agent_name": call.user.name if call.user else None,
        "branch_id": call.branch_id,
        "direction": call.direction,
        "virtual_number_used": call.virtual_number_used,
        "extension_used": call.extension_used,
        "caller_number": call.caller_number,
        "callee_number": call.callee_number,
        "status": call.status,
        "duration_seconds": call.duration_seconds,
        "outcome": call.outcome,
        "notes": call.notes,
        "recording_url": call.recording_url if can_view_recording else None,
        "started_at": call.started_at.isoformat() if call.started_at else None,
        "ended_at": call.ended_at.isoformat() if call.ended_at else None,
    }


def _assert_lead_access(current_user: User, lead: Lead):
    assert_branch_access(current_user, lead.branch_id)
    if current_user.role == "employee" and lead.assigned_to_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Employees can only access leads assigned to them",
        )


@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "MY CONNECT API"}


# ---------------------------------------------------------------------------
# Auth
# ---------------------------------------------------------------------------
@app.post("/api/auth/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.strip().lower()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is inactive")
    token = create_access_token(user)
    return TokenResponse(access_token=token, user=_user_to_out(user, db))


@app.get("/api/auth/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _user_to_out(current_user, db)


# ---------------------------------------------------------------------------
# Centralized Telephony Account (Singleton)
# ---------------------------------------------------------------------------
@app.get("/api/telephony/account", response_model=TelephonyAccountOut)
def get_telephony_account(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    account = db.query(TelephonyAccount).filter(TelephonyAccount.id == 1).first()
    if not account:
        raise HTTPException(status_code=404, detail="Central telephony account not configured")
    return account


@app.put("/api/telephony/account", response_model=TelephonyAccountOut)
def update_telephony_account(
    payload: TelephonyAccountUpdate,
    current_user: User = Depends(require_roles("super_admin")),
    db: Session = Depends(get_db),
):
    account = db.query(TelephonyAccount).filter(TelephonyAccount.id == 1).first()
    if not account:
        raise HTTPException(status_code=404, detail="Central telephony account not configured")
    if payload.organization_name is not None:
        account.organization_name = payload.organization_name
    if payload.provider_type is not None:
        account.provider_type = payload.provider_type
    if payload.inbound_virtual_number is not None:
        account.inbound_virtual_number = payload.inbound_virtual_number
    if payload.outbound_virtual_number is not None:
        account.outbound_virtual_number = payload.outbound_virtual_number
    db.commit()
    db.refresh(account)
    return account


# ---------------------------------------------------------------------------
# Branches & Employees
# ---------------------------------------------------------------------------
@app.get("/api/branches", response_model=List[BranchOut])
def list_branches(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Branch)
    if current_user.role != "super_admin":
        query = query.filter(Branch.id == current_user.branch_id)
    branches = query.order_by(Branch.id).all()
    result = []
    for b in branches:
        emp_count = db.query(User).filter(User.branch_id == b.id).count()
        lead_count = db.query(Lead).filter(Lead.branch_id == b.id).count()
        result.append(
            BranchOut(
                id=b.id,
                name=b.name,
                code=b.code,
                city=b.city,
                is_active=b.is_active,
                employee_count=emp_count,
                lead_count=lead_count,
            )
        )
    return result


@app.post("/api/branches", response_model=BranchOut, status_code=status.HTTP_201_CREATED)
def create_branch(
    payload: BranchCreate,
    current_user: User = Depends(require_roles("super_admin")),
    db: Session = Depends(get_db),
):
    code = payload.code.strip().upper()
    if db.query(Branch).filter(Branch.code == code).first():
        raise HTTPException(status_code=400, detail=f"Branch code '{code}' already exists")
    branch = Branch(name=payload.name.strip(), code=code, city=payload.city.strip(), is_active=True)
    db.add(branch)
    db.commit()
    db.refresh(branch)
    return BranchOut(
        id=branch.id,
        name=branch.name,
        code=branch.code,
        city=branch.city,
        is_active=branch.is_active,
        employee_count=0,
        lead_count=0,
    )


@app.get("/api/employees", response_model=List[UserOut])
def list_employees(
    branch_id: Optional[int] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(User)
    if current_user.role == "super_admin":
        if branch_id:
            query = query.filter(User.branch_id == branch_id)
    elif current_user.role in ("branch_admin", "team_leader"):
        if branch_id and branch_id != current_user.branch_id:
            raise HTTPException(status_code=403, detail="Cross-branch access denied")
        query = query.filter(User.branch_id == current_user.branch_id)
    else:
        query = query.filter(User.id == current_user.id)

    users = query.order_by(User.id).all()
    return [_user_to_out(u, db) for u in users]


@app.post("/api/employees", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_employee(
    payload: EmployeeCreate,
    current_user: User = Depends(require_roles("super_admin", "branch_admin")),
    db: Session = Depends(get_db),
):
    if current_user.role == "branch_admin":
        if payload.branch_id != current_user.branch_id:
            raise HTTPException(status_code=403, detail="Branch Admin can only create users in their own branch")
        if payload.role == "super_admin":
            raise HTTPException(status_code=403, detail="Branch Admin cannot create Super Admin")

    ext = payload.extension.strip().upper()
    if db.query(User).filter(User.extension == ext).first():
        raise HTTPException(status_code=400, detail=f"Extension '{ext}' is already assigned")
    email = payload.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=400, detail=f"Email '{email}' already exists")

    user = User(
        name=payload.name.strip(),
        email=email,
        password_hash=hash_password(payload.password),
        role=payload.role,
        branch_id=payload.branch_id,
        team_leader_id=payload.team_leader_id,
        extension=ext,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return _user_to_out(user, db)


# ---------------------------------------------------------------------------
# Leads, Import & Assignment
# ---------------------------------------------------------------------------
@app.get("/api/leads")
def list_leads(
    status_filter: Optional[str] = Query(None, alias="status"),
    branch_id: Optional[int] = None,
    assigned_to_id: Optional[int] = None,
    source: Optional[str] = None,
    search: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Lead)

    if current_user.role == "super_admin":
        if branch_id:
            query = query.filter(Lead.branch_id == branch_id)
    elif current_user.role in ("branch_admin", "team_leader"):
        if branch_id and branch_id != current_user.branch_id:
            raise HTTPException(status_code=403, detail="Cross-branch access denied")
        query = query.filter(Lead.branch_id == current_user.branch_id)
    else:
        if branch_id and branch_id != current_user.branch_id:
            raise HTTPException(status_code=403, detail="Cross-branch access denied")
        query = query.filter(Lead.assigned_to_id == current_user.id)

    if status_filter and status_filter != "All":
        query = query.filter(Lead.status == status_filter)
    if assigned_to_id:
        query = query.filter(Lead.assigned_to_id == assigned_to_id)
    if source and source != "All":
        query = query.filter(Lead.source == source)
    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            (Lead.name.ilike(term)) | (Lead.phone.ilike(term)) | (Lead.company.ilike(term))
        )

    leads = query.order_by(Lead.updated_at.desc(), Lead.id.desc()).all()
    result = []
    for l in leads:
        result.append(
            {
                "id": l.id,
                "name": l.name,
                "phone": l.phone,
                "email": l.email,
                "company": l.company,
                "source": l.source,
                "status": l.status,
                "branch_id": l.branch_id,
                "branch_code": l.branch.code if l.branch else None,
                "branch_name": l.branch.name if l.branch else None,
                "assigned_to_id": l.assigned_to_id,
                "assigned_to_name": l.assigned_to.name if l.assigned_to else "Unassigned",
                "assigned_to_extension": l.assigned_to.extension if l.assigned_to else None,
                "notes": l.notes,
                "created_at": l.created_at.isoformat() if l.created_at else None,
                "updated_at": l.updated_at.isoformat() if l.updated_at else None,
            }
        )
    return result


@app.post("/api/leads", status_code=status.HTTP_201_CREATED)
def create_lead(
    payload: LeadCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    target_branch_id = payload.branch_id or current_user.branch_id
    if not target_branch_id:
        raise HTTPException(status_code=400, detail="branch_id is required")

    assert_branch_access(current_user, target_branch_id)

    assigned_id = payload.assigned_to_id
    if current_user.role == "employee":
        assigned_id = current_user.id

    lead = Lead(
        name=payload.name.strip(),
        phone=payload.phone.strip(),
        email=payload.email,
        company=payload.company,
        source=payload.source,
        status=payload.status,
        branch_id=target_branch_id,
        assigned_to_id=assigned_id,
        notes=payload.notes,
    )
    db.add(lead)
    db.commit()
    db.refresh(lead)

    db.add(
        InteractionHistory(
            lead_id=lead.id,
            user_id=current_user.id,
            branch_id=lead.branch_id,
            event_type="created",
            summary=f"Lead created by {current_user.name}",
            details=f"Source: {lead.source}, Status: {lead.status}",
        )
    )
    db.commit()
    return {"id": lead.id, "name": lead.name, "status": lead.status, "branch_id": lead.branch_id}


@app.get("/api/leads/{lead_id}")
def get_lead_detail(
    lead_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    lead = db.query(Lead).filter(Lead.id == lead_id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    _assert_lead_access(current_user, lead)

    interactions = (
        db.query(InteractionHistory)
        .filter(InteractionHistory.lead_id == lead.id)
        .order_by(InteractionHistory.created_at.desc())
        .all()
    )
    calls = (
        db.query(CallLog)
        .filter(CallLog.lead_id == lead.id)
        .order_by(CallLog.started_at.desc())
        .all()
    )
    followups = (
        db.query(FollowUp)
        .filter(FollowUp.lead_id == lead.id)
        .order_by(FollowUp.due_at.asc())
        .all()
    )

    return {
        "id": lead.id,
        "name": lead.name,
        "phone": lead.phone,
        "email": lead.email,
        "company": lead.company,
        "source": lead.source,
        "status": lead.status,
        "branch_id": lead.branch_id,
        "branch_name": lead.branch.name if lead.branch else None,
        "assigned_to_id": lead.assigned_to_id,
        "assigned_to_name": lead.assigned_to.name if lead.assigned_to else "Unassigned",
        "assigned_to_extension": lead.assigned_to.extension if lead.assigned_to else None,
        "notes": lead.notes,
        "interactions": [
            {
                "id": i.id,
                "event_type": i.event_type,
                "summary": i.summary,
                "details": i.details,
                "user_name": i.user.name if i.user else "System",
                "created_at": i.created_at.isoformat() if i.created_at else None,
            }
            for i in interactions
        ],
        "calls": [_serialize_call(c, current_user) for c in calls],
        "followups": [
            {
                "id": f.id,
                "due_at": f.due_at.isoformat() if f.due_at else None,
                "note": f.note,
                "is_completed": f.is_completed,
            }
            for f in followups
        ],
    }


@app.patch("/api/leads/{lead_id}")
def update_lead(
    lead_id: int,
    payload: LeadUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    lead = db.query(Lead).filter(Lead.id == lead_id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    _assert_lead_access(current_user, lead)

    if payload.name is not None:
        lead.name = payload.name
    if payload.phone is not None:
        lead.phone = payload.phone
    if payload.email is not None:
        lead.email = payload.email
    if payload.company is not None:
        lead.company = payload.company
    if payload.status is not None and payload.status != lead.status:
        old_status = lead.status
        lead.status = payload.status
        db.add(
            InteractionHistory(
                lead_id=lead.id,
                user_id=current_user.id,
                branch_id=lead.branch_id,
                event_type="status_change",
                summary=f"Status changed from {old_status} to {payload.status}",
            )
        )
    if payload.notes is not None:
        lead.notes = payload.notes

    db.commit()
    return {"status": "updated", "lead_id": lead.id}


@app.post("/api/leads/{lead_id}/assign")
def assign_lead(
    lead_id: int,
    payload: LeadAssignRequest,
    current_user: User = Depends(require_roles("super_admin", "branch_admin", "team_leader")),
    db: Session = Depends(get_db),
):
    lead = db.query(Lead).filter(Lead.id == lead_id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    assert_branch_access(current_user, lead.branch_id)

    assignee = db.query(User).filter(User.id == payload.assigned_to_id).first()
    if not assignee:
        raise HTTPException(status_code=404, detail="Assignee not found")
    if assignee.branch_id != lead.branch_id:
        raise HTTPException(status_code=400, detail="Cannot assign lead to user in a different branch")

    lead.assigned_to_id = assignee.id
    db.add(
        InteractionHistory(
            lead_id=lead.id,
            user_id=current_user.id,
            branch_id=lead.branch_id,
            event_type="assigned",
            summary=f"Assigned to {assignee.name} ({assignee.extension})",
            details=f"Assigned by {current_user.name}",
        )
    )
    db.commit()
    return {"status": "assigned", "lead_id": lead.id, "assigned_to_id": assignee.id}


@app.post("/api/leads/bulk-assign")
def bulk_assign_leads(
    payload: BulkAssignRequest,
    current_user: User = Depends(require_roles("super_admin", "branch_admin", "team_leader")),
    db: Session = Depends(get_db),
):
    assignee = db.query(User).filter(User.id == payload.assigned_to_id).first()
    if not assignee:
        raise HTTPException(status_code=404, detail="Assignee not found")

    updated = 0
    for lid in payload.lead_ids:
        lead = db.query(Lead).filter(Lead.id == lid).first()
        if not lead:
            continue
        assert_branch_access(current_user, lead.branch_id)
        if assignee.branch_id != lead.branch_id:
            continue
        lead.assigned_to_id = assignee.id
        db.add(
            InteractionHistory(
                lead_id=lead.id,
                user_id=current_user.id,
                branch_id=lead.branch_id,
                event_type="reassigned",
                summary=f"Bulk assigned to {assignee.name} ({assignee.extension})",
            )
        )
        updated += 1
    db.commit()
    return {"updated_count": updated}


@app.post("/api/leads/import")
async def import_leads(
    file: UploadFile = File(...),
    branch_id: Optional[int] = Form(None),
    assignment_mode: str = Form("unassigned"),
    assigned_to_id: Optional[int] = Form(None),
    current_user: User = Depends(require_roles("super_admin", "branch_admin", "team_leader")),
    db: Session = Depends(get_db),
):
    target_branch_id = branch_id or current_user.branch_id
    if not target_branch_id:
        raise HTTPException(status_code=400, detail="branch_id is required for import")
    assert_branch_access(current_user, target_branch_id)

    content = await file.read()
    filename = (file.filename or "").lower()
    rows = []

    if filename.endswith(".csv"):
        text = content.decode("utf-8-sig")
        reader = csv.DictReader(io.StringIO(text))
        rows = list(reader)
    elif filename.endswith(".xlsx"):
        wb = openpyxl.load_workbook(io.BytesIO(content), read_only=True)
        ws = wb.active
        data = list(ws.iter_rows(values_only=True))
        if data:
            headers = [str(h).strip() if h is not None else "" for h in data[0]]
            for r in data[1:]:
                rows.append({headers[i]: r[i] for i in range(min(len(headers), len(r)))})
    else:
        raise HTTPException(status_code=400, detail="Only .csv and .xlsx files are supported")

    branch_employees = (
        db.query(User)
        .filter(User.branch_id == target_branch_id, User.role == "employee", User.is_active == True)
        .all()
    )

    imported_count = 0
    skipped_count = 0
    errors = []

    for idx, row in enumerate(rows, start=1):
        norm = {str(k).strip().lower(): (str(v).strip() if v is not None else "") for k, v in row.items() if k}
        name = norm.get("name") or norm.get("lead name") or ""
        phone = norm.get("phone") or norm.get("mobile") or ""
        if not name or not phone:
            skipped_count += 1
            errors.append(f"Row {idx}: missing name or phone")
            continue

        emp_id = None
        if assignment_mode == "specific" and assigned_to_id:
            emp_id = assigned_to_id
        elif assignment_mode == "round_robin" and branch_employees:
            emp_id = branch_employees[imported_count % len(branch_employees)].id

        lead = Lead(
            name=name,
            phone=phone,
            email=norm.get("email") or None,
            company=norm.get("company") or None,
            source=norm.get("source") or "CSV Import",
            status="New",
            branch_id=target_branch_id,
            assigned_to_id=emp_id,
            notes=norm.get("notes") or f"Imported from {file.filename}",
        )
        db.add(lead)
        db.flush()
        db.add(
            InteractionHistory(
                lead_id=lead.id,
                user_id=current_user.id,
                branch_id=target_branch_id,
                event_type="imported",
                summary=f"Imported via {file.filename} by {current_user.name}",
            )
        )
        imported_count += 1

    db.commit()
    return {
        "imported_count": imported_count,
        "skipped_count": skipped_count,
        "errors": errors[:10],
    }


# ---------------------------------------------------------------------------
# Simulated Telephony & Call Logs
# ---------------------------------------------------------------------------
@app.post("/api/calls/start")
def start_call(
    payload: CallStartRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    account = db.query(TelephonyAccount).filter(TelephonyAccount.id == 1).first()
    if not account:
        raise HTTPException(status_code=500, detail="Central telephony account missing")

    lead = None
    if payload.lead_id:
        lead = db.query(Lead).filter(Lead.id == payload.lead_id).first()
        if not lead:
            raise HTTPException(status_code=404, detail="Lead not found")
        _assert_lead_access(current_user, lead)
    elif payload.phone_number and payload.direction == "inbound":
        lead = db.query(Lead).filter(Lead.phone == payload.phone_number.strip()).first()

    target_branch_id = lead.branch_id if lead else (current_user.branch_id or 1)
    phone = lead.phone if lead else (payload.phone_number or "+91-98422-11001")

    provider = get_telephony_provider(account.provider_type)
    if payload.direction == "inbound":
        sim = provider.route_inbound_call(account, phone, current_user.extension)
        caller_num = phone
        callee_num = account.inbound_virtual_number
    else:
        sim = provider.initiate_outbound_call(account, current_user.extension, phone)
        caller_num = account.outbound_virtual_number
        callee_num = phone

    call = CallLog(
        telephony_account_id=account.id,
        lead_id=lead.id if lead else None,
        user_id=current_user.id,
        branch_id=target_branch_id,
        direction=sim.direction,
        virtual_number_used=sim.virtual_number_used,
        extension_used=sim.extension_used,
        caller_number=caller_num,
        callee_number=callee_num,
        status=sim.status,
        recording_url=sim.recording_url,
    )
    db.add(call)
    db.commit()
    db.refresh(call)

    return _serialize_call(call, current_user)


@app.post("/api/calls/{call_id}/disposition")
def complete_call_disposition(
    call_id: int,
    payload: CallDispositionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    call = db.query(CallLog).filter(CallLog.id == call_id).first()
    if not call:
        raise HTTPException(status_code=404, detail="Call log not found")
    assert_branch_access(current_user, call.branch_id)
    if current_user.role == "employee" and call.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to dispose this call")

    call.status = payload.status
    call.duration_seconds = max(0, payload.duration_seconds)
    call.outcome = payload.outcome
    call.notes = payload.notes
    call.ended_at = datetime.now(timezone.utc)

    if call.lead_id:
        lead = db.query(Lead).filter(Lead.id == call.lead_id).first()
        if lead:
            lead.status = payload.lead_status
            db.add(
                InteractionHistory(
                    lead_id=lead.id,
                    user_id=current_user.id,
                    branch_id=lead.branch_id,
                    event_type="disposition",
                    summary=f"{call.direction.title()} call ({call.duration_seconds}s) — {payload.outcome}",
                    details=f"Lead status -> {payload.lead_status}. Notes: {payload.notes or 'None'}",
                )
            )
            if payload.followup_due_at:
                fu = FollowUp(
                    lead_id=lead.id,
                    user_id=current_user.id,
                    branch_id=lead.branch_id,
                    due_at=payload.followup_due_at,
                    note=payload.followup_note or f"Follow-up after {payload.outcome}",
                )
                db.add(fu)
                db.add(
                    InteractionHistory(
                        lead_id=lead.id,
                        user_id=current_user.id,
                        branch_id=lead.branch_id,
                        event_type="followup_scheduled",
                        summary=f"Follow-up scheduled for {payload.followup_due_at.strftime('%Y-%m-%d %H:%M')}",
                        details=payload.followup_note,
                    )
                )

    db.commit()
    db.refresh(call)
    return _serialize_call(call, current_user)


@app.get("/api/calls")
def list_calls(
    branch_id: Optional[int] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(CallLog)
    if current_user.role == "super_admin":
        if branch_id:
            query = query.filter(CallLog.branch_id == branch_id)
    elif current_user.role in ("branch_admin", "team_leader"):
        if branch_id and branch_id != current_user.branch_id:
            raise HTTPException(status_code=403, detail="Cross-branch access denied")
        query = query.filter(CallLog.branch_id == current_user.branch_id)
    else:
        query = query.filter(CallLog.user_id == current_user.id)

    calls = query.order_by(CallLog.started_at.desc()).limit(100).all()
    return [_serialize_call(c, current_user) for c in calls]


@app.get("/api/calls/simulated-audio")
def get_simulated_audio_wav(
    ext: str = "EXT-101",
    dir: str = "outbound",
):
    """Generates a lightweight 1.5-second synthetic WAV tone for authorized demo playback."""
    sample_rate = 8000
    duration = 1.5
    freq = 440.0 if dir == "outbound" else 523.25
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        frames = bytearray()
        for i in range(int(sample_rate * duration)):
            val = int(12000 * math.sin(2.0 * math.pi * freq * i / sample_rate))
            frames.extend(struct.pack("<h", val))
        wf.writeframes(bytes(frames))
    return Response(content=buf.getvalue(), media_type="audio/wav")


@app.get("/api/calls/{call_id}/recording")
def get_call_recording(
    call_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """CRITICAL SECURITY GUARD: Only Super Admin and Branch Admin (own branch) may access recordings."""
    if current_user.role not in ("super_admin", "branch_admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Call recordings are restricted to Super Admin and Branch Admin roles",
        )
    call = db.query(CallLog).filter(CallLog.id == call_id).first()
    if not call:
        raise HTTPException(status_code=404, detail="Call log not found")
    assert_branch_access(current_user, call.branch_id)
    return {
        "call_id": call.id,
        "recording_url": call.recording_url,
        "badge": "Simulated Demo Recording — Not Real Audio",
        "extension_used": call.extension_used,
        "virtual_number_used": call.virtual_number_used,
    }


# ---------------------------------------------------------------------------
# Follow-Ups
# ---------------------------------------------------------------------------
@app.get("/api/followups")
def list_followups(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(FollowUp)
    if current_user.role == "super_admin":
        pass
    elif current_user.role in ("branch_admin", "team_leader"):
        query = query.filter(FollowUp.branch_id == current_user.branch_id)
    else:
        query = query.filter(FollowUp.user_id == current_user.id)

    items = query.order_by(FollowUp.is_completed.asc(), FollowUp.due_at.asc()).all()
    return [
        {
            "id": f.id,
            "lead_id": f.lead_id,
            "lead_name": f.lead.name if f.lead else None,
            "lead_phone": f.lead.phone if f.lead else None,
            "user_id": f.user_id,
            "agent_name": f.user.name if f.user else None,
            "branch_id": f.branch_id,
            "due_at": f.due_at.isoformat() if f.due_at else None,
            "note": f.note,
            "is_completed": f.is_completed,
        }
        for f in items
    ]


@app.post("/api/followups/{followup_id}/complete")
def complete_followup(
    followup_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    fu = db.query(FollowUp).filter(FollowUp.id == followup_id).first()
    if not fu:
        raise HTTPException(status_code=404, detail="Follow-up not found")
    assert_branch_access(current_user, fu.branch_id)
    if current_user.role == "employee" and fu.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Cannot complete another agent's follow-up")

    fu.is_completed = True
    fu.completed_at = datetime.now(timezone.utc)
    db.add(
        InteractionHistory(
            lead_id=fu.lead_id,
            user_id=current_user.id,
            branch_id=fu.branch_id,
            event_type="followup_completed",
            summary=f"Follow-up completed by {current_user.name}",
            details=fu.note,
        )
    )
    db.commit()
    return {"status": "completed", "id": fu.id}


# ---------------------------------------------------------------------------
# Performance Reports
# ---------------------------------------------------------------------------
@app.get("/api/reports/summary")
def get_reports_summary(
    branch_id: Optional[int] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    lead_q = db.query(Lead)
    call_q = db.query(CallLog)
    fu_q = db.query(FollowUp).filter(FollowUp.is_completed == False)

    if current_user.role == "super_admin":
        if branch_id:
            lead_q = lead_q.filter(Lead.branch_id == branch_id)
            call_q = call_q.filter(CallLog.branch_id == branch_id)
            fu_q = fu_q.filter(FollowUp.branch_id == branch_id)
    elif current_user.role in ("branch_admin", "team_leader"):
        if branch_id and branch_id != current_user.branch_id:
            raise HTTPException(status_code=403, detail="Cross-branch access denied")
        lead_q = lead_q.filter(Lead.branch_id == current_user.branch_id)
        call_q = call_q.filter(CallLog.branch_id == current_user.branch_id)
        fu_q = fu_q.filter(FollowUp.branch_id == current_user.branch_id)
    else:
        lead_q = lead_q.filter(Lead.assigned_to_id == current_user.id)
        call_q = call_q.filter(CallLog.user_id == current_user.id)
        fu_q = fu_q.filter(FollowUp.user_id == current_user.id)

    leads = lead_q.all()
    calls = call_q.all()
    pending_followups = fu_q.count()

    total_leads = len(leads)
    converted = sum(1 for l in leads if l.status == "Converted")
    contacted = sum(1 for l in leads if l.status != "New")
    inbound_calls = sum(1 for c in calls if c.direction == "inbound")
    outbound_calls = sum(1 for c in calls if c.direction == "outbound")
    avg_duration = round(sum(c.duration_seconds for c in calls) / len(calls), 1) if calls else 0

    # Funnel
    statuses = ["New", "Contacted", "Interested", "Follow-Up", "Converted", "Lost"]
    funnel = [{"stage": s, "count": sum(1 for l in leads if l.status == s)} for s in statuses]

    # Branch comparison (Super Admin sees all branches; others see own)
    branches = db.query(Branch).all() if current_user.role == "super_admin" else db.query(Branch).filter(Branch.id == current_user.branch_id).all()
    branch_comparison = []
    for b in branches:
        b_leads = [l for l in leads if l.branch_id == b.id] if not branch_id or branch_id == b.id else []
        b_calls = [c for c in calls if c.branch_id == b.id] if not branch_id or branch_id == b.id else []
        branch_comparison.append(
            {
                "branch": b.code,
                "name": b.name,
                "leads": len(b_leads),
                "converted": sum(1 for l in b_leads if l.status == "Converted"),
                "calls": len(b_calls),
            }
        )

    # Employee leaderboard
    emp_q = db.query(User).filter(User.role == "employee")
    if current_user.role != "super_admin":
        emp_q = emp_q.filter(User.branch_id == current_user.branch_id)
    elif branch_id:
        emp_q = emp_q.filter(User.branch_id == branch_id)
    if current_user.role == "employee":
        emp_q = emp_q.filter(User.id == current_user.id)

    leaderboard = []
    for emp in emp_q.all():
        e_leads = [l for l in leads if l.assigned_to_id == emp.id]
        e_calls = [c for c in calls if c.user_id == emp.id]
        e_conv = sum(1 for l in e_leads if l.status == "Converted")
        conv_rate = round((e_conv / len(e_leads)) * 100, 1) if e_leads else 0.0
        leaderboard.append(
            {
                "id": emp.id,
                "name": emp.name,
                "extension": emp.extension,
                "branch_code": emp.branch.code if emp.branch else None,
                "leads_assigned": len(e_leads),
                "calls_made": len(e_calls),
                "converted": e_conv,
                "conversion_rate": conv_rate,
            }
        )

    return {
        "kpis": {
            "total_leads": total_leads,
            "contact_rate": round((contacted / total_leads) * 100, 1) if total_leads else 0.0,
            "conversion_rate": round((converted / total_leads) * 100, 1) if total_leads else 0.0,
            "inbound_calls": inbound_calls,
            "outbound_calls": outbound_calls,
            "avg_duration_seconds": avg_duration,
            "pending_followups": pending_followups,
        },
        "funnel": funnel,
        "branch_comparison": branch_comparison,
        "leaderboard": sorted(leaderboard, key=lambda x: x["conversion_rate"], reverse=True),
    }
