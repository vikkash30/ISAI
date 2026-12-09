import React, { useEffect, useState } from "react";
import {
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  X,
  CheckCircle2,
  Clock,
  AlertCircle,
} from "lucide-react";
import api from "../api";

const OUTCOMES = [
  "Connected - Interested",
  "Callback Requested",
  "Follow-Up Needed",
  "Not Interested",
  "Wrong Number",
  "No Answer",
  "Converted",
];

const LEAD_STATUSES = ["New", "Contacted", "Interested", "Follow-Up", "Converted", "Lost"];

export default function SoftphoneDrawer({
  user,
  telephonyAccount,
  activeCallRequest,
  onClearRequest,
  onCallCompleted,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [callRecord, setCallRecord] = useState(null);
  const [callState, setCallState] = useState("Idle"); // Idle | Initiating | Ringing | Connected | Disposition
  const [seconds, setSeconds] = useState(0);
  const [inboundNumber, setInboundNumber] = useState("+91-98422-11001");

  // Disposition form
  const [outcome, setOutcome] = useState("Connected - Interested");
  const [leadStatus, setLeadStatus] = useState("Interested");
  const [notes, setNotes] = useState("");
  const [followupDue, setFollowupDue] = useState("");
  const [followupNote, setFollowupNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Start outbound call when triggered from Leads/FollowUps
  useEffect(() => {
    if (activeCallRequest) {
      setIsOpen(true);
      startCall(activeCallRequest.leadId, activeCallRequest.phone, "outbound");
    }
  }, [activeCallRequest]);

  // Live call timer
  useEffect(() => {
    if (callState !== "Connected") return;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [callState]);

  const startCall = async (leadId, phoneNumber, direction) => {
    try {
      setSeconds(0);
      setCallState(direction === "inbound" ? "Ringing" : "Initiating");
      const res = await api.post("/calls/start", {
        lead_id: leadId || null,
        phone_number: phoneNumber || null,
        direction,
      });
      setCallRecord(res.data);

      if (direction === "outbound") {
        setTimeout(() => setCallState("Ringing"), 700);
        setTimeout(() => setCallState((prev) => (prev === "Ringing" ? "Connected" : prev)), 1800);
      }
    } catch (err) {
      alert(err.response?.data?.detail || "Failed to start simulated call");
      setCallState("Idle");
      onClearRequest?.();
    }
  };

  const endCall = (finalStatus = "Completed") => {
    if (finalStatus === "No Answer" || finalStatus === "Busy") {
      setOutcome("No Answer");
      setLeadStatus("Contacted");
    }
    setCallState("Disposition");
  };

  const submitDisposition = async (e) => {
    e.preventDefault();
    if (!callRecord) return;
    setSubmitting(true);
    try {
      await api.post(`/calls/${callRecord.id}/disposition`, {
        status: "Completed",
        duration_seconds: seconds,
        outcome,
        lead_status: leadStatus,
        notes,
        followup_due_at: followupDue ? new Date(followupDue).toISOString() : null,
        followup_note: followupNote || null,
      });
      setCallState("Idle");
      setCallRecord(null);
      setNotes("");
      setFollowupDue("");
      setFollowupNote("");
      onClearRequest?.();
      onCallCompleted?.();
    } catch (err) {
      alert(err.response?.data?.detail || "Failed to save disposition");
    } finally {
      setSubmitting(false);
    }
  };

  const formatTime = (s) => {
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  };

  return (
    <>
      {/* Floating Launcher Button */}
      <div className="fixed bottom-5 right-5 z-40">
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          className="flex items-center gap-2.5 px-4 py-3 rounded-full bg-primary hover:bg-blue-700 text-white shadow-lg font-semibold text-sm transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
        >
          <Phone className="w-4 h-4" />
          <span>Softphone ({user.extension})</span>
          {callState !== "Idle" && (
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
          )}
        </button>
      </div>

      {/* Floating Softphone Drawer */}
      {isOpen && (
        <div className="fixed bottom-20 right-5 z-40 w-80 sm:w-96 rounded-2xl backdrop-blur-md bg-white/95 border border-slate-200 shadow-2xl overflow-hidden">
          <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <PhoneCall className="w-4 h-4 text-blue-400" />
              <div>
                <div className="text-xs font-bold tracking-wide uppercase">Web-Phone Simulator</div>
                <div className="text-[11px] text-slate-300">
                  {user.extension} • {telephonyAccount?.outbound_virtual_number}
                </div>
              </div>
            </div>
            {callState === "Idle" && (
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1 rounded hover:bg-slate-800 cursor-pointer"
                aria-label="Close softphone"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="p-4">
            {callState === "Idle" && (
              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-border text-xs text-muted-ink">
                  Click <strong>Call</strong> on any lead for outbound simulation, or simulate an incoming call routed via{" "}
                  <strong className="text-ink">{telephonyAccount?.inbound_virtual_number}</strong>.
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    Simulate Inbound Caller Number
                  </label>
                  <input
                    type="text"
                    value={inboundNumber}
                    onChange={(e) => setInboundNumber(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => startCall(null, inboundNumber, "inbound")}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer transition-colors"
                >
                  <PhoneIncoming className="w-4 h-4" />
                  Simulate Incoming Call
                </button>
              </div>
            )}

            {(callState === "Initiating" || callState === "Ringing" || callState === "Connected") && (
              <div className="text-center space-y-4 py-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-primary">
                  {callRecord?.direction === "inbound" ? "Inbound via " : "Outbound via "}
                  {callRecord?.virtual_number_used}
                </div>
                <div>
                  <div className="text-lg font-bold text-ink">
                    {callRecord?.lead_name || callRecord?.caller_number || "Prospect"}
                  </div>
                  <div className="text-xs text-muted-ink">
                    {callRecord?.direction === "inbound" ? callRecord?.caller_number : callRecord?.callee_number}
                  </div>
                </div>

                <div className="text-2xl font-bold tabular-nums text-primary">
                  {callState === "Connected" ? formatTime(seconds) : callState}
                </div>

                <div className="flex items-center justify-center gap-2 pt-2">
                  {callState === "Ringing" && callRecord?.direction === "inbound" && (
                    <button
                      type="button"
                      onClick={() => setCallState("Connected")}
                      className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Answer
                    </button>
                  )}
                  {callState === "Ringing" && (
                    <button
                      type="button"
                      onClick={() => endCall("No Answer")}
                      className="px-3 py-2 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-semibold cursor-pointer"
                    >
                      No Answer / Busy
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => endCall("Completed")}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-destructive hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    <PhoneOff className="w-3.5 h-3.5" />
                    End Call
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mandatory Non-Dismissible Post-Call Disposition Modal */}
      {callState === "Disposition" && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface border border-border rounded-2xl shadow-2xl max-w-md w-full p-6">
            <div className="flex items-center gap-2 mb-1">
              <AlertCircle className="w-5 h-5 text-accent" />
              <h3 className="text-lg font-bold text-ink">Mandatory Post-Call Disposition</h3>
            </div>
            <p className="text-xs text-muted-ink mb-4">
              Call duration: <strong className="tabular-nums">{formatTime(seconds)}</strong> • Extension:{" "}
              <strong>{user.extension}</strong>
            </p>

            <form onSubmit={submitDisposition} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Call Outcome</label>
                <select
                  value={outcome}
                  onChange={(e) => setOutcome(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-border text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  {OUTCOMES.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Updated Lead Status</label>
                <select
                  value={leadStatus}
                  onChange={(e) => setLeadStatus(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-border text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  {LEAD_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Call Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Key discussion points..."
                  className="w-full px-3 py-2 rounded-lg border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-border space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                  <Clock className="w-3.5 h-3.5 text-primary" />
                  Schedule Follow-Up (Optional)
                </div>
                <input
                  type="datetime-local"
                  value={followupDue}
                  onChange={(e) => setFollowupDue(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-border text-xs bg-white"
                />
                <input
                  type="text"
                  value={followupNote}
                  onChange={(e) => setFollowupNote(e.target.value)}
                  placeholder="Follow-up reminder note"
                  className="w-full px-3 py-1.5 rounded-lg border border-border text-xs bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-primary hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" />
                {submitting ? "Saving..." : "Save Disposition & Update CRM"}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
