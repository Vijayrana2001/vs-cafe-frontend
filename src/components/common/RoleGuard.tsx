import { type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { getAccessToken, getAuthClaims } from "../../services/auth";

export function RoleGuard({ role, children }: { role: "Manager" | "SuperAdmin" | "Staff"; children: ReactNode }) {
  const claims = getAuthClaims();
  const userRole = claims?.role.toLowerCase();
  const isStaff = userRole === "manager" || userRole === "superadmin" || userRole === "super_admin";
  const allowed = role === "Staff"
    ? isStaff
    : userRole === role.toLowerCase() || (role === "SuperAdmin" && userRole === "super_admin");
  if (!getAccessToken() || !allowed) {
    return (
      <div className="empty-state access-state section-wrap">
        <span className="empty-state-mark"><ShieldCheck size={25} /></span>
        <div className="eyebrow"><span className="eyebrow-line" /> Team access</div>
        <h1>{role === "Staff" ? "A team-only" : role === "Manager" ? "A team-only" : "Platform-only"} <em>space.</em></h1>
        <p>This page needs a signed-in {role === "SuperAdmin" ? "Super Admin" : "Manager or Super Admin"} session.</p>
        <p className="guard-note">This frontend check is for navigation only. The API must authorize every request independently.</p>
        <Link className="button button-dark" to="/staff/login">Staff sign in <ArrowRight size={15} /></Link>
        <Link className="button button-dark" to="/">Back to the cafe <ArrowRight size={15} /></Link>
      </div>
    );
  }
  return <>{children}</>;
}
