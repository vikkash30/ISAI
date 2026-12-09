import React, { useState } from "react";
import { X, CheckSquare, Square, Sparkles } from "lucide-react";

const STEPS = [
  {
    title: "1. Super Admin — Central Telephony & Org Analytics",
    desc: "Verify OK BOZ's single centralized telephony account (+91-80-4500-1000 Inbound & +91-80-4500-2000 Outbound) and org-wide branch comparison.",
  },
  {
    title: "2. Branch Admin (Coimbatore) — Isolation & CSV Import",
    desc: "Confirm Chennai/Bengaluru leads are isolated, click Import CSV, download Sample CSV, and reassign a lead to EXT-101.",
  },
  {
    title: "3. Employee (EXT-101) — Outbound Call & 403 Guard",
    desc: "Run a simulated outbound call, complete the mandatory post-call disposition, schedule a follow-up, and confirm call recordings are blocked (403).",
  },
  {
    title: "4. Inbound Call Simulation to EXT-101",
    desc: "Open the Softphone drawer, click 'Simulate Incoming Call', answer, and convert the lead via disposition.",
  },
  {
    title: "5. Branch Admin / Super Admin — Audit & Playback",
    desc: "Return as Admin to view updated conversion reports, interaction timeline, and authorized simulated recording playback.",
  },
];

export default function DemoWalkthroughModal({ onClose }) {
  const [checked, setChecked] = useState({});

  const toggle = (idx) => setChecked((prev) => ({ ...prev, [idx]: !prev[idx] }));

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-surface border border-border rounded-2xl shadow-2xl max-w-lg w-full p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-accent" />
            <h3 className="text-lg font-bold text-ink">5-Step Demo Walkthrough</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-muted-ink cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2.5">
          {STEPS.map((s, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => toggle(idx)}
              className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${
                checked[idx] ? "bg-emerald-50/60 border-emerald-200" : "bg-white border-border hover:border-primary"
              }`}
            >
              {checked[idx] ? (
                <CheckSquare className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <Square className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="text-sm font-bold text-ink">{s.title}</div>
                <div className="text-xs text-muted-ink mt-0.5">{s.desc}</div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
