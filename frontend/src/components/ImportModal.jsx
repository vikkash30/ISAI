import React, { useState } from "react";
import { Upload, Download, X, CheckCircle2 } from "lucide-react";
import api from "../api";

const SAMPLE_CSV = `name,phone,email,company,source,notes
Sri Murugan Textiles,+91-98422-77001,info@murugantex.in,Sri Murugan Textiles,Website,Interested in 10-seat plan
Kaveri Engineering,+91-98422-77002,sales@kaverieng.com,Kaveri Engineering,Referral,Needs multi-branch CRM
Bharathi Logistics,+91-98422-77003,ops@bharathilog.in,Bharathi Logistics,LinkedIn,Follow up next week`;

export default function ImportModal({ user, employees, onClose, onImported }) {
  const [file, setFile] = useState(null);
  const [assignmentMode, setAssignmentMode] = useState("round_robin");
  const [assignedToId, setAssignedToId] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const downloadSample = () => {
    const blob = new Blob([SAMPLE_CSV], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "okboz_sample_leads.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) return;
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      if (user.branch_id) fd.append("branch_id", user.branch_id);
      fd.append("assignment_mode", assignmentMode);
      if (assignmentMode === "specific" && assignedToId) {
        fd.append("assigned_to_id", assignedToId);
      }
      const res = await api.post("/leads/import", fd);
      setResult(res.data);
      onImported?.();
    } catch (err) {
      alert(err.response?.data?.detail || "Import failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-surface border border-border rounded-2xl shadow-2xl max-w-lg w-full p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-ink">Import Leads (CSV / Excel)</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-muted-ink cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mb-4 flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-border">
          <span className="text-xs text-muted-ink">Need a test file?</span>
          <button
            type="button"
            onClick={downloadSample}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-border hover:border-primary text-xs font-semibold text-primary cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download Sample CSV
          </button>
        </div>

        {result ? (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2 text-sm">
            <div className="flex items-center gap-2 font-bold text-emerald-800">
              <CheckCircle2 className="w-5 h-5" />
              Import Complete
            </div>
            <div className="text-emerald-700">
              Imported: <strong>{result.imported_count}</strong> • Skipped: <strong>{result.skipped_count}</strong>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="mt-2 px-4 py-2 rounded-lg bg-primary text-white text-xs font-semibold cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleUpload} className="space-y-4">
            <label className="block border-2 border-dashed border-slate-300 hover:border-primary rounded-xl p-6 text-center cursor-pointer transition-colors">
              <Upload className="w-8 h-8 text-primary mx-auto mb-2" />
              <div className="text-sm font-semibold text-ink">
                {file ? file.name : "Click to select .csv or .xlsx file"}
              </div>
              <input
                type="file"
                accept=".csv,.xlsx"
                className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </label>

            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Assignment Mode</label>
              <select
                value={assignmentMode}
                onChange={(e) => setAssignmentMode(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-border text-sm bg-white"
              >
                <option value="round_robin">Round-Robin across Branch Agents</option>
                <option value="unassigned">Leave Unassigned</option>
                <option value="specific">Assign to Specific Agent</option>
              </select>
            </div>

            {assignmentMode === "specific" && (
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Select Agent</label>
                <select
                  value={assignedToId}
                  onChange={(e) => setAssignedToId(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-lg border border-border text-sm bg-white"
                >
                  <option value="">Choose employee...</option>
                  {employees
                    .filter((e) => e.role === "employee")
                    .map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.extension})
                      </option>
                    ))}
                </select>
              </div>
            )}

            <button
              type="submit"
              disabled={!file || loading}
              className="w-full py-2.5 px-4 rounded-lg bg-primary hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {loading ? "Importing..." : "Upload & Import Leads"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
