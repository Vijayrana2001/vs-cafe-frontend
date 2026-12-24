import { Link } from "react-router-dom";
import { Coffee } from "lucide-react";
import { getAuthClaims } from "../../services/auth";
import { mediaUrl } from "../../utils/format";
import type { Cafe } from "../../types";

export function Footer({ cafe }: { cafe: Cafe | null }) {
  const cafeName = cafe?.name ?? "Cafe";
  const staffRole = getAuthClaims()?.role.toLowerCase();
  const isStaff = staffRole === "manager" || staffRole === "superadmin" || staffRole === "super_admin";
  return (
    <footer className="site-footer">
      <div className="footer-main">
        <Link className="brand footer-brand" to="/">
          <span className="brand-mark">
            {mediaUrl(cafe?.logoUrl) ? <img className="brand-logo" src={mediaUrl(cafe?.logoUrl) ?? undefined} alt="" /> : <Coffee size={17} />}
          </span>
          <span>{cafeName}</span><span className="brand-period">.</span>
        </Link>
        {cafe?.description && <p>{cafe.description}</p>}
        <div className="footer-links"><Link to="/menu">Menu</Link><Link to="/track">Track an order</Link>{isStaff && <Link to="/orders">Orders</Link>}</div>
      </div>
      <div className="footer-bottom"><span>© {new Date().getFullYear()} {cafeName}</span></div>
    </footer>
  );
}
