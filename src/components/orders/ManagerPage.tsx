import { Link } from "react-router-dom";
import { ArrowRight, Coffee, ShieldCheck } from "lucide-react";
import { getAuthClaims } from "../../services/auth";
import { useSite } from "../../contexts/SiteContext";
import { RoleGuard } from "../common/RoleGuard";
import { TableManagement } from "./TableManagement";


export function ManagerPage() {
  const { cafe } = useSite();
  const claims = getAuthClaims();
  return (
    <RoleGuard role="Manager">
      <div className="dashboard-page section-wrap">
        <div className="dashboard-top">
          <div><div className="eyebrow"><span className="eyebrow-line" /> Team workspace</div><h1>Table <em>management.</em></h1><p>Manage your cafe tables here.</p></div>
          <div className="dashboard-meta"><span className="dashboard-cafe"><Coffee size={15} /> {cafe?.name ?? "Cafe"}</span><Link className="header-staff-action" to="/orders">View orders <ArrowRight size={14} /></Link></div>
        </div>
        {claims?.cafeId && (
          <TableManagement
            mode="manager"
            cafeId={claims.cafeId}
            cafeName={cafe?.name ?? "Cafe"}
            cafeSlug={claims.cafeId === cafe?.cafeId ? cafe.slug : ""}
          />
        )}
        <p className="dashboard-note"><ShieldCheck size={15} /> Your cafe and order permissions are enforced by the backend. This page is a convenience, not an authorization boundary.</p>
      </div>
    </RoleGuard>
  );
}
