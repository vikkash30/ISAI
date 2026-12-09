import os
import sys
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.dirname(__file__))

from app.main import app


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def login(client: TestClient, email: str, password: str = "Demo@123") -> dict:
    resp = client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    data = resp.json()
    return {"Authorization": f"Bearer {data['access_token']}"}, data["user"]


def test_single_centralized_telephony_account(client: TestClient):
    headers, _ = login(client, "superadmin@okboz.com")
    resp = client.get("/api/telephony/account", headers=headers)
    assert resp.status_code == 200
    acct = resp.json()
    assert acct["id"] == 1
    assert acct["organization_name"] == "OK BOZ"
    assert acct["inbound_virtual_number"] == "+91-80-4500-1000"
    assert acct["outbound_virtual_number"] == "+91-80-4500-2000"


def test_recording_access_rbac_403(client: TestClient):
    # Super admin can see calls and access recording
    sa_headers, _ = login(client, "superadmin@okboz.com")
    calls_resp = client.get("/api/calls", headers=sa_headers)
    assert calls_resp.status_code == 200
    calls = calls_resp.json()
    assert len(calls) > 0
    call_id = calls[0]["id"]
    assert calls[0]["recording_url"] is not None

    rec_sa = client.get(f"/api/calls/{call_id}/recording", headers=sa_headers)
    assert rec_sa.status_code == 200

    # Employee MUST get 403 on recording endpoint and recording_url stripped
    emp_headers, _ = login(client, "emp1.cbe@okboz.com")
    emp_calls = client.get("/api/calls", headers=emp_headers).json()
    for c in emp_calls:
        assert c["recording_url"] is None
    rec_emp = client.get(f"/api/calls/{call_id}/recording", headers=emp_headers)
    assert rec_emp.status_code == 403

    # Team Leader MUST get 403 on recording endpoint and recording_url stripped
    tl_headers, _ = login(client, "tl.cbe@okboz.com")
    tl_calls = client.get("/api/calls", headers=tl_headers).json()
    for c in tl_calls:
        assert c["recording_url"] is None
    rec_tl = client.get(f"/api/calls/{call_id}/recording", headers=tl_headers)
    assert rec_tl.status_code == 403


def test_cross_branch_isolation_403(client: TestClient):
    cbe_headers, cbe_user = login(client, "admin.cbe@okboz.com")
    chn_headers, chn_user = login(client, "admin.chn@okboz.com")

    # Get a Chennai lead
    chn_leads = client.get("/api/leads", headers=chn_headers).json()
    assert len(chn_leads) > 0
    chn_lead_id = chn_leads[0]["id"]

    # Coimbatore Branch Admin trying to access Chennai lead -> 403
    resp = client.get(f"/api/leads/{chn_lead_id}", headers=cbe_headers)
    assert resp.status_code == 403

    # Coimbatore Branch Admin trying to filter leads by Chennai branch_id -> 403
    resp2 = client.get(f"/api/leads?branch_id={chn_user['branch_id']}", headers=cbe_headers)
    assert resp2.status_code == 403


def test_full_telecalling_lifecycle(client: TestClient):
    cbe_headers, cbe_admin = login(client, "admin.cbe@okboz.com")
    emp_headers, emp_user = login(client, "emp1.cbe@okboz.com")

    # 1. Create lead
    create_resp = client.post(
        "/api/leads",
        headers=cbe_headers,
        json={
            "name": "Lifecycle Test Corp",
            "phone": "+91-98422-99999",
            "company": "Lifecycle Corp",
            "source": "Manual",
            "branch_id": cbe_admin["branch_id"],
        },
    )
    assert create_resp.status_code == 201
    lead_id = create_resp.json()["id"]

    # 2. Assign lead to EXT-101
    assign_resp = client.post(
        f"/api/leads/{lead_id}/assign",
        headers=cbe_headers,
        json={"assigned_to_id": emp_user["id"]},
    )
    assert assign_resp.status_code == 200

    # 3. Employee starts simulated outbound call
    call_resp = client.post(
        "/api/calls/start",
        headers=emp_headers,
        json={"lead_id": lead_id, "direction": "outbound"},
    )
    assert call_resp.status_code == 200
    call_data = call_resp.json()
    assert call_data["virtual_number_used"] == "+91-80-4500-2000"
    assert call_data["extension_used"] == emp_user["extension"]
    call_id = call_data["id"]

    # 4. Complete mandatory disposition + schedule follow-up
    due_at = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()
    disp_resp = client.post(
        f"/api/calls/{call_id}/disposition",
        headers=emp_headers,
        json={
            "status": "Completed",
            "duration_seconds": 145,
            "outcome": "Callback Requested",
            "lead_status": "Follow-Up",
            "notes": "Requested pricing sheet tomorrow.",
            "followup_due_at": due_at,
            "followup_note": "Send pricing sheet",
        },
    )
    assert disp_resp.status_code == 200

    # 5. Verify lead detail, follow-up, and reports updated
    detail = client.get(f"/api/leads/{lead_id}", headers=emp_headers).json()
    assert detail["status"] == "Follow-Up"
    assert len(detail["followups"]) == 1

    reports = client.get("/api/reports/summary", headers=emp_headers).json()
    assert reports["kpis"]["total_leads"] >= 1
    assert reports["kpis"]["outbound_calls"] >= 1
