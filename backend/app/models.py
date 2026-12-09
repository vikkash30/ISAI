from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import relationship
from .database import Base


def utcnow():
    return datetime.now(timezone.utc)


class TelephonyAccount(Base):
    """Singleton organization-wide telephony account for OK BOZ."""
    __tablename__ = "telephony_accounts"
    __table_args__ = (
        CheckConstraint("id = 1", name="ck_singleton_telephony_account"),
    )

    id = Column(Integer, primary_key=True, default=1)
    organization_name = Column(String(120), nullable=False, default="OK BOZ")
    provider_type = Column(String(40), nullable=False, default="simulated")
    inbound_virtual_number = Column(String(32), nullable=False, default="+91-80-4500-1000")
    outbound_virtual_number = Column(String(32), nullable=False, default="+91-80-4500-2000")
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class Branch(Base):
    __tablename__ = "branches"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    code = Column(String(16), unique=True, nullable=False, index=True)
    city = Column(String(80), nullable=False)
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    users = relationship("User", back_populates="branch")
    leads = relationship("Lead", back_populates="branch")


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    email = Column(String(160), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(32), nullable=False, index=True)  # super_admin, branch_admin, team_leader, employee
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=True, index=True)
    team_leader_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    extension = Column(String(24), unique=True, nullable=False, index=True)
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    branch = relationship("Branch", back_populates="users")
    assigned_leads = relationship("Lead", back_populates="assigned_to", foreign_keys="Lead.assigned_to_id")


class Lead(Base):
    __tablename__ = "leads"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(140), nullable=False)
    phone = Column(String(32), nullable=False, index=True)
    email = Column(String(160), nullable=True)
    company = Column(String(140), nullable=True)
    source = Column(String(64), nullable=False, default="Manual")
    status = Column(String(32), nullable=False, default="New", index=True)
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=False, index=True)
    assigned_to_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    branch = relationship("Branch", back_populates="leads")
    assigned_to = relationship("User", back_populates="assigned_leads", foreign_keys=[assigned_to_id])
    calls = relationship("CallLog", back_populates="lead", cascade="all, delete-orphan")
    followups = relationship("FollowUp", back_populates="lead", cascade="all, delete-orphan")
    interactions = relationship("InteractionHistory", back_populates="lead", cascade="all, delete-orphan")


class CallLog(Base):
    __tablename__ = "call_logs"

    id = Column(Integer, primary_key=True, index=True)
    telephony_account_id = Column(Integer, ForeignKey("telephony_accounts.id"), nullable=False, default=1)
    lead_id = Column(Integer, ForeignKey("leads.id"), nullable=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=False, index=True)
    direction = Column(String(16), nullable=False)  # outbound | inbound
    virtual_number_used = Column(String(32), nullable=False)
    extension_used = Column(String(24), nullable=False)
    caller_number = Column(String(32), nullable=True)
    callee_number = Column(String(32), nullable=True)
    status = Column(String(32), nullable=False, default="Initiating")
    duration_seconds = Column(Integer, nullable=False, default=0)
    outcome = Column(String(64), nullable=True)
    notes = Column(Text, nullable=True)
    recording_url = Column(String(255), nullable=True)
    started_at = Column(DateTime(timezone=True), default=utcnow)
    ended_at = Column(DateTime(timezone=True), nullable=True)

    lead = relationship("Lead", back_populates="calls")
    user = relationship("User")
    branch = relationship("Branch")


class FollowUp(Base):
    __tablename__ = "follow_ups"

    id = Column(Integer, primary_key=True, index=True)
    lead_id = Column(Integer, ForeignKey("leads.id"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=False, index=True)
    due_at = Column(DateTime(timezone=True), nullable=False, index=True)
    note = Column(Text, nullable=True)
    is_completed = Column(Boolean, nullable=False, default=False)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    lead = relationship("Lead", back_populates="followups")
    user = relationship("User")


class InteractionHistory(Base):
    __tablename__ = "interaction_history"

    id = Column(Integer, primary_key=True, index=True)
    lead_id = Column(Integer, ForeignKey("leads.id"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=False, index=True)
    event_type = Column(String(48), nullable=False)
    summary = Column(String(255), nullable=False)
    details = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    lead = relationship("Lead", back_populates="interactions")
    user = relationship("User")
