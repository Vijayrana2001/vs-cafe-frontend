import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Check, ChevronDown, Clock3, Coffee, LoaderCircle, RefreshCw } from "lucide-react";
import { api } from "../../services/api";
import { getAuthClaims } from "../../services/auth";
import { connectToOrderHub, subscribeToCafe } from "../../services/orderHub";
import { useSite } from "../../contexts/SiteContext";
import { money, statusLabel, formatTime, toLocalDateTimeInput } from "../../utils/format";
import { mergeManagerEvent } from "../../services/orderEvents";
import { CounterPaymentPanel } from "./CounterPaymentPanel";
import type { Order, OrderStatus } from "../../types";

export type OrdersBoardProps = {
  eyebrow: string;
  title: string;
  accent: string;
  subtitle: string;
};

export function OrdersBoard({ eyebrow, title, accent, subtitle }: OrdersBoardProps) {
  const { cafe } = useSite();
  const claims = getAuthClaims();
  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState<OrderStatus | "All">("All");
  const [error, setError] = useState<string | null>(null);
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [etaDrafts, setEtaDrafts] = useState<Record<string, string>>({});
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const loadOrders = useCallback(async () => {
    try {
      const response = await api.getManagerOrders(filter === "All" ? undefined : filter);
      setOrders(response);
      setLastUpdated(new Date());
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load the order queue.");
    }
  }, [filter]);

  useEffect(() => {
    const role = claims?.role.toLowerCase();
    if (role !== "manager" && role !== "superadmin" && role !== "super_admin") return;
    void loadOrders();
    const timer = window.setInterval(() => void loadOrders(), 30_000);
    let connectionRef: Awaited<ReturnType<typeof connectToOrderHub>> | null = null;
    let disposed = false;
    const cafeId = claims?.cafeId;
    if (cafeId) {
      void connectToOrderHub()
        .then(async (connection) => {
          if (disposed) {
            await connection.stop();
            return;
          }
          connectionRef = connection;
          await subscribeToCafe(connection, cafeId, (event) => {
            setOrders((current) => mergeManagerEvent(current, event));
            setLastUpdated(new Date());
            void loadOrders();
          });
        })
        .catch(() => undefined);
    }
    return () => {
      disposed = true;
      window.clearInterval(timer);
      if (connectionRef) void connectionRef.stop();
    };
  }, [claims?.role, claims?.cafeId, loadOrders]);

  async function changeStatus(orderId: string, status: OrderStatus, etaInput?: string) {
    setWorkingId(orderId);
    try {
      const eta = etaInput ? new Date(etaInput).toISOString() : undefined;
      const updated = await api.updateOrderStatus(orderId, status, eta);
      setOrders((current) => current.map((order) => order.id === updated.id ? updated : order));
      setEtaDrafts((current) => {
        const next = { ...current };
        delete next[orderId];
        return next;
      });
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update this order.");
    } finally {
      setWorkingId(null);
    }
  }

  return (
    <>
      <div className="dashboard-top">
        <div><div className="eyebrow"><span className="eyebrow-line" /> {eyebrow}</div><h1>{title} <em>{accent}</em></h1><p>{subtitle}</p></div>
        <div className="dashboard-meta"><span className="dashboard-cafe"><Coffee size={15} /> {cafe?.name ?? "Cafe"}</span><button className="refresh-button" onClick={() => void loadOrders()}><RefreshCw size={14} /> Refresh</button></div>
      </div>
        <div className="dashboard-stats">
          <div><span>On the board</span><b>{orders.length.toString().padStart(2, "0")}</b></div>
          <div><span>Being prepared</span><b>{orders.filter((order) => order.status === "Preparing").length.toString().padStart(2, "0")}</b></div>
          <div><span>Ready to collect</span><b>{orders.filter((order) => order.status === "Ready").length.toString().padStart(2, "0")}</b></div>
          <div className="stats-live"><span><span className="live-dot is-muted" /> Queue refresh</span><b>{lastUpdated ? lastUpdated.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}</b></div>
        </div>
        <div className="queue-heading"><div><h2>Order queue</h2><p>Status and estimates update on customer tracking pages.</p></div>
          <label className="select-wrap"><span className="visually-hidden">Filter by status</span><select value={filter} onChange={(event) => setFilter(event.target.value as OrderStatus | "All")}><option value="All">All orders</option>{(["PendingPayment", "PaymentFailed", "Placed", "Preparing", "Ready", "Completed"] as OrderStatus[]).map((status) => <option value={status} key={status}>{statusLabel(status)}</option>)}</select><ChevronDown size={15} /></label>
        </div>
        {error && <div className="form-error dashboard-error" role="alert">{error}</div>}
        {!orders.length && !error ? (
          <div className="queue-empty"><Coffee size={24} /><b>No orders in this view</b><span>New orders appear here as soon as the cafe receives them.</span></div>
        ) : (
          <div className="queue-list">
            {orders.map((order) => (
              <article className="queue-card" key={order.id}>
                <div className="queue-card-top"><div><span className="queue-number">#{order.orderNumber}</span><span className={`queue-status status-${order.status.toLowerCase()}`}>{statusLabel(order.status)}</span></div><span className="queue-created">{formatTime(order.createdAt, cafe?.timeZone)}</span></div>
                <div className="queue-customer">
                  <span><b>{order.customerName}</b>{order.customerPhone && <small>{order.customerPhone}</small>}</span>
                  {order.notes && <p><b>Order note</b> {order.notes}</p>}
                </div>
                <div className="queue-card-main"><div className="queue-items">{order.items.map((item, index) => <span key={`${item.menuItemId}-${index}`}><b>{item.quantity}×</b> {item.name}</span>)}</div><div className="queue-total">{money(order.total, cafe?.currency)}<small>{order.tableNumber ? `Table ${order.tableNumber}` : "Take away"}</small></div></div>
                {(order.status === "PendingPayment" || order.status === "PaymentFailed") && (
                  <CounterPaymentPanel
                    order={order}
                    currency={cafe?.currency}
                    onPaid={(updated) => setOrders((current) => current.map((o) => o.id === updated.id ? updated : o))}
                  />
                )}
                <div className="queue-card-bottom">
                  <span className="queue-eta"><Clock3 size={14} /> ETA: {order.estimatedReadyAt ? formatTime(order.estimatedReadyAt, cafe?.timeZone) : "Not set"}</span>
                  <div className="queue-actions">
                    {(order.status === "Placed" || order.status === "Preparing") && (
                      <label className="queue-eta-editor">
                        <span>Set ready time</span>
                        <input
                          type="datetime-local"
                          value={etaDrafts[order.id] ?? (order.estimatedReadyAt ? toLocalDateTimeInput(order.estimatedReadyAt) : "")}
                          onChange={(event) => setEtaDrafts((current) => ({ ...current, [order.id]: event.target.value }))}
                          aria-label={`Set estimated ready time for order ${order.orderNumber}`}
                        />
                      </label>
                    )}
                    {order.status === "Placed" && <button disabled={workingId === order.id} onClick={() => void changeStatus(order.id, "Preparing", etaDrafts[order.id])}>Start preparing <ArrowRight size={14} /></button>}
                    {order.status === "Preparing" && <>
                      <button className="queue-secondary-action" disabled={workingId === order.id || !etaDrafts[order.id]} onClick={() => void changeStatus(order.id, "Preparing", etaDrafts[order.id])}>Update ETA</button>
                      <button disabled={workingId === order.id} onClick={() => void changeStatus(order.id, "Ready")}>Mark ready <Check size={14} /></button>
                    </>}
                    {order.status === "Ready" && <button disabled={workingId === order.id} onClick={() => void changeStatus(order.id, "Completed")}>Complete order <Check size={14} /></button>}
                    {workingId === order.id && <LoaderCircle className="spin" size={16} />}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
    </>
  );
}
