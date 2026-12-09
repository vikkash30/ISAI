import React, { useState } from "react";
import { PhoneCall, ShieldCheck, Building2, Lock, Mail, ArrowRight } from "lucide-react";
import api from "../api";

const DEMO_ACCOUNTS = [
  {
    label: "Super Admin",
    sub: "Org-wide + Central Telephony",
    email: "superadmin@okboz.com",
    ext: "EXT-100",
    badge: "bg-blue-50 text-blue-700 border-blue-200",
  },
  {
    label: "Branch Admin (CBE)",
    sub: "Coimbatore HQ Only",
    email: "admin.cbe@okboz.com",
    ext: "EXT-200",
    badge: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  {
    label: "Branch Admin (CHN)",
    sub: "Chennai Branch Only",
    email: "admin.chn@okboz.com",
    ext: "EXT-300",
    badge: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  {
    label: "Team Leader (CBE)",
    sub: "Coimbatore Team",
    email: "tl.cbe@okboz.com",
    ext: "EXT-201",
    badge: "bg-amber-50 text-amber-800 border-amber-200",
  },
  {
    label: "Employee (EXT-101)",
    sub: "Assigned Leads Only",
    email: "emp1.cbe@okboz.com",
    ext: "EXT-101",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
];

export default function LoginPage({ onLoginSuccess }) {
  const [email, setEmail] = useState("superadmin@okboz.com");
  const [password, setPassword] = useState("Demo@123");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await api.post("/auth/login", { email, password });
      localStorage.setItem("my_connect_token", res.data.access_token);
      onLoginSuccess(res.data.user);
    } catch (err) {
      setError(err.response?.data?.detail || "Login failed. Please check credentials.");
    } finally {
      setLoading(false);
    }
  };

  const quickFill = (demoEmail) => {
    setEmail(demoEmail);
    setPassword("Demo@123");
    setError("");
  };

  return (
    <div className="min-h-screen bg-canvas flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Brand & Login Form */}
        <div className="lg:col-span-7 bg-surface border border-border rounded-2xl shadow-sm p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-11 h-11 rounded-xl bg-primary flex items-center justify-center text-white shadow-sm">
              <PhoneCall className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-ink tracking-tight">MY CONNECT</h1>
              <p className="text-sm text-muted-ink">OK BOZ Centralized Multi-Branch Telecalling ERP & CRM</p>
            </div>
          </div>

          <div className="mb-6 flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
              <ShieldCheck className="w-3.5 h-3.5" />
              SIMULATED TELEPHONY — DEMO MODE
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-muted text-primary">
              <Building2 className="w-3.5 h-3.5" />
              1 Central Account • 2 Virtual Numbers
            </span>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-destructive">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="email" className="block text-sm font-semibold text-ink mb-1.5">
                Work Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-muted-ink absolute left-3.5 top-3" />
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-border bg-white text-ink text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  placeholder="name@okboz.com"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-semibold text-ink mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-muted-ink absolute left-3.5 top-3" />
                <input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-border bg-white text-ink text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  placeholder="••••••••"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-primary hover:bg-blue-700 text-white font-semibold text-sm transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 disabled:opacity-60"
            >
              {loading ? "Signing in..." : "Sign In to MY CONNECT"}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Right: Demo Accounts Panel */}
        <div className="lg:col-span-5 bg-surface border border-border rounded-2xl shadow-sm p-6">
          <h2 className="text-base font-bold text-ink mb-1">Demo Accounts (One-Click Autofill)</h2>
          <p className="text-xs text-muted-ink mb-4">
            Password for all demo accounts: <code className="px-1.5 py-0.5 bg-slate-100 rounded text-ink font-semibold">Demo@123</code>
          </p>
          <div className="space-y-2.5">
            {DEMO_ACCOUNTS.map((acct) => (
              <button
                key={acct.email}
                type="button"
                onClick={() => quickFill(acct.email)}
                className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between hover:border-primary focus:outline-none focus:ring-2 focus:ring-primary ${
                  email === acct.email ? "border-primary bg-blue-50/40" : "border-border bg-white"
                }`}
              >
                <div>
                  <div className="text-sm font-semibold text-ink">{acct.label}</div>
                  <div className="text-xs text-muted-ink">{acct.sub}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{acct.email}</div>
                </div>
                <span className={`px-2.5 py-1 rounded-md text-xs font-bold border ${acct.badge}`}>
                  {acct.ext}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
