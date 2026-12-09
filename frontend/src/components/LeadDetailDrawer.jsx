import React, { useEffect, useState } from "react";
import { X, Phone, Clock, Volume2, ShieldAlert, History } from "lucide-react";
import api, { API_BASE } from "../api";

export default function LeadDetailDrawer({ leadId, user, onClose, onCallLead }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const canPlayRecording = user.role === "super_admin" || user.role === "branch_admin";

  useEffect(() => {
    if (!leadId) return;
    setLoading(true);
    setError("");
    api
      .get(`/leads/${leadId}`)
      .then((res) => setDetail(res.data))
      .catch((err) => setError(err.response?.data?.detail || "Failed to load lead details"))
      .finally(() => setLoading(false));
  }, [leadId]);

  if (!leadId) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex justify-end">
      <div className="w-full max-w-xl bg-surface h-full shadow-2xl border-l border-border flex flex-col">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-ink">{detail?.name || "Lead Details"}</h2>
            <p className="text-xs text-muted-ink">
              {detail?.company || "Enterprise Prospect"} • {detail?.branch_name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-slate-100 text-muted-ink cursor-pointer"
            aria-label="Close drawer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading && <div className="text-sm text-muted-ink">Loading interaction history...</div>}
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-destructive">
              {error}
            </div>
          )}

          {detail && (
            <>
              {/* Quick Info */}
              <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 border border-border text-sm">
                <div>
                  <div className="text-xs text-muted-ink">Phone</div>
                  <div className="font-semibold text-ink tabular-nums">{detail.phone}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-ink">Status</div>
                  <div className="font-semibold text-primary">{detail.status}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-ink">Assigned Agent</div>
                  <div className="font-semibold text-ink">
                    {detail.assigned_to_name} {detail.assigned_to_extension ? `(${detail.assigned_to_extension})` : ""}
                  </div>
                </div>
                <div className="flex items-end justify-end">
                  <button
                    type="button"
                    onClick={() => onCallLead(detail.id, detail.phone)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    Call Now
                  </button>
                </div>
              </div>

              {/* Call Logs & Authorized Recording Playback */}
              <div>
                <h3 className="text-sm font-bold text-ink mb-2.5 flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-primary" />
                  Call Logs & Recordings
                </h3>
                {!canPlayRecording && (
                  <div className="mb-2.5 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    Call recordings are restricted to Super Admin & Branch Admin (403 enforced on API).
                  </div>
                )}
                {detail.calls.length === 0 ? (
                  <div className="text-xs text-muted-ink">No calls logged yet.</div>
                ) : (
                  <div className="space-y-2.5">
                    {detail.calls.map((c) => (
                      <div key={c.id} className="p-3 rounded-xl border border-border bg-white text-xs space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-ink uppercase">
                            {c.direction} • {c.extension_used}
                          </span>
                          <span className="text-muted-ink tabular-nums">{c.duration_seconds}s</span>
                        </div>
                        <div className="text-muted-ink">
                          Outcome: <strong className="text-ink">{c.outcome || c.status}</strong>
                        </div>
                        {canPlayRecording && c.recording_url && (
                          <div className="pt-1.5 border-t border-slate-100">
                            <div className="text-[11px] font-semibold text-amber-700 mb-1">
                              Simulated Demo Recording — Not Real Audio
                            </div>
                            <audio controls className="w-full h-8" src={`${API_BASE}${c.recording_url}`} />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Interaction History Timeline */}
              <div>
                <h3 className="text-sm font-bold text-ink mb-2.5 flex items-center gap-2">
                  <History className="w-4 h-4 text-primary" />
                  Customer Interaction History
                </h3>
                <div className="space-y-2.5 border-l-2 border-slate-200 pl-4 ml-1.5">
                  {detail.interactions.map((item) => (
                    <div key={item.id} className="relative">
                      <span className="w-2.5 h-2.5 rounded-full bg-primary absolute -left-[21px] top-1.5 ring-4 ring-white" />
                      <div className="text-xs font-semibold text-ink">{item.summary}</div>
                      {item.details && <div className="text-xs text-muted-ink">{item.details}</div>}
                      <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(item.created_at).toLocaleString()} • {item.user_name}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
