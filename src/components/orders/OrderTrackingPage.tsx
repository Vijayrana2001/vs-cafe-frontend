import { useCallback, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Check, CircleHelp, Clock3, QrCode, RefreshCw, ShoppingBag } from "lucide-react";
import { api } from "../../services/api";
import { getGuestAccessToken } from "../../services/auth";
import { connectToOrderHub, subscribeToOrder } from "../../services/orderHub";
import { useSite } from "../../contexts/SiteContext";
import { money, statusLabel, formatTime } from "../../utils/format";
import { applyOrderEvent } from "../../services/orderEvents";
import { LoadingCard } from "../common/LoadingCard";
import { ErrorCard } from "../common/ErrorCard";
import { TrackLookupPage } from "./TrackLookupPage";
import type { Order, OrderStatus } from "../../types";

export const statusSteps: { status: OrderStatus; title: string; caption: string }[] = [
  { status: "Placed", title: "Order received", caption: "We’ve got your order." },
  { status: "Preparing", title: "Being made with care", caption: "The kitchen is working on it." },
  { status: "Ready", title: "Ready for you", caption: "Come on over when you’re ready." },
  { status: "Completed", title: "Enjoy every bite", caption: "Thanks for spending time with us." },
];

export function OrderTrackingPage() {
  const { orderId } = useParams();
  const [searchParams] = useSearchParams();
  const trackingId = orderId ?? searchParams.get("id") ?? undefined;
  const { cafe } = useSite();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [connection, setConnection] = useState<"connecting" | "live" | "refresh">("connecting");

  const loadOrder = useCallback(async () => {
    if (!trackingId) return;
    try {
      const next = await api.getOrder(trackingId);
      setOrder(next);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We could not load this order.");
    } finally {
      setLoading(false);
    }
  }, [trackingId]);

  useEffect(() => {
    if (!trackingId) {
      setLoading(false);
      return;
    }
    void loadOrder();
    const timer = window.setInterval(() => void loadOrder(), 30_000);
    let disposed = false;
    let connectionRef: Awaited<ReturnType<typeof connectToOrderHub>> | null = null;
    void connectToOrderHub(getGuestAccessToken(trackingId))
      .then(async (connection) => {
        if (disposed) {
          await connection.stop();
          return;
        }
        connectionRef = connection;
        await subscribeToOrder(connection, trackingId, (event) => {
          setOrder((current) => current ? applyOrderEvent(current, event) : current);
        });
        setConnection("live");
        connection.onreconnected(() => setConnection("live"));
        connection.onclose(() => setConnection("refresh"));
      })
      .catch(() => setConnection("refresh"));
    return () => {
      disposed = true;
      window.clearInterval(timer);
      if (connectionRef) void connectionRef.stop();
    };
  }, [loadOrder, trackingId]);

  if (!trackingId) {
    return <TrackLookupPage />;
  }

  const currentStep = order ? statusSteps.findIndex((step) => step.status === order.status) : -1;
  const isTerminal = order?.status === "Cancelled" || order?.status === "PaymentFailed";
  const readyTime = order?.status === "Ready" ? order.updatedAt : order?.estimatedReadyAt;
  return (
    <div className="tracking-page section-wrap">
      <Link to="/" className="back-link"><ArrowLeft size={15} /> Back to the cafe</Link>
      <div className="tracking-heading">
        <div className="eyebrow"><span className="eyebrow-line" /> A little update</div>
        <h1>Your order, <em>in good hands.</em></h1>
        {order && <p className="order-reference">ORDER {order.orderNumber}</p>}
      </div>
      {loading ? <LoadingCard label="Finding your order" /> : error ? <ErrorCard message={error} onRetry={() => void loadOrder()} /> : order ? (
        <div className="tracking-card">
          <div className="tracking-card-top">
            <div>
              <span className="status-pill"><span /> {statusLabel(order.status)}</span>
              <h2>{isTerminal ? statusLabel(order.status) : order.status === "PendingPayment" ? "Waiting for payment." : currentStep >= 2 ? "Lovely things, ready." : "It’s coming together."}</h2>
              <p>{isTerminal ? "Please speak with our team if you need help with this order." : "We’ll keep this page up to date as your order moves along."}</p>
            </div>
            <div className="live-indicator">
              <span className={connection === "live" ? "live-dot" : "live-dot is-muted"} />
              {connection === "live" ? "Live updates" : "Auto-refreshing"}
              <button onClick={() => void loadOrder()} aria-label="Refresh order status"><RefreshCw size={14} /></button>
            </div>
          </div>
          {order.status === "Cancelled" || order.status === "PaymentFailed" ? (
            <div className="terminal-message"><CircleHelp size={20} /><span>This order is {statusLabel(order.status).toLowerCase()}. Our team can help you with the next step.</span></div>
          ) : (
            <div className="status-timeline">
              {statusSteps.map((step, index) => {
                const done = index < currentStep;
                const current = index === currentStep;
                return (
                  <div className={`timeline-step ${done ? "done" : ""} ${current ? "current" : ""}`} key={step.status}>
                    <div className="timeline-marker">{done ? <Check size={14} /> : current ? <span className="timeline-pulse" /> : <span>{String(index + 1).padStart(2, "0")}</span>}</div>
                    <div className="timeline-copy"><b>{step.title}</b><small>{step.caption}</small></div>
                    {current && <span className="now-tag">YOU ARE HERE</span>}
                  </div>
                );
              })}
            </div>
          )}
          <div className="eta-panel">
            <div className="eta-icon"><Clock3 size={20} /></div>
            <div><span>{order.status === "Ready" ? "Ready since" : "Estimated ready time"}</span><b>{readyTime ? formatTime(readyTime, cafe?.timeZone) : "The cafe is updating your estimate"}</b></div>
            <small>{readyTime ? "Based on the latest update from the team" : "No estimate has been provided yet"}</small>
          </div>
          <div className="tracking-order-items">
            <div className="summary-head"><span>What you ordered</span><span>{money(order.total, cafe?.currency)}</span></div>
            {order.items.map((item, index) => (
              <div className="tracking-item" key={`${item.menuItemId}-${index}`}><span>{String(item.quantity).padStart(2, "0")} × {item.name}</span><b>{money(item.lineTotal, cafe?.currency)}</b></div>
            ))}
            <div className="tracking-table">
              {order.tableNumber ? <><QrCode size={15} /> Table {order.tableNumber}</> : <><ShoppingBag size={15} /> Take away</>}
            </div>
          </div>
        </div>
      ) : null}
      <p className="tracking-help">Need a hand? <button onClick={() => window.dispatchEvent(new Event("open-cafe-help"))}>Chat with our order guide</button></p>
    </div>
  );
}
