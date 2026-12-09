from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    email: str
    password: str


class UserOut(BaseModel):
    id: int
    name: str
    email: str
    role: str
    branch_id: Optional[int] = None
    branch_name: Optional[str] = None
    branch_code: Optional[str] = None
    team_leader_id: Optional[int] = None
    extension: str
    is_active: bool

    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class TelephonyAccountOut(BaseModel):
    id: int
    organization_name: str
    provider_type: str
    inbound_virtual_number: str
    outbound_virtual_number: str
    is_active: bool

    class Config:
        from_attributes = True


class TelephonyAccountUpdate(BaseModel):
    organization_name: Optional[str] = None
    provider_type: Optional[str] = None
    inbound_virtual_number: Optional[str] = None
    outbound_virtual_number: Optional[str] = None


class BranchCreate(BaseModel):
    name: str
    code: str = Field(..., min_length=2, max_length=16)
    city: str


class BranchOut(BaseModel):
    id: int
    name: str
    code: str
    city: str
    is_active: bool
    employee_count: int = 0
    lead_count: int = 0

    class Config:
        from_attributes = True


class EmployeeCreate(BaseModel):
    name: str
    email: str
    password: str = "Demo@123"
    role: str = "employee"
    branch_id: int
    team_leader_id: Optional[int] = None
    extension: str


class LeadCreate(BaseModel):
    name: str
    phone: str
    email: Optional[str] = None
    company: Optional[str] = None
    source: str = "Manual"
    status: str = "New"
    branch_id: Optional[int] = None
    assigned_to_id: Optional[int] = None
    notes: Optional[str] = None


class LeadUpdate(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    company: Optional[str] = None
    status: Optional[str] = None
    notes: Optional[str] = None


class LeadAssignRequest(BaseModel):
    assigned_to_id: int


class BulkAssignRequest(BaseModel):
    lead_ids: List[int]
    assigned_to_id: int


class CallStartRequest(BaseModel):
    lead_id: Optional[int] = None
    phone_number: Optional[str] = None
    direction: str = "outbound"  # outbound | inbound


class CallDispositionRequest(BaseModel):
    status: str = "Completed"
    duration_seconds: int = 0
    outcome: str
    lead_status: str
    notes: Optional[str] = None
    followup_due_at: Optional[datetime] = None
    followup_note: Optional[str] = None
