import React, { useEffect, useState } from "react";
import {
  PhoneCall,
  Users,
  BarChart3,
  CalendarClock,
  Building2,
  Radio,
  LogOut,
  Search,
  Upload,
  Plus,
  Phone,
  CheckCircle2,
  Sparkles,
  Download,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from "recharts";
import api from "./api";
import LoginPage from "./components/LoginPage";
import SoftphoneDrawer from "./components/SoftphoneDrawer";
import LeadDetailDrawer from "./components/LeadDetailDrawer";
import ImportModal from "./components/ImportModal";
import DemoWalkthroughModal from "./components/DemoWalkthroughModal";

const STATUS_COLORS = {
  New: "bg-blue-50 text-blue-700 border-blue-200",
  Contacted: "bg-slate-100 text-slate-700 border-slate-200",
  Interested: "bg-indigo-50 text-indigo-700 border-indigo-200",
  "Follow-Up": "bg-amber-50 text-amber-800 border-amber-200",
  Converted: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Lost: "bg-red-50 text-destructive border-red-200",
};

export default function App() {
  const [user, setUser] = useState(null);
  const [telephonyAccount, setTelephonyAccount] = useState(null);
  const [activeTab, setActiveTab] = useState("leads");

  // Data states
  const [leads, setLeads] = useState([]);
  const [followups, setFollowups] = useState([]);
  const [reports, setReports] = useState(null);
  const [branches, setBranches] = useState([]);
  const [employees, setEmployees] = useState([]);

  // Filters & Modals
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [selectedLeadId, setSelectedLeadId] = useState(null);
  const [showImport, setShowImport] = useState(false);
  const [showWalkthrough, setShowWalkthrough] = useState(false);
  const [activeCallRequest, setActiveCallRequest] = useState(null);

  // Restore session
  useEffect(() => {
    const token = localStorage.getItem("my_connect_token");
    if (token) {
      api
        .get("/auth/me")
        .then((res) => setUser(res.data))
        .catch(() => localStorage.removeItem("my_connect_token"));
    }
  }, []);

  const refreshAll = async () => {
    if (!user) return;
    try {
      const [acctRes, leadsRes, fuRes, repRes, brRes, empRes] = await Promise.all([
        api.get("/telephony/account"),
        api.get("/leads", { params: { status: statusFilter, search } }),
        api.get("/followups"),
        api.get("/reports/summary"),
        api.get("/branches"),
        api.get("/employees"),
      ]);
      setTelephonyAccount(acctRes.data);
      setLeads(leadsRes.data);
      setFollowups(fuRes.data);
      setReports(repRes.data);
      setBranches(brRes.data);
      setEmployees(empRes.data);
    } catch (err) {
      console.error("Failed to load workspace data", err);
    }
  };

  useEffect(() => {
    refreshAll();
  }, [user, statusFilter, search]);

  const handleLogout = () => {
    localStorage.removeItem("my_connect_token");
    setUser(null);
  };

  const handleAssignLead = async (leadId, assignedToId) => {
    try {
      await api.post(`/leads/${leadId}/assign`, { assigned_to_id: Number(assignedToId) });
      refreshAll();
    } catch (err) {
      alert(err.response?.data?.detail || "Assignment failed");
    }
  };

  const handleCompleteFollowup = async (id) => {
    await api.post(`/followups/${id}/complete`);
    refreshAll();
  };

  const exportReportsCSV = () => {
    if (!reports?.leaderboard) return;
    const header = "Name,Extension,Branch,Leads Assigned,Calls Made,Converted,Conversion %\n";
    const rows = reports.leaderboard
      .map((r) => `${r.name},${r.extension},${r.branch_code},${r.leads_assigned},${r.calls_made},${r.converted},${r.conversion_rate}%`)
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "okboz_performance_report.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!user) {
    return <LoginPage onLoginSuccess={(u) => setUser(u)} />;
  }

  const canManageLeads = ["super_admin", "branch_admin", "team_leader"].includes(user.role);
  const now = new Date();
  const overdueFUs = followups.filter((f) => !f.is_completed && new Date(f.due_at) < now);
  const todayFUs = followups.filter((f) => {
    if (f.is_completed) return false;
    const d = new Date(f.due_at);
    return d >= now && d.toDateString() === now.toDateString();
  });
  const upcomingFUs = followups.filter((f) => {
    if (f.is_completed) return false;
    const d = new Date(f.due_at);
    return d > now && d.toDateString() !== now.toDateString();
  });

  return (
    <div className="min-h-screen bg-canvas flex flex-col">
      {/* Persistent Glassmorphic Top Telephony Bar */}
      <header className="sticky top-0 z-30 backdrop-blur-md bg-white/85 border-b border-border px-4 sm:px-6 py-2.5">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center text-white">
              <PhoneCall className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-ink tracking-tight">MY CONNECT</div>
              <div className="text-[11px] text-muted-ink">
                {user.name} • <span className="font-semibold text-primary">{user.extension}</span> •{" "}
                <span className="uppercase">{user.role.replace("_", " ")}</span> ({user.branch_code})
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="px-3 py-1.5 rounded-lg bg-slate-100 border border-border font-medium text-ink tabular-nums">
              Inbound: <strong>{telephonyAccount?.inbound_virtual_number || "+91-80-4500-1000"}</strong> | Outbound:{" "}
              <strong>{telephonyAccount?.outbound_virtual_number || "+91-80-4500-2000"}</strong>
            </div>
            <span className="px-2.5 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-bold">
              SIMULATED TELEPHONY — DEMO MODE
            </span>
            <button
              type="button"
              onClick={() => setShowWalkthrough(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-primary font-semibold cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Demo Walkthrough
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border hover:bg-slate-100 text-muted-ink font-semibold cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex-1">
        {/* Navigation Tabs */}
        <nav className="flex flex-wrap gap-2 mb-6 border-b border-border pb-3">
          {[
            { id: "leads", label: "Leads & CRM", icon: Users },
            { id: "followups", label: `Follow-Ups (${overdueFUs.length + todayFUs.length + upcomingFUs.length})`, icon: CalendarClock },
            { id: "reports", label: "Performance Reports", icon: BarChart3 },
            { id: "org", label: "Branches & Team", icon: Building2 },
            { id: "telephony", label: "Central Telephony", icon: Radio },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                  active
                    ? "bg-primary text-white shadow-xs"
                    : "bg-white text-muted-ink border border-border hover:border-primary hover:text-ink"
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* TAB 1: LEADS & CRM */}
        {activeTab === "leads" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-muted-ink absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search name, phone, company..."
                    className="pl-9 pr-4 py-2 rounded-lg border border-border bg-white text-sm w-64 focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                {["All", "New", "Contacted", "Interested", "Follow-Up", "Converted", "Lost"].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer ${
                      statusFilter === st
                        ? "bg-primary text-white border-primary"
                        : "bg-white text-muted-ink border-border hover:border-primary"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              {canManageLeads && (
                <button
                  type="button"
                  onClick={() => setShowImport(true)}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  Import CSV / Excel
                </button>
              )}
            </div>

            <div className="bg-surface border border-border rounded-2xl shadow-xs overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border bg-slate-50/80 text-xs font-bold text-muted-ink uppercase">
                    <th className="py-3 px-4">Lead / Company</th>
                    <th className="py-3 px-4">Phone</th>
                    <th className="py-3 px-4">Branch</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Assigned Agent</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-sm">
                  {leads.map((lead) => (
                    <tr key={lead.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => setSelectedLeadId(lead.id)}
                          className="font-semibold text-ink hover:text-primary text-left cursor-pointer"
                        >
                          {lead.name}
                        </button>
                        <div className="text-xs text-muted-ink">{lead.company || lead.source}</div>
                      </td>
                      <td className="py-3 px-4 tabular-nums text-ink">{lead.phone}</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-xs font-semibold text-ink">
                          {lead.branch_code}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${STATUS_COLORS[lead.status] || ""}`}>
                          {lead.status}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        {canManageLeads ? (
                          <select
                            value={lead.assigned_to_id || ""}
                            onChange={(e) => handleAssignLead(lead.id, e.target.value)}
                            className="px-2 py-1 rounded-md border border-border text-xs bg-white"
                          >
                            <option value="">Unassigned</option>
                            {employees
                              .filter((emp) => emp.role === "employee" && emp.branch_id === lead.branch_id)
                              .map((emp) => (
                                <option key={emp.id} value={emp.id}>
                                  {emp.name} ({emp.extension})
                                </option>
                              ))}
                          </select>
                        ) : (
                          <span className="text-xs font-medium text-ink">
                            {lead.assigned_to_name} ({lead.assigned_to_extension})
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setActiveCallRequest({ leadId: lead.id, phone: lead.phone })}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          Call
                        </button>
                      </td>
                    </tr>
                  ))}
                  {leads.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-sm text-muted-ink">
                        No leads found matching your filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: FOLLOW-UPS */}
        {activeTab === "followups" && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              { title: "Overdue", items: overdueFUs, badge: "bg-red-50 text-destructive border-red-200" },
              { title: "Due Today", items: todayFUs, badge: "bg-amber-50 text-amber-800 border-amber-200" },
              { title: "Upcoming", items: upcomingFUs, badge: "bg-blue-50 text-primary border-blue-200" },
            ].map((group) => (
              <div key={group.title} className="bg-surface border border-border rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-ink">{group.title}</h3>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-bold border ${group.badge}`}>
                    {group.items.length}
                  </span>
                </div>
                {group.items.length === 0 ? (
                  <div className="text-xs text-muted-ink py-4 text-center">No follow-ups in this bucket.</div>
                ) : (
                  group.items.map((fu) => (
                    <div key={fu.id} className="p-3 rounded-xl border border-border bg-slate-50/50 space-y-2">
                      <div className="text-sm font-semibold text-ink">{fu.lead_name}</div>
                      <div className="text-xs text-muted-ink">{fu.note}</div>
                      <div className="text-[11px] text-slate-500">
                        Due: {new Date(fu.due_at).toLocaleString()} • {fu.agent_name}
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setActiveCallRequest({ leadId: fu.lead_id, phone: fu.lead_phone })}
                          className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg bg-primary text-white text-xs font-semibold cursor-pointer"
                        >
                          <Phone className="w-3 h-3" /> Call Now
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCompleteFollowup(fu.id)}
                          className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3 h-3" /> Complete
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            ))}
          </div>
        )}

        {/* TAB 3: PERFORMANCE REPORTS */}
        {activeTab === "reports" && reports && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-ink">Performance Analytics</h2>
              <button
                type="button"
                onClick={exportReportsCSV}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-border hover:border-primary text-xs font-semibold text-ink cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export Leaderboard CSV
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
              {[
                { label: "Total Leads", val: reports.kpis.total_leads },
                { label: "Contact Rate", val: `${reports.kpis.contact_rate}%` },
                { label: "Conversion Rate", val: `${reports.kpis.conversion_rate}%` },
                { label: "Inbound Calls", val: reports.kpis.inbound_calls },
                { label: "Outbound Calls", val: reports.kpis.outbound_calls },
                { label: "Pending Follow-Ups", val: reports.kpis.pending_followups },
              ].map((kpi) => (
                <div key={kpi.label} className="bg-surface border border-border rounded-2xl p-4">
                  <div className="text-xs text-muted-ink font-medium">{kpi.label}</div>
                  <div className="text-2xl font-extrabold text-ink tabular-nums mt-1">{kpi.val}</div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-surface border border-border rounded-2xl p-5">
                <h3 className="text-sm font-bold text-ink mb-4">Branch Comparison</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={reports.branch_comparison}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="branch" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="leads" name="Leads" fill="#2563EB" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="calls" name="Calls" fill="#6366F1" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="converted" name="Converted" fill="#10B981" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-surface border border-border rounded-2xl p-5">
                <h3 className="text-sm font-bold text-ink mb-4">Conversion Funnel</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={reports.funnel} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis type="number" tick={{ fontSize: 12 }} />
                      <YAxis dataKey="stage" type="category" width={90} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="count" name="Leads" fill="#EA580C" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="bg-surface border border-border rounded-2xl overflow-x-auto">
              <div className="px-5 py-3 border-b border-border font-bold text-sm text-ink">
                Employee Leaderboard
              </div>
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-slate-50 text-xs font-bold text-muted-ink uppercase">
                    <th className="py-2.5 px-4">Agent</th>
                    <th className="py-2.5 px-4">Extension</th>
                    <th className="py-2.5 px-4">Branch</th>
                    <th className="py-2.5 px-4">Leads</th>
                    <th className="py-2.5 px-4">Calls</th>
                    <th className="py-2.5 px-4">Converted</th>
                    <th className="py-2.5 px-4">Conversion %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {reports.leaderboard.map((row) => (
                    <tr key={row.id}>
                      <td className="py-2.5 px-4 font-semibold text-ink">{row.name}</td>
                      <td className="py-2.5 px-4 font-mono text-xs text-primary">{row.extension}</td>
                      <td className="py-2.5 px-4">{row.branch_code}</td>
                      <td className="py-2.5 px-4 tabular-nums">{row.leads_assigned}</td>
                      <td className="py-2.5 px-4 tabular-nums">{row.calls_made}</td>
                      <td className="py-2.5 px-4 tabular-nums">{row.converted}</td>
                      <td className="py-2.5 px-4 tabular-nums font-bold text-emerald-700">{row.conversion_rate}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: BRANCHES & TEAM */}
        {activeTab === "org" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-surface border border-border rounded-2xl p-5">
              <h3 className="text-sm font-bold text-ink mb-3">Branches</h3>
              <div className="space-y-2.5">
                {branches.map((b) => (
                  <div key={b.id} className="p-3 rounded-xl border border-border flex items-center justify-between">
                    <div>
                      <div className="text-sm font-bold text-ink">
                        {b.name} ({b.code})
                      </div>
                      <div className="text-xs text-muted-ink">{b.city}</div>
                    </div>
                    <div className="text-xs text-muted-ink tabular-nums">
                      {b.employee_count} staff • {b.lead_count} leads
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-surface border border-border rounded-2xl p-5">
              <h3 className="text-sm font-bold text-ink mb-3">Team & Unique Extensions</h3>
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {employees.map((emp) => (
                  <div key={emp.id} className="p-3 rounded-xl border border-border flex items-center justify-between">
                    <div>
                      <div className="text-sm font-semibold text-ink">{emp.name}</div>
                      <div className="text-xs text-muted-ink">
                        {emp.email} • {emp.role.replace("_", " ")} ({emp.branch_code})
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-md bg-blue-50 text-primary text-xs font-bold">
                      {emp.extension}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: CENTRAL TELEPHONY */}
        {activeTab === "telephony" && telephonyAccount && (
          <div className="bg-surface border border-border rounded-2xl p-6 max-w-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-ink">OK BOZ Centralized Telephony Account</h2>
              <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-200">
                Singleton Account #1
              </span>
            </div>
            <p className="text-sm text-muted-ink">
              All branches and employees route exclusively through OK BOZ&apos;s single organization-wide telephony
              account using their globally unique internal extension.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="p-4 rounded-xl bg-slate-50 border border-border">
                <div className="text-xs text-muted-ink">Shared Inbound Virtual Number</div>
                <div className="text-lg font-extrabold text-ink tabular-nums mt-1">
                  {telephonyAccount.inbound_virtual_number}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-border">
                <div className="text-xs text-muted-ink">Shared Outbound Virtual Number</div>
                <div className="text-lg font-extrabold text-ink tabular-nums mt-1">
                  {telephonyAccount.outbound_virtual_number}
                </div>
              </div>
            </div>
            <div className="text-xs text-muted-ink">
              Active Provider Adapter: <strong className="text-ink uppercase">{telephonyAccount.provider_type}</strong>{" "}
              (Exotel / Plivo carrier hooks ready in <code>backend/app/telephony.py</code>).
            </div>
          </div>
        )}
      </div>

      {/* Drawers & Modals */}
      <SoftphoneDrawer
        user={user}
        telephonyAccount={telephonyAccount}
        activeCallRequest={activeCallRequest}
        onClearRequest={() => setActiveCallRequest(null)}
        onCallCompleted={refreshAll}
      />

      <LeadDetailDrawer
        leadId={selectedLeadId}
        user={user}
        onClose={() => setSelectedLeadId(null)}
        onCallLead={(leadId, phone) => {
          setSelectedLeadId(null);
          setActiveCallRequest({ leadId, phone });
        }}
      />

      {showImport && (
        <ImportModal
          user={user}
          employees={employees}
          onClose={() => setShowImport(false)}
          onImported={refreshAll}
        />
      )}

      {showWalkthrough && <DemoWalkthroughModal onClose={() => setShowWalkthrough(false)} />}
    </div>
  );
}
