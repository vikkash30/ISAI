from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session
from .auth import hash_password
from .models import (
    Branch,
    CallLog,
    FollowUp,
    InteractionHistory,
    Lead,
    TelephonyAccount,
    User,
)


def seed_database(db: Session) -> None:
    """Idempotently seed OK BOZ's centralized telephony account, branches, users, and leads."""
    # 1. Singleton Telephony Account
    account = db.query(TelephonyAccount).filter(TelephonyAccount.id == 1).first()
    if not account:
        account = TelephonyAccount(
            id=1,
            organization_name="OK BOZ",
            provider_type="simulated",
            inbound_virtual_number="+91-80-4500-1000",
            outbound_virtual_number="+91-80-4500-2000",
            is_active=True,
        )
        db.add(account)
        db.commit()

    # Check if branches already seeded
    if db.query(Branch).count() > 0:
        return

    # 2. Branches
    cbe = Branch(name="Coimbatore HQ", code="CBE", city="Coimbatore", is_active=True)
    chn = Branch(name="Chennai Branch", code="CHN", city="Chennai", is_active=True)
    blr = Branch(name="Bengaluru Branch", code="BLR", city="Bengaluru", is_active=True)
    db.add_all([cbe, chn, blr])
    db.commit()
    db.refresh(cbe)
    db.refresh(chn)
    db.refresh(blr)

    pw_hash = hash_password("Demo@123")

    # 3. Users
    super_admin = User(
        name="Arjun Menon",
        email="superadmin@okboz.com",
        password_hash=pw_hash,
        role="super_admin",
        branch_id=None,
        extension="EXT-100",
    )
    admin_cbe = User(
        name="Karthik Raja",
        email="admin.cbe@okboz.com",
        password_hash=pw_hash,
        role="branch_admin",
        branch_id=cbe.id,
        extension="EXT-200",
    )
    admin_chn = User(
        name="Divya Krishnan",
        email="admin.chn@okboz.com",
        password_hash=pw_hash,
        role="branch_admin",
        branch_id=chn.id,
        extension="EXT-300",
    )
    admin_blr = User(
        name="Rohan Deshmukh",
        email="admin.blr@okboz.com",
        password_hash=pw_hash,
        role="branch_admin",
        branch_id=blr.id,
        extension="EXT-400",
    )
    db.add_all([super_admin, admin_cbe, admin_chn, admin_blr])
    db.commit()

    tl_cbe = User(
        name="Suresh Babu",
        email="tl.cbe@okboz.com",
        password_hash=pw_hash,
        role="team_leader",
        branch_id=cbe.id,
        extension="EXT-201",
    )
    tl_chn = User(
        name="Meenakshi Sundaram",
        email="tl.chn@okboz.com",
        password_hash=pw_hash,
        role="team_leader",
        branch_id=chn.id,
        extension="EXT-301",
    )
    db.add_all([tl_cbe, tl_chn])
    db.commit()
    db.refresh(tl_cbe)
    db.refresh(tl_chn)

    employees = [
        User(name="Priya Nair", email="emp1.cbe@okboz.com", password_hash=pw_hash, role="employee", branch_id=cbe.id, team_leader_id=tl_cbe.id, extension="EXT-101"),
        User(name="Vikram Selvam", email="emp2.cbe@okboz.com", password_hash=pw_hash, role="employee", branch_id=cbe.id, team_leader_id=tl_cbe.id, extension="EXT-102"),
        User(name="Ananya Iyer", email="emp1.chn@okboz.com", password_hash=pw_hash, role="employee", branch_id=chn.id, team_leader_id=tl_chn.id, extension="EXT-103"),
        User(name="Deepak Kumar", email="emp2.chn@okboz.com", password_hash=pw_hash, role="employee", branch_id=chn.id, team_leader_id=tl_chn.id, extension="EXT-104"),
        User(name="Sneha Rao", email="emp1.blr@okboz.com", password_hash=pw_hash, role="employee", branch_id=blr.id, extension="EXT-105"),
        User(name="Nikhil Gowda", email="emp2.blr@okboz.com", password_hash=pw_hash, role="employee", branch_id=blr.id, extension="EXT-106"),
    ]
    db.add_all(employees)
    db.commit()
    for emp in employees:
        db.refresh(emp)

    # 4. 27 Realistic Leads across CBE, CHN, BLR
    now = datetime.now(timezone.utc)
    lead_specs = [
        # Coimbatore (10 leads)
        ("Ramesh Textiles", "+91-98422-11001", "ramesh@textilescbe.in", "Ramesh Textiles Pvt Ltd", "Website", "Interested", cbe.id, employees[0].id),
        ("Kovai Precision Tools", "+91-98422-11002", "procurement@kovaiprecision.com", "Kovai Precision", "Inbound Call", "Follow-Up", cbe.id, employees[0].id),
        ("Lakshmi Mills Corp", "+91-98422-11003", "ops@lakshmimills.in", "Lakshmi Mills", "Referral", "Converted", cbe.id, employees[0].id),
        ("Senthil Agro Foods", "+91-98422-11004", "senthil@agrofoods.in", "Senthil Agro", "CSV Import", "New", cbe.id, employees[0].id),
        ("PSG MedTech", "+91-98422-11005", "admin@psgmedtech.org", "PSG MedTech", "Website", "Contacted", cbe.id, employees[1].id),
        ("Pollachi Coconut Exports", "+91-98422-11006", "sales@pollachiexports.in", "Pollachi Exports", "LinkedIn", "Follow-Up", cbe.id, employees[1].id),
        ("Tirupur Knitwear Hub", "+91-98422-11007", "info@tirupurknit.com", "Tirupur Knitwear", "CSV Import", "New", cbe.id, employees[1].id),
        ("Avinashi Logistics", "+91-98422-11008", "fleet@avinashilogistics.in", "Avinashi Logistics", "Referral", "Converted", cbe.id, employees[1].id),
        ("Nilgiri Tea Estates", "+91-98422-11009", "manager@nilgiritea.in", "Nilgiri Tea", "Website", "Lost", cbe.id, employees[0].id),
        ("Coimbatore Smart Pumps", "+91-98422-11010", "hello@cbesmartpumps.com", "Smart Pumps", "Inbound Call", "New", cbe.id, None),
        # Chennai (9 leads)
        ("Marina Freight Systems", "+91-98400-22001", "dispatch@marinafreight.in", "Marina Freight", "Website", "Interested", chn.id, employees[2].id),
        ("OMR FinTech Labs", "+91-98400-22002", "founders@omrfintech.io", "OMR FinTech", "LinkedIn", "Converted", chn.id, employees[2].id),
        ("Guindy Auto Components", "+91-98400-22003", "purchase@guindyauto.com", "Guindy Auto", "CSV Import", "Follow-Up", chn.id, employees[2].id),
        ("Adyar Wellness Clinics", "+91-98400-22004", "care@adyarwellness.in", "Adyar Wellness", "Inbound Call", "Contacted", chn.id, employees[3].id),
        ("Ambattur Industrial Packaging", "+91-98400-22005", "sales@ambatturpack.in", "Ambattur Pack", "Referral", "New", chn.id, employees[3].id),
        ("Velachery Retail Mart", "+91-98400-22006", "ops@velacherymart.in", "Velachery Mart", "CSV Import", "Converted", chn.id, employees[3].id),
        ("Teynampet Media Works", "+91-98400-22007", "studio@teynampetmedia.in", "Teynampet Media", "Website", "Lost", chn.id, employees[2].id),
        ("Sriperumbudur EV Parts", "+91-98400-22008", "supply@sriperumbudurev.com", "Sriperumbudur EV", "LinkedIn", "Interested", chn.id, employees[3].id),
        ("Chennai Port Customs Co", "+91-98400-22009", "desk@chennaicustoms.in", "Chennai Customs", "Manual", "New", chn.id, None),
        # Bengaluru (8 leads)
        ("Koramangala CloudOps", "+91-99001-33001", "cto@kcloudops.io", "CloudOps India", "Website", "Converted", blr.id, employees[4].id),
        ("Whitefield BioLabs", "+91-99001-33002", "lab@whitefieldbio.in", "Whitefield BioLabs", "Referral", "Interested", blr.id, employees[4].id),
        ("Electronic City Robotics", "+91-99001-33003", "hello@ecityrobotics.ai", "ECity Robotics", "LinkedIn", "Follow-Up", blr.id, employees[4].id),
        ("Indiranagar Design Studio", "+91-99001-33004", "hi@indiranagardesign.in", "Indiranagar Studio", "Inbound Call", "Contacted", blr.id, employees[5].id),
        ("HSR SaaS Ventures", "+91-99001-33005", "growth@hsrsaas.com", "HSR SaaS", "CSV Import", "New", blr.id, employees[5].id),
        ("Peenya CNC Works", "+91-99001-33006", "orders@peenyacnc.in", "Peenya CNC", "Manual", "Converted", blr.id, employees[5].id),
        ("Yelahanka Aerospace", "+91-99001-33007", "vendor@yelahankaaero.in", "Yelahanka Aero", "Website", "Follow-Up", blr.id, employees[4].id),
        ("Jayanagar EduTech", "+91-99001-33008", "team@jayanagaredu.in", "Jayanagar EduTech", "CSV Import", "New", blr.id, employees[5].id),
    ]

    created_leads = []
    for idx, (name, phone, email, company, source, status_val, b_id, emp_id) in enumerate(lead_specs):
        lead = Lead(
            name=name,
            phone=phone,
            email=email,
            company=company,
            source=source,
            status=status_val,
            branch_id=b_id,
            assigned_to_id=emp_id,
            notes=f"Enterprise prospect sourced via {source}.",
            created_at=now - timedelta(days=10 - (idx % 8)),
        )
        db.add(lead)
        created_leads.append(lead)
    db.commit()
    for l in created_leads:
        db.refresh(l)

    # 5. Seed Call Logs, Interaction History, and Follow-Ups
    for idx, lead in enumerate(created_leads[:14]):
        agent_id = lead.assigned_to_id or employees[0].id
        agent = db.query(User).filter(User.id == agent_id).first()
        direction = "inbound" if idx % 3 == 0 else "outbound"
        v_num = account.inbound_virtual_number if direction == "inbound" else account.outbound_virtual_number
        duration = 95 + (idx * 23) % 240
        outcome = "Connected - Interested" if lead.status in ("Interested", "Follow-Up") else ("Converted" if lead.status == "Converted" else "Callback Requested")

        call = CallLog(
            telephony_account_id=1,
            lead_id=lead.id,
            user_id=agent.id,
            branch_id=lead.branch_id,
            direction=direction,
            virtual_number_used=v_num,
            extension_used=agent.extension,
            caller_number=lead.phone if direction == "inbound" else v_num,
            callee_number=v_num if direction == "inbound" else lead.phone,
            status="Completed",
            duration_seconds=duration,
            outcome=outcome,
            notes=f"Discussed OK BOZ enterprise plan with {lead.name}.",
            recording_url=f"/api/calls/simulated-audio?ext={agent.extension}&dir={direction}",
            started_at=now - timedelta(hours=idx * 4 + 2),
            ended_at=now - timedelta(hours=idx * 4 + 2) + timedelta(seconds=duration),
        )
        db.add(call)

        db.add(
            InteractionHistory(
                lead_id=lead.id,
                user_id=agent.id,
                branch_id=lead.branch_id,
                event_type="created",
                summary=f"Lead created via {lead.source}",
                details=f"Initial status: {lead.status}",
                created_at=lead.created_at,
            )
        )
        db.add(
            InteractionHistory(
                lead_id=lead.id,
                user_id=agent.id,
                branch_id=lead.branch_id,
                event_type="call",
                summary=f"{direction.title()} call ({duration}s) via {agent.extension} — {outcome}",
                details=f"Virtual number: {v_num}",
                created_at=now - timedelta(hours=idx * 4 + 2),
            )
        )

    # Follow-ups: Overdue, Due Today, Upcoming
    fu_specs = [
        (created_leads[0], -1, "Send enterprise pricing proposal"),
        (created_leads[1], 0, "Confirm technical demo slot with Kovai Precision"),
        (created_leads[5], 2, "Follow up on annual contract terms"),
        (created_leads[10], 0, "Share Marina Freight SLA document"),
        (created_leads[12], -2, "Callback requested by procurement head"),
        (created_leads[21], 1, "Review robotics integration checklist"),
    ]
    for lead, day_offset, note in fu_specs:
        agent_id = lead.assigned_to_id or employees[0].id
        db.add(
            FollowUp(
                lead_id=lead.id,
                user_id=agent_id,
                branch_id=lead.branch_id,
                due_at=now + timedelta(days=day_offset, hours=2),
                note=note,
                is_completed=False,
            )
        )

    db.commit()
