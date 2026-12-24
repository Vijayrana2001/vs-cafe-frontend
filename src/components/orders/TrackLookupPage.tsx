import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Clock3 } from "lucide-react";
import { api } from "../../services/api";
import { storeGuestAccessToken } from "../../services/auth";


export function TrackLookupPage() {
  const [orderNumber, setOrderNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setWorking(true);
    setError(null);
    try {
      const order = await api.lookupOrder(orderNumber.trim(), phone.trim());
      if (order.guestAccessToken) {
        storeGuestAccessToken(order.id, order.guestAccessToken, order.guestTokenExpiresAt);
      }
      navigate(`/track/${encodeURIComponent(order.id)}`);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "We could not find that order.";
      try {
        const parsed = JSON.parse(message) as { detail?: string };
        setError(parsed.detail || message);
      } catch {
        setError(message);
      }
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="empty-state section-wrap track-lookup">
      <span className="empty-state-mark"><Clock3 size={25} /></span>
      <div className="eyebrow"><span className="eyebrow-line" /> Stay in the loop</div>
      <h1>Track your <em>order.</em></h1>
      <p>Enter your order number and the phone number you used at checkout to follow your order live.</p>
      <form className="lookup-form" onSubmit={submit}>
        <label className="visually-hidden" htmlFor="order-number">Order number</label>
        <input id="order-number" value={orderNumber} onChange={(event) => setOrderNumber(event.target.value)} required placeholder="Order number (ORD...)" />
        <label className="visually-hidden" htmlFor="order-phone">Phone number</label>
        <input id="order-phone" value={phone} onChange={(event) => setPhone(event.target.value)} type="tel" required placeholder="Phone number" />
        <button className="button button-dark" disabled={working}>{working ? "Finding…" : "Find my order"} <ArrowRight size={15} /></button>
      </form>
      {error && <p className="lookup-error">{error}</p>}
      <Link className="text-link" to="/menu">Back to the menu</Link>
    </div>
  );
}
