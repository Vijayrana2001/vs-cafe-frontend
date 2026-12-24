import { useCallback, useEffect, useState } from "react";
import { Check, LoaderCircle, RefreshCw } from "lucide-react";
import { api } from "../../services/api";
import { LoadingCard } from "../common/LoadingCard";
import type { CafeSummary, StaffAccount } from "../../types";

export function StaffApprovalManagement({ cafes }: { cafes: CafeSummary[] }) {
  const [staff, setStaff] = useState<StaffAccount[]>([]);
  const [pending, setPending] = useState<StaffAccount[]>([]);
  const [cafeAssignments, setCafeAssignments] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    try {
      const [allStaff, pendingStaff] = await Promise.all([
        api.getAdminStaff(),
        api.getPendingStaff(),
      ]);
      setStaff(allStaff);
      setPending(pendingStaff);
      setCafeAssignments((current) => {
        const next = { ...current };
        for (const applicant of pendingStaff) {
          if (!next[applicant.id] || !cafes.some((cafe) => cafe.cafeId === next[applicant.id])) {
            next[applicant.id] = applicant.cafeId ?? cafes[0]?.cafeId ?? "";
          }
        }
        return next;
      });
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load staff accounts.");
    } finally {
      setLoading(false);
    }
  }, [cafes]);

  useEffect(() => { void loadStaff(); }, [loadStaff]);

  async function setStaffActive(account: StaffAccount, isActive: boolean, cafeId = account.cafeId) {
    if (account.role === "Manager" && !cafeId) {
      setError("Select a cafe before assigning Manager access.");
      return;
    }
    setWorkingId(account.id);
    setError(null);
    setNotice(null);
    try {
      const updated = await api.updateStaffAccount(account.id, {
        role: account.role,
        cafeId: account.role === "SuperAdmin" ? null : cafeId,
        isActive,
      });
      setStaff((current) => current.map((entry) => entry.id === updated.id ? updated : entry));
      setPending((current) => current.filter((entry) => entry.id !== updated.id || !updated.isActive));
      setNotice(updated.isActive ? `${updated.displayName} is approved and active as ${updated.role}.` : `${updated.displayName} is now inactive.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update this staff account.");
    } finally {
      setWorkingId(null);
    }
  }

  return (
    <section className="staff-management">
      <div className="table-management-heading">
        <div><div className="eyebrow"><span className="eyebrow-line" /> Staff access</div><h2>Applications & <em>accounts.</em></h2><p>New staff applications stay inactive until a Super Admin approves them.</p></div>
        <button className="refresh-button" type="button" onClick={() => void loadStaff()} disabled={loading}><RefreshCw size={14} /> Refresh</button>
      </div>
      {error && <div className="form-error" role="alert">{error}</div>}
      {notice && <div className="table-success" role="status">{notice}</div>}
      {loading ? <LoadingCard label="Loading staff accounts" /> : (
        <>
          <h3 className="staff-list-title">Pending applications · {pending.length}</h3>
          {!pending.length ? <p className="staff-empty">There are no pending staff applications.</p> : (
            <div className="staff-account-list">
              {pending.map((account) => (
                <article className="staff-account-card" key={account.id}>
                  <div className="staff-account-identity"><b>{account.displayName}</b><span>{account.email}</span>{account.mobileNumber && <span>{account.mobileNumber}</span>}</div>
                  <label className="field-label">Assign Manager cafe
                    <select value={cafeAssignments[account.id] ?? ""} onChange={(event) => setCafeAssignments((current) => ({ ...current, [account.id]: event.target.value }))} disabled={!cafes.length}>
                      <option value="">Select cafe</option>
                      {cafes.map((cafe) => <option value={cafe.cafeId} key={cafe.cafeId}>{cafe.name}</option>)}
                    </select>
                  </label>
                  <button className="button button-dark" disabled={workingId === account.id || !cafes.length || !cafeAssignments[account.id]} onClick={() => void setStaffActive(account, true, cafeAssignments[account.id])}>
                    {workingId === account.id ? <LoaderCircle className="spin" size={15} /> : <Check size={15} />} Approve as Manager
                  </button>
                </article>
              ))}
            </div>
          )}
          <h3 className="staff-list-title">Staff accounts · {staff.length}</h3>
          {!staff.length ? <p className="staff-empty">No staff accounts were returned.</p> : (
            <div className="staff-account-list">
              {staff.map((account) => (
                <article className="staff-account-card staff-active-card" key={account.id}>
                  <div className="staff-account-identity"><b>{account.displayName}</b><span>{account.email}</span>{account.mobileNumber && <span>{account.mobileNumber}</span>}</div>
                  <span className="staff-account-role">{account.role}{account.role === "Manager" && account.cafeId ? ` · ${cafes.find((cafe) => cafe.cafeId === account.cafeId)?.name ?? account.cafeId}` : ""}</span>
                  <span className={account.isActive ? "staff-status active" : "staff-status"}>{account.isActive ? "Active" : "Pending / inactive"}</span>
                  {account.isActive && <button className="queue-secondary-action" type="button" disabled={workingId === account.id} onClick={() => void setStaffActive(account, false)}>Deactivate</button>}
                  {!account.isActive && !pending.some((entry) => entry.id === account.id) && <button className="queue-secondary-action" type="button" disabled={workingId === account.id} onClick={() => void setStaffActive(account, true)}>Activate</button>}
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
