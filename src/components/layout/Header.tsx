import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowUpRight, Coffee, LogIn, LogOut, Menu as MenuIcon, ShoppingBag, X } from "lucide-react";
import { getAccessToken, setAccessToken, getAuthClaims } from "../../services/auth";
import { useSite } from "../../contexts/SiteContext";
import { useCart } from "../../contexts/CartContext";
import { mediaUrl } from "../../utils/format";


export function Header() {
  const { cafe } = useSite();
  const { count } = useCart();
  const navigate = useNavigate();
  const signedInRole = getAuthClaims()?.role;
  const workspacePath = signedInRole?.toLowerCase() === "manager"
    ? "/manager"
    : signedInRole?.toLowerCase() === "superadmin" || signedInRole?.toLowerCase() === "super_admin"
      ? "/admin"
      : null;
  const isSignedIn = Boolean(getAccessToken());
  const [open, setOpen] = useState(false);
  const brand = cafe?.name ?? "Cafe";
  return (
    <header className="site-header">
      <div className="header-inner">
        <Link className="brand" to="/" aria-label={`${brand} home`}>
          <span className="brand-mark">
            {mediaUrl(cafe?.logoUrl) ? (
              <img className="brand-logo" src={mediaUrl(cafe?.logoUrl) ?? undefined} alt="" />
            ) : (
              <Coffee size={18} strokeWidth={1.8} />
            )}
          </span>
          <span>{brand}</span>
          <span className="brand-period">.</span>
        </Link>
        <button
          className="mobile-menu-button"
          type="button"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X size={21} /> : <MenuIcon size={21} />}
        </button>
        <nav className={open ? "main-nav is-open" : "main-nav"}>
          <Link onClick={() => setOpen(false)} to="/menu">Our menu</Link>
          <a onClick={() => setOpen(false)} href="/#story">Our story</a>
          {workspacePath && <Link className="nav-staff-only" onClick={() => setOpen(false)} to="/orders">Orders</Link>}
        </nav>
        <div className="header-actions">
          <Link className="header-track" to="/track">
            Track order <ArrowUpRight size={14} />
          </Link>
          {isSignedIn ? (
            <>
              {workspacePath && <Link className="header-staff-action" to={workspacePath}>Workspace</Link>}
              <button className="header-staff-action" onClick={() => { setAccessToken(null); navigate("/"); }}>
                <LogOut size={14} /> Sign out
              </button>
            </>
          ) : (
            <Link className="header-staff-action" to="/staff/login">
              <LogIn size={14} /> Staff
            </Link>
          )}
          <Link className="cart-button" to="/checkout" aria-label={`Cart with ${count} items`}>
            <ShoppingBag size={17} />
            <span>Bag</span>
            <span className="cart-count">{count}</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
