import { useState } from "react";
import { ArrowRight, Banknote, Check, LoaderCircle, QrCode, ShieldCheck } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { api } from "../../services/api";
import { money } from "../../utils/format";
import type { Order, PaymentMethod, UpiPaymentIntent } from "../../types";

export function CounterPaymentPanel({
  order,
  currency,
  onPaid,
}: {
  order: Order;
  currency?: string;
  onPaid: (order: Order) => void;
}) {
  const [mode, setMode] = useState<PaymentMethod | null>(null);
  const [amount, setAmount] = useState(String(order.total));
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [intent, setIntent] = useState<UpiPaymentIntent | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function openUpi() {
    setMode("Upi");
    setError(null);
    setWorking(true);
    try {
      const next = await api.getUpiIntent(order.id);
      setIntent(next);
      setAmount(String(next.amount));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create the UPI payment request.");
    } finally {
      setWorking(false);
    }
  }

  async function confirm(method: PaymentMethod) {
    setWorking(true);
    setError(null);
    try {
      const parsedAmount = amount.trim() ? Number(amount) : undefined;
      const updated = await api.confirmCounterPayment(order.id, {
        method,
        amount: parsedAmount && Number.isFinite(parsedAmount) ? parsedAmount : undefined,
        transactionReference: reference.trim() || undefined,
        note: note.trim() || undefined,
      });
      onPaid(updated);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not confirm the payment.");
    } finally {
      setWorking(false);
    }
  }

  const busy = <><LoaderCircle className="spin" size={15} /> Saving…</>;

  return (
    <div className="counter-pay">
      <div className="counter-pay-head">
        <div className="counter-pay-left">
          <span className="counter-pay-title">Collect payment</span>
          <span className="counter-pay-sub">Amount due <b>{money(order.total, currency)}</b></span>
        </div>
        <div className="counter-pay-modes">
          <button type="button" aria-pressed={mode === "Cash"} className={mode === "Cash" ? "counter-mode active" : "counter-mode"} onClick={() => { setMode(mode === "Cash" ? null : "Cash"); setError(null); }}>
            <Banknote size={15} /> Cash
          </button>
          <button type="button" aria-pressed={mode === "Upi"} className={mode === "Upi" ? "counter-mode active" : "counter-mode"} onClick={() => { if (mode === "Upi") { setMode(null); } else { void openUpi(); } }}>
            <QrCode size={15} /> UPI
          </button>
        </div>
      </div>

      {mode === "Cash" && (
        <div className="counter-pay-form">
          <div className="counter-fields">
            <label className="field field-compact"><span>Amount received</span><input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
            <label className="field field-compact"><span>Note (optional)</span><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. exact cash" /></label>
          </div>
        </div>
      )}

      {mode === "Upi" && (
        <div className="counter-pay-form counter-pay-upi">
          {intent ? (
            <div className="upi-intent">
              <div className="upi-qr" aria-label={`UPI QR for ${intent.orderNumber}`}>
                <QRCodeSVG value={intent.upiUri} size={160} marginSize={2} bgColor="#ffffff" fgColor="#1a1410" />
              </div>
              <div className="upi-intent-meta">
                <b>{intent.payeeName}</b>
                <span className="upi-vpa">{intent.vpa}</span>
                <span>{money(intent.amount, intent.currency)} · {intent.orderNumber}</span>
                <a className="text-link" href={intent.upiUri}>Open UPI app <ArrowRight size={13} /></a>
              </div>
            </div>
          ) : (
            <div className="track-loading">{working ? <><LoaderCircle className="spin" size={16} /> Generating UPI QR…</> : <span>UPI details unavailable.</span>}</div>
          )}
          <div className="counter-fields counter-fields-stack">
            <label className="field field-compact"><span>UPI transaction ID / UTR <b className="req">*</b></span><input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Enter UTR from customer's payment" /></label>
            <label className="field field-compact"><span>Note (optional)</span><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. paid by GPay" /></label>
          </div>
        </div>
      )}

      {error && <div className="form-error" role="alert">{error}</div>}

      <div className="counter-pay-foot">
        <p className="counter-pay-note"><ShieldCheck size={14} /> Manager confirmation only. This marks the order as placed.</p>
        {mode === "Cash" && (
          <button type="button" className="button button-dark counter-confirm" disabled={working} onClick={() => void confirm("Cash")}>
            {working ? busy : <><Check size={15} /> Confirm cash received</>}
          </button>
        )}
        {mode === "Upi" && (
          <button type="button" className="button button-dark counter-confirm" disabled={working || !reference.trim()} onClick={() => void confirm("Upi")}>
            {working ? busy : <><Check size={15} /> Confirm UPI payment</>}
          </button>
        )}
      </div>
    </div>
  );
}