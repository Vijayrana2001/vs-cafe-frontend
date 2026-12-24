import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Coffee, MessageCircle, Send, X } from "lucide-react";
import { api } from "../../services/api";
import { getChatReply, ChatAction, ChatChip, ChatContext, ChatReply } from "../../chatbotEngine";
import { useSite } from "../../contexts/SiteContext";
import { useCart } from "../../contexts/CartContext";
import type { CafeHelpResponse, MenuCategory } from "../../types";

export type ChatMessage = {
  from: "customer" | "bot";
  text: string;
  chips?: ChatChip[];
};

export function HelpWidget() {
  const { cafe, categories } = useSite();
  const cart = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [help, setHelp] = useState<CafeHelpResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localCategories, setLocalCategories] = useState<MenuCategory[]>([]);
  const menuSlugRef = useRef<string | null>(null);
  const messagesRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const openGuide = () => setOpen(true);
    window.addEventListener("open-cafe-help", openGuide);
    return () => window.removeEventListener("open-cafe-help", openGuide);
  }, []);

  useEffect(() => {
    if (!open || !cafe?.slug) return;
    let active = true;
    setLoading(true);
    setError(null);
    void api.getCafeHelp(cafe.slug)
      .then((response) => {
        if (active) setHelp(response);
      })
      .catch((cause: unknown) => {
        if (active) {
          setHelp(null);
          setError(cause instanceof Error ? cause.message : "Published cafe help could not be loaded.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [cafe?.slug, open]);

  // The engine needs menu items; fetch a local copy once if the site menu is empty.
  useEffect(() => {
    if (!open || !cafe?.slug) return;
    if (menuSlugRef.current && menuSlugRef.current !== cafe.slug) {
      menuSlugRef.current = null;
      setLocalCategories([]);
    }
    if (categories.length > 0 || menuSlugRef.current === cafe.slug) return;
    menuSlugRef.current = cafe.slug;
    void api.getMenu(cafe.slug)
      .then((response) => setLocalCategories(response.categories))
      .catch(() => { menuSlugRef.current = null; });
  }, [open, cafe?.slug, categories.length]);

  const engineCategories = categories.length > 0 ? categories : localCategories;

  function buildContext(): ChatContext {
    return {
      cafe,
      categories: engineCategories,
      cartLines: cart.lines,
      tableCode: cart.tableCode,
      faqAnswers: help?.answers ?? [],
      orderExists: /^\/track(\/|$)/.test(location.pathname),
    };
  }

  // Intro greeting the first time the panel is opened (not on every render).
  useEffect(() => {
    if (!open || messages.length > 0) return;
    const intro = getChatReply("hi", buildContext());
    setMessages([{ from: "bot", text: intro.text, chips: intro.chips }]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, cafe?.name]);

  useEffect(() => {
    const element = messagesRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [messages]);

  function performActions(actions: ChatAction[]) {
    const seen = new Set<string>();
    for (const action of actions) {
      const key = JSON.stringify(action);
      if (seen.has(key)) continue;
      seen.add(key);
      if (action.kind === "add-to-cart") {
        const item = engineCategories
          .flatMap((category) => category.items)
          .find((entry) => entry.id === action.itemId);
        if (!item || !item.isAvailable) continue;
        for (let index = 0; index < Math.max(1, action.qty); index += 1) cart.add(item);
      } else if (action.kind === "show-menu") {
        navigate("/menu");
      } else if (action.kind === "go-checkout") {
        navigate("/checkout");
      } else if (action.kind === "go-order") {
        navigate(`/order/${encodeURIComponent(action.slug)}`);
      } else if (action.kind === "set-table") {
        cart.setTableCode(action.code);
      } else if (action.kind === "track-order") {
        navigate("/track");
      }
    }
  }

  function pushExchange(customerText: string, reply: ChatReply) {
    setMessages((current) => [
      ...current,
      { from: "customer", text: customerText },
      { from: "bot", text: reply.text, chips: reply.chips },
    ]);
  }

  function send(message: string) {
    const clean = message.trim();
    if (!clean) return;
    const reply = getChatReply(clean, buildContext());
    pushExchange(clean, reply);
    setQuestion("");
    performActions(reply.actions ?? []);
  }

  function handleChip(chip: ChatChip) {
    const reply = getChatReply(chip.label, buildContext());
    pushExchange(chip.label, reply);
    performActions([chip.action, ...(reply.actions ?? [])]);
  }

  const lastMessage = messages[messages.length - 1];
  const lastChips = lastMessage && lastMessage.from === "bot" ? lastMessage.chips : undefined;

  return (
    <div className="help-widget">
      {open && (
        <section className="help-panel" aria-label="Order assistant">
          <div className="help-panel-head"><span className="help-avatar"><Coffee size={16} /></span><div><b>{help?.cafeName ?? cafe?.name ?? "Order assistant"}</b><small>Order assistant</small></div><button onClick={() => setOpen(false)} aria-label="Close order assistant"><X size={18} /></button></div>
          <div className="help-messages" ref={messagesRef} aria-live="polite">
            {loading && <p className="help-message">Loading cafe help...</p>}
            {!cafe?.slug && <p className="help-message">Cafe details are unavailable, so the live menu can't be loaded.</p>}
            {error && <p className="help-message" role="alert">{error}</p>}
            {messages.map((message, index) => <p className={message.from === "customer" ? "help-message user-message" : "help-message"} key={`${index}-${message.text}`}>{message.text}</p>)}
            {lastChips && lastChips.length > 0 && (
              <div className="help-quick">
                {lastChips.map((chip) => (
                  <button type="button" key={chip.label} onClick={() => handleChip(chip)}>{chip.label}</button>
                ))}
              </div>
            )}
          </div>
          <form className="help-input" onSubmit={(event) => { event.preventDefault(); send(question); }}>
            <input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about the menu, prices, or how to order..." aria-label="Ask the order assistant" />
            <button aria-label="Send message" disabled={!question.trim()}><Send size={16} /></button>
          </form>
          <div className="help-footnote">Order assistant · answers from the live menu</div>
        </section>
      )}
      <button className="help-trigger" onClick={() => setOpen((value) => !value)} aria-label={open ? "Close help" : "Open order help"}>
        {open ? <X size={19} /> : <><MessageCircle size={18} /><span>Need a hand?</span></>}
      </button>
    </div>
  );
}
