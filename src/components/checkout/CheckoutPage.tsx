import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, CheckCircle2, Coffee, CreditCard, LoaderCircle, Minus, Plus, QrCode, ShieldCheck, ShoppingBag } from "lucide-react";
import { api } from "../../services/api";
import { getGuestAccessToken, storeGuestAccessToken } from "../../services/auth";
import { openRazorpayCheckout } from "../../razorpay";
import { useSite } from "../../contexts/SiteContext";
import { useCart } from "../../contexts/CartContext";
import { money } from "../../utils/format";
import type { PaymentProvider, PaymentSession } from "../../types";

export function CheckoutPage() {
  const { cafe } = useSite();
  const cart = useCart();
  const navigate = useNavigate();
  const tableCode = cart.tableCode;
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [provider, setProvider] = useState<"Counter" | PaymentProvider>("Counter");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null);
  const [paymentSession, setPaymentSession] = useState<PaymentSession | null>(null);

  async function startOnlinePayment(orderId: string, selectedProvider: PaymentProvider) {
    setWorking(true);
    setError(null);
    try {
      const payment = paymentSession?.provider === selectedProvider
        ? paymentSession
        : await api.createPaymentSession(
            orderId,
            selectedProvider,
            getGuestAccessToken(orderId) ?? undefined,
          );
      if (payment.provider !== selectedProvider) {
        throw new Error("The payment service returned a different provider than requested.");
      }
      setPaymentSession(payment);
      if (selectedProvider === "Stripe") {
        if (!payment.checkoutUrl) {
          throw new Error("The payment service did not return a Stripe checkout link.");
        }
        const checkout = new URL(payment.checkoutUrl);
        if (checkout.protocol !== "https:") {
          throw new Error("The payment service returned an invalid checkout link.");
        }
        cart.clear();
        window.location.assign(checkout.toString());
        return;
      }

      if (!payment.publicKey || !payment.sessionId) {
        throw new Error("The payment service did not return the required Razorpay checkout details.");
      }
      if (!Number.isSafeInteger(payment.amount) || payment.amount <= 0) {
        throw new Error("The payment service returned an invalid payment amount.");
      }
      await openRazorpayCheckout({
        key: payment.publicKey,
        amount: payment.amount,
        currency: payment.currency,
        name: cafe?.name ?? "",
        description: `Order ${orderId}`,
        order_id: payment.sessionId,
        prefill: {
          name: name.trim() || undefined,
          contact: phone.trim() || undefined,
        },
        handler: () => {
          cart.clear();
          navigate(`/track/${encodeURIComponent(orderId)}`);
        },
        modal: {
          ondismiss: () => setError("Payment was not completed in the checkout window. Your order is still awaiting payment."),
        },
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not open the payment service.");
    } finally {
      setWorking(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (createdOrderId) {
      setError("This order was already created. Continue payment or use the tracking link below.");
      return;
    }
    if (!cafe) {
      setError("Cafe details are not available. Please reconnect and try again.");
      return;
    }
    if (!cart.lines.length) return;
    setWorking(true);
    setError(null);
    let submittedOrderId: string | null = null;
    try {
      const order = await api.createOrder(cafe.slug, {
        tableCode: tableCode || undefined,
        customerName: name.trim(),
        customerPhone: phone.trim() || undefined,
        notes: notes.trim() || undefined,
        items: cart.lines.map(({ item, quantity }) => ({
          menuItemId: item.id,
          quantity,
        })),
      });
      submittedOrderId = order.id;
      if (order.guestAccessToken) {
        storeGuestAccessToken(order.id, order.guestAccessToken, order.guestTokenExpiresAt);
      }
      setCreatedOrderId(order.id);
      if (provider === "Counter") {
        cart.clear();
        navigate(`/track/${encodeURIComponent(order.id)}`);
        return;
      }
      setWorking(false);
      await startOnlinePayment(order.id, provider);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? `${cause.message}${submittedOrderId ? ` Your order reference is ${submittedOrderId}.` : ""}`
          : "We could not place this order. Please try again.",
      );
    } finally {
      setWorking(false);
    }
  }

  if (!cart.lines.length && !createdOrderId) {
    return (
      <div className="empty-state section-wrap">
        <span className="empty-state-mark"><ShoppingBag size={25} /></span>
        <div className="eyebrow"><span className="eyebrow-line" /> Ready when you are</div>
        <h1>Your bag is <em>waiting.</em></h1>
        <p>Pick something lovely from the menu and we’ll take it from there.</p>
        <Link className="button button-dark" to="/menu">Browse the menu <ArrowRight size={16} /></Link>
      </div>
    );
  }

  return (
    <div className="checkout-page section-wrap">
      <Link to="/menu" className="back-link"><ArrowLeft size={15} /> Back to menu</Link>
      <div className="checkout-layout">
        <section>
          <div className="eyebrow"><span className="eyebrow-line" /> Nearly there</div>
          <h1>Make it <em>yours.</em></h1>
          <p className="checkout-lede">A few details, then your good day is in motion.</p>
          <form className="checkout-form" onSubmit={submit}>
            <div className="form-section-title"><span>01</span><h2>Your details</h2></div>
            <label className="field-label">Name for the order
              <input value={name} onChange={(event) => setName(event.target.value)} required maxLength={80} placeholder="How should we call you?" />
            </label>
            <label className="field-label">Phone <span className="optional-label">optional</span>
              <input value={phone} onChange={(event) => setPhone(event.target.value)} type="tel" maxLength={32} placeholder="For order updates" />
            </label>
            <label className="field-label">A note for our team <span className="optional-label">optional</span>
              <textarea value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={500} placeholder="Anything we should know?" rows={3} />
            </label>
            {tableCode ? (
              <div className="checkout-table"><QrCode size={16} /> Ordering for table <b>{tableCode}</b></div>
            ) : (
              <div className="checkout-table"><ShoppingBag size={16} /> <b>Take away</b> — no table attached</div>
            )}

            <div className="form-section-title payment-title"><span>02</span><h2>How would you like to pay?</h2></div>
            <div className="payment-options">
              <label className={provider === "Counter" ? "payment-option selected" : "payment-option"}>
                <input type="radio" name="payment" value="Counter" checked={provider === "Counter"} onChange={() => setProvider("Counter")} disabled={Boolean(createdOrderId)} />
                <span className="payment-icon"><Coffee size={18} /></span>
                <span><b>Pay at counter</b><small>Cash or UPI — confirmed by staff</small></span>
                {provider === "Counter" && <CheckCircle2 size={17} className="payment-check" />}
              </label>
              <label className={provider === "Razorpay" ? "payment-option selected" : "payment-option"}>
                <input type="radio" name="payment" value="Razorpay" checked={provider === "Razorpay"} onChange={() => setProvider("Razorpay")} disabled={Boolean(createdOrderId)} />
                <span className="payment-icon"><CreditCard size={18} /></span>
                <span><b>Razorpay</b><small>Secure online checkout</small></span>
                {provider === "Razorpay" && <CheckCircle2 size={17} className="payment-check" />}
              </label>
              <label className={provider === "Stripe" ? "payment-option selected" : "payment-option"}>
                <input type="radio" name="payment" value="Stripe" checked={provider === "Stripe"} onChange={() => setProvider("Stripe")} disabled={Boolean(createdOrderId)} />
                <span className="payment-icon"><ShieldCheck size={18} /></span>
                <span><b>Stripe</b><small>Secure online checkout</small></span>
                {provider === "Stripe" && <CheckCircle2 size={17} className="payment-check" />}
              </label>
            </div>
            {error && <div className="form-error" role="alert">{error}</div>}
            <button className="button button-dark checkout-submit" disabled={working || !cafe || Boolean(createdOrderId)}>
              {working ? <><LoaderCircle className="spin" size={17} /> Placing your order…</> : <>Place your order <ArrowRight size={16} /></>}
            </button>
            {createdOrderId && provider !== "Counter" && (
              <button
                type="button"
                className="text-link created-order-link"
                disabled={working}
                onClick={() => void startOnlinePayment(createdOrderId, provider)}
              >
                {working ? "Opening secure checkout…" : paymentSession ? "Continue secure payment" : "Retry secure payment"} <ArrowRight size={15} />
              </button>
            )}
            {createdOrderId && <Link className="text-link created-order-link" to={`/track/${encodeURIComponent(createdOrderId)}`}>Track your created order <ArrowRight size={15} /></Link>}
            <p className="checkout-legal"><ShieldCheck size={14} /> Online payments are completed by the selected provider. Card details never reach this page.</p>
          </form>
        </section>
        <aside className="order-summary">
          <div className="summary-head"><span>Your little lineup</span><span>{cart.count} items</span></div>
          <div className="summary-lines">
            {cart.lines.map(({ item, quantity }) => (
              <div className="summary-line" key={item.id}>
                <div><b>{item.name}</b><small>{money(item.price, cafe?.currency)} each</small></div>
                <div className="quantity-control">
                  <button type="button" onClick={() => cart.decrement(item.id)} aria-label={`Remove one ${item.name}`}><Minus size={13} /></button>
                  <span>{quantity}</span>
                  <button type="button" onClick={() => cart.add(item)} aria-label={`Add one ${item.name}`}><Plus size={13} /></button>
                </div>
                <strong>{money(item.price * quantity, cafe?.currency)}</strong>
              </div>
            ))}
          </div>
          <div className="summary-total"><span>Subtotal</span><b>{money(cart.subtotal, cafe?.currency)}</b></div>
          <p className="summary-note">Any applicable taxes or fees are confirmed by the cafe before payment.</p>
        </aside>
      </div>
    </div>
  );
}
