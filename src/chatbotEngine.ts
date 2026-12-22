import type { Cafe, MenuCategory, MenuItem } from "./types";

export type ChatAction =
  | { kind: "add-to-cart"; itemId: string; qty: number }
  | { kind: "show-menu" }
  | { kind: "go-checkout" }
  | { kind: "go-order"; slug: string }
  | { kind: "set-table"; code: string }
  | { kind: "track-order" };

export type ChatChip = { label: string; action: ChatAction };

export type ChatReply = {
  text: string;
  chips?: ChatChip[];
  actions?: ChatAction[];
};

export type ChatFaqAnswer = { question: string; answer: string };

export type ChatCartLine = { item: MenuItem; quantity: number };

export type ChatContext = {
  cafe: Cafe | null;
  categories: MenuCategory[];
  cartLines: ChatCartLine[];
  tableCode: string;
  faqAnswers?: ChatFaqAnswer[];
  orderExists?: boolean;
};

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function toTokens(value: string): string[] {
  return normalize(value).split(" ").filter(Boolean);
}

function singular(word: string): string {
  if (word.length > 3 && word.endsWith("es") && !/(ss|us|is)es$/.test(word)) {
    return word.slice(0, -2);
  }
  if (word.length > 3 && word.endsWith("s") && !/(ss|us|is)$/.test(word)) {
    return word.slice(0, -1);
  }
  return word;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function formatPrice(amount: number, currency?: string): string {
  if (!currency) return String(amount);
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount}`;
  }
}

function cafeLabel(context: ChatContext): string {
  return context.cafe?.name?.trim() || "Cafe";
}

function allItems(context: ChatContext): MenuItem[] {
  return context.categories.flatMap((category) => category.items);
}

function listNames(names: string[]): string {
  if (names.length === 0) return "";
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/* ------------------------------------------------------------------ */
/* item / category matching                                            */
/* ------------------------------------------------------------------ */

type ItemMatch = { item: MenuItem; score: number };

function matchItems(message: string, items: MenuItem[]): ItemMatch[] {
  const messageTokens = new Set(toTokens(message).map(singular));
  const matches: ItemMatch[] = [];
  for (const item of items) {
    const name = normalize(item.name);
    if (!name) continue;
    const nameTokens = toTokens(item.name).map(singular);
    let score = 0;
    if (nameTokens.length > 0 && nameTokens.every((token) => messageTokens.has(token))) {
      score = 4;
    } else if (
      nameTokens.length > 0 &&
      nameTokens.every((token) =>
        [...messageTokens].some(
          (other) => other === token || other === `${token}s` || other === `${token}es`,
        ),
      )
    ) {
      score = 3;
    } else if (nameTokens.length > 1) {
      const overlap = nameTokens.filter((token) => messageTokens.has(token)).length;
      if (overlap / nameTokens.length >= 0.5) score = 1;
    }
    if (score > 0) matches.push({ item, score });
  }
  return matches.sort(
    (left, right) => right.score - left.score || left.item.name.localeCompare(right.item.name),
  );
}

function findCategory(message: string, categories: MenuCategory[]): MenuCategory | null {
  const norm = normalize(message);
  let best: { category: MenuCategory; length: number } | null = null;
  for (const category of categories) {
    const name = normalize(category.name);
    if (name.length < 3) continue;
    if (new RegExp(`\\b${escapeRegExp(name)}\\b`).test(norm)) {
      if (!best || name.length > best.length) best = { category, length: name.length };
    }
  }
  return best ? best.category : null;
}

/* ------------------------------------------------------------------ */
/* patterns                                                            */
/* ------------------------------------------------------------------ */

const PRICE_RE =
  /\b(how much|price|prices|pricing|cost|costs|kitna|rate|rates|expensive|cheap|tell me about|whats the price|what does .* cost)\b/;
const TRACK_RE = /\b(track|tracking|status|update|updates|wheres|where is|where has|progress)\b/;
const PAY_RE =
  /\b(checkout|check out|pay|paying|payment|payments|razorpay|stripe|upi|card|cards|wallet|cash)\b/;
const DIET_RE =
  /\b(veg|vegetarian|vegan|nonveg|non veg|non-veg|meat|chicken|paneer|halal|kosher|gluten|allergen|allergy|dairy|nut allergy|egg)\b/;
const GREETING_RE =
  /^(hi|hii|hello|hey|yo|namaste|namaskar|hola|hallo|hiya|good (morning|afternoon|evening|day))\b/;
const SMALLTALK_RE = /^(thanks|thank you|thankyou|ty|bye|goodbye|see you|see ya|cya|cheers)\b/;
const HOWARE_RE = /^(how are you|how r you|how are u|hows it going|how is it going|whats up|sup)\b/;
const BENIGN_AFTER_GREETING =
  /^(there|friend|team|everyone|cafe|how are you|hows it going|whats up|how do you do|thanks|thank you|bye|goodbye|see you|ok|okay|yes|please|help|there)\b/;
const START_REQUEST_VERB =
  /^(add|order|get|bring|serve|give me|get me|bring me|i want|iwant|id like|ill have|would like|can i get|can i have|can i|let me|grab|take me|take)\b/;
const ANY_REQUEST_VERB =
  /\b(add|order|bring|serve|give me|get me|bring me|i want|iwant|id like|ill have|would like|can i get|can i have|let me get|grab|want|need)\b/;
const INTERROGATIVE_START =
  /^(what|which|why|when|where|who|how|is|are|was|were|do|does|did|should|would|could|can|tell|explain|does)\b/;
const REPEAT_RE = /^(add|plus)?\s*(one|1)?\s*(more|again)\b|^one more$|^same again$|^another one$/;
const BROWSE_RE =
  /\b(menu|browse|full list|show (me )?(the )?(full )?(items|list)|list (all |the )?(items|menu)|what do you have|what have you got|whats available|what can i get|show me what you (have|got))\b/;
const BARE_STOPWORDS = new Set([
  "a", "an", "the", "and", "or", "of", "to", "for", "in", "on", "with", "please",
  "thanks", "thank", "you", "me", "my", "i", "is", "are", "do", "does", "did",
  "what", "which", "whats", "that", "this", "it", "at", "be", "can", "could",
  "would", "should", "have", "has", "some", "one", "more", "another", "add",
  "order", "get", "now", "today", "also", "from", "yeah", "ok", "sure", "hi",
  "hey", "hello", "want", "to", "today",
]);

const WORD_NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
  seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};

type ParsedQuantity = { qty: number; found: boolean };

function parseQuantity(message: string): ParsedQuantity {
  const clean = normalize(message);
  const xMatch = clean.match(/\b(\d{1,2})\s*x\b/);
  if (xMatch) return { qty: Math.min(12, Math.max(1, parseInt(xMatch[1], 10))), found: true };
  const digitMatch = clean.match(/\b(\d{1,2})\b/);
  if (digitMatch) return { qty: Math.min(12, Math.max(1, parseInt(digitMatch[1], 10))), found: true };
  const word = toTokens(clean).find((token) =>
    Object.prototype.hasOwnProperty.call(WORD_NUMBERS, token),
  );
  if (word) return { qty: WORD_NUMBERS[word], found: true };
  return { qty: 1, found: false };
}

function isBareItemMessage(message: string, matches: ItemMatch[]): boolean {
  const messageTokens = toTokens(message).filter((token) => !BARE_STOPWORDS.has(token));
  if (messageTokens.length === 0) return false;
  return matches.some((match) => {
    const nameTokens = new Set(toTokens(match.item.name).map(singular));
    return messageTokens.every((token) => nameTokens.has(token));
  });
}

/* ------------------------------------------------------------------ */
/* FAQ fallback                                                        */
/* ------------------------------------------------------------------ */

function matchFaq(message: string, answers: ChatFaqAnswer[]): ChatFaqAnswer | null {
  const words = normalize(message).split(" ").filter((word) => word.length > 2);
  if (words.length === 0) return null;
  let best: { entry: ChatFaqAnswer; score: number } | null = null;
  for (const entry of answers) {
    const text = `${entry.question} ${entry.answer}`.toLowerCase();
    const score = words.reduce(
      (total, word) => total + (text.includes(word) ? 1 : 0),
      0,
    );
    if (score > 0 && (!best || score > best.score)) best = { entry, score };
  }
  return best ? best.entry : null;
}

/* ------------------------------------------------------------------ */
/* reply builders                                                      */
/* ------------------------------------------------------------------ */

function greetingReply(context: ChatContext): ChatReply {
  return {
    text: `Hi! I'm the ${cafeLabel(context)} order assistant. Ask me about the menu, prices, or how to order.`,
    chips: [
      { label: "Show menu", action: { kind: "show-menu" } },
      { label: "What's popular?", action: { kind: "show-menu" } },
      { label: "How do I order?", action: { kind: "show-menu" } },
      { label: "Track my order", action: { kind: "track-order" } },
    ],
  };
}

function categoryReply(category: MenuCategory, context: ChatContext): ChatReply {
  const currency = context.cafe?.currency;
  const shown = category.items.slice(0, 6);
  const lines = shown.map(
    (item) =>
      `• ${item.name} — ${formatPrice(item.price, currency)}${item.isAvailable ? "" : " (sold out)"}`,
  );
  const extra = category.items.length - shown.length;
  const text = [
    `Here's what's in ${category.name}:`,
    ...lines,
    ...(extra > 0 ? [`+${extra} more on the menu.`] : []),
  ].join("\n");
  const chips: ChatChip[] = [];
  const firstAvailable = category.items.find((item) => item.isAvailable);
  if (firstAvailable) {
    chips.push({
      label: `Add ${firstAvailable.name}`,
      action: { kind: "add-to-cart", itemId: firstAvailable.id, qty: 1 },
    });
  }
  chips.push({ label: "Show menu", action: { kind: "show-menu" } });
  return { text, chips };
}

function cartReply(context: ChatContext): ChatReply {
  if (context.cartLines.length === 0) {
    return {
      text: "Your bag is empty. Add something tasty from the menu first.",
      chips: [{ label: "Show menu", action: { kind: "show-menu" } }],
    };
  }
  const currency = context.cafe?.currency;
  const lines = context.cartLines.map(
    (line) => `• ${line.quantity} × ${line.item.name} — ${formatPrice(line.item.price * line.quantity, currency)}`,
  );
  const subtotal = context.cartLines.reduce(
    (total, line) => total + line.item.price * line.quantity,
    0,
  );
  const text = ["Your bag:", ...lines, `Subtotal: ${formatPrice(subtotal, currency)}`].join("\n");
  return {
    text,
    chips: [
      { label: "Go to checkout", action: { kind: "go-checkout" } },
      { label: "Show menu", action: { kind: "show-menu" } },
    ],
  };
}

/* ------------------------------------------------------------------ */
/* engine                                                              */
/* ------------------------------------------------------------------ */

export function getChatReply(message: string, context: ChatContext): ChatReply {
  const clean = normalize(message);
  const items = allItems(context);
  const faqAnswers = context.faqAnswers ?? [];

  if (!clean) {
    return {
      text: "Ask me about the menu, prices, your bag or how to order.",
      chips: [{ label: "Show menu", action: { kind: "show-menu" } }],
    };
  }

  /* 1. greeting + smalltalk -------------------------------------- */
  if (SMALLTALK_RE.test(clean) && toTokens(clean).length <= 4) {
    return {
      text: "You're welcome — I'm here whenever you need help with the menu, prices or your order.",
      chips: [
        { label: "Show menu", action: { kind: "show-menu" } },
        { label: "How do I order?", action: { kind: "show-menu" } },
      ],
    };
  }
  if (HOWARE_RE.test(clean) && toTokens(clean).length <= 4) {
    return {
      text: "Doing great, thanks! I can help you browse the menu, check prices and place an order.",
      chips: [
        { label: "Show menu", action: { kind: "show-menu" } },
        { label: "What's popular?", action: { kind: "show-menu" } },
      ],
    };
  }
  if (GREETING_RE.test(clean)) {
    const rest = clean.replace(GREETING_RE, "").trim();
    if (rest === "" || BENIGN_AFTER_GREETING.test(rest)) return greetingReply(context);
  }

  /* 2. add to cart / order intent -------------------------------- */
  const priceAsked = PRICE_RE.test(clean);
  const trackAsked = TRACK_RE.test(clean);
  const isQuestion = clean.includes("?") || INTERROGATIVE_START.test(clean);
  const quantity = parseQuantity(clean);
  const strongMatches = matchItems(clean, items).filter((match) => match.score >= 2);

  if (!priceAsked && !trackAsked) {
    // "add one more" style repeat request
    if (REPEAT_RE.test(clean) && !strongMatches.length) {
      if (context.cartLines.length === 0) {
        return {
          text: "Your bag is empty — tell me what you'd like, or pick it from the menu.",
          chips: [{ label: "Show menu", action: { kind: "show-menu" } }],
        };
      }
      const last = context.cartLines[context.cartLines.length - 1];
      return {
        text: `Adding one more ${last.item.name} — ${formatPrice(last.item.price, context.cafe?.currency)}.`,
        actions: [{ kind: "add-to-cart", itemId: last.item.id, qty: 1 }],
        chips: [
          { label: "View cart", action: { kind: "go-checkout" } },
          { label: "Show menu", action: { kind: "show-menu" } },
        ],
      };
    }

    const verbMatched = isQuestion ? START_REQUEST_VERB.test(clean) : ANY_REQUEST_VERB.test(clean);
    const bareMatched = !isQuestion && isBareItemMessage(clean, strongMatches);
    const moreRequested = /\bmore\b/.test(clean);
    const shouldAdd =
      strongMatches.length > 0 && (verbMatched || quantity.found || bareMatched || moreRequested);

    if (shouldAdd) {
      const match = strongMatches[0];
      if (strongMatches.length > 1) {
        const chips: ChatChip[] = strongMatches.slice(0, 3).map((entry) => ({
          label: `Add ${entry.item.name}`,
          action: { kind: "add-to-cart", itemId: entry.item.id, qty: 1 },
        }));
        chips.push({ label: "Show menu", action: { kind: "show-menu" } });
        return {
          text: `I found a few matches: ${listNames(strongMatches.slice(0, 3).map((entry) => entry.item.name))}. Which one would you like?`,
          chips,
        };
      }
      if (!match.item.isAvailable) {
        return {
          text: `Sorry, ${match.item.name} is sold out right now. Want to see what's available instead?`,
          chips: [{ label: "Show menu", action: { kind: "show-menu" } }],
        };
      }
      const currency = context.cafe?.currency;
      return {
        text: `Adding ${quantity.qty} × ${match.item.name} — ${formatPrice(match.item.price, currency)} each.`,
        actions: [{ kind: "add-to-cart", itemId: match.item.id, qty: quantity.qty }],
        chips: [
          { label: "Add one more", action: { kind: "add-to-cart", itemId: match.item.id, qty: 1 } },
          { label: "View cart", action: { kind: "go-checkout" } },
          { label: "Show menu", action: { kind: "show-menu" } },
        ],
      };
    }

    // nothing matched: offer close names
    if (
      (verbMatched || quantity.found || bareMatched) &&
      items.length > 0 &&
      !BROWSE_RE.test(clean)
    ) {
      const suggestions = matchItems(clean, items)
        .filter((entry) => entry.score >= 1)
        .slice(0, 2)
        .map((entry) => entry.item);
      const asked = message.trim().replace(/[.?!]+$/, "");
      const text =
        suggestions.length > 0
          ? `I couldn't find "${asked}" on the menu. Did you mean ${listNames(suggestions.map((entry) => entry.name))}?`
          : `I couldn't find "${asked}" on the menu. I can show you everything we serve.`;
      const chips: ChatChip[] = suggestions.map((entry) => ({
        label: `Add ${entry.name}`,
        action: { kind: "add-to-cart", itemId: entry.id, qty: 1 },
      }));
      chips.push({ label: "Show menu", action: { kind: "show-menu" } });
      return { text, chips };
    }
  }

  /* 3. menu / browse / popular ----------------------------------- */
  const POPULAR_RE =
    /\b(popular|bestseller|best seller|favourite|favorite|recommend|recommends|suggestion|signature|whats good|what is good|top pick|top picks)\b/;
  if (POPULAR_RE.test(clean)) {
    const picks = items.filter((item) => item.isAvailable).slice(0, 3);
    if (picks.length > 0) {
      const text = `Top picks right now: ${picks
        .map((item) => `${item.name} — ${formatPrice(item.price, context.cafe?.currency)}`)
        .join(", ")}.`;
      const chips: ChatChip[] = picks.slice(0, 2).map((item) => ({
        label: `Add ${item.name}`,
        action: { kind: "add-to-cart", itemId: item.id, qty: 1 },
      }));
      chips.push({ label: "Show menu", action: { kind: "show-menu" } });
      return { text, chips };
    }
  }
  const BROWSE_MATCHED = BROWSE_RE.test(clean) && !DIET_RE.test(clean);
  if (BROWSE_MATCHED) {
    const names = context.categories.map((category) => category.name);
    if (names.length === 0) {
      return { text: "The menu isn't loaded just yet — give it a second and try again." };
    }
    return {
      text: `Opening the menu — today we've got ${listNames(names)}.`,
      actions: [{ kind: "show-menu" }],
      chips: [{ label: "Show menu", action: { kind: "show-menu" } }],
    };
  }

  /* 4. category query -------------------------------------------- */
  if (!PRICE_RE.test(clean) && !DIET_RE.test(clean)) {
    const category = findCategory(clean, context.categories);
    if (category) return categoryReply(category, context);
  }

  /* 5. price query ------------------------------------------------ */
  if (PRICE_RE.test(clean) && !DIET_RE.test(clean)) {
    const matches = matchItems(clean, items).filter((match) => match.score >= 2);
    const currency = context.cafe?.currency;
    if (matches.length > 0) {
      const shown = matches.slice(0, 3);
      const text =
        shown.length === 1
          ? `${shown[0].item.name} is ${formatPrice(shown[0].item.price, currency)}.`
          : shown
              .map((entry) => `${entry.item.name} — ${formatPrice(entry.item.price, currency)}`)
              .join("\n");
      const chips: ChatChip[] = shown
        .filter((entry) => entry.item.isAvailable)
        .slice(0, 1)
        .map((entry) => ({
          label: `Add ${entry.item.name}`,
          action: { kind: "add-to-cart" as const, itemId: entry.item.id, qty: 1 },
        }));
      chips.push({ label: "Show menu", action: { kind: "show-menu" } });
      return { text, chips };
    }
    const category = findCategory(clean, context.categories);
    if (category && category.items.length > 0) {
      const min = Math.min(...category.items.map((item) => item.price));
      return {
        text: `${category.name} starts at ${formatPrice(min, currency)}. Open the menu for the full list.`,
        actions: [{ kind: "show-menu" }],
        chips: [{ label: "Show menu", action: { kind: "show-menu" } }],
      };
    }
    return {
      text: "I couldn't find that item — I can show you the full menu with prices.",
      chips: [{ label: "Show menu", action: { kind: "show-menu" } }],
    };
  }

  /* 6. vegetarian / dietary -------------------------------------- */
  if (DIET_RE.test(clean)) {
    return {
      text: "I don't have reliable veg/non-veg or allergen info for every item, so please check with the cafe team directly — I'd rather not guess.",
      chips: [{ label: "Show menu", action: { kind: "show-menu" } }],
    };
  }

  /* 7. cart status ------------------------------------------------ */
  const cartMentioned =
    /\b(cart|bag|basket)\b/.test(clean) ||
    (/\bmy order\b/.test(clean) && !trackAsked && !PAY_RE.test(clean));
  if (cartMentioned && !trackAsked && !PAY_RE.test(clean)) return cartReply(context);

  /* 8. checkout / payment ---------------------------------------- */
  if (PAY_RE.test(clean) && !trackAsked) {
    if (context.cartLines.length > 0) {
      return {
        text: `Your bag is ready — head to checkout, choose Razorpay or Stripe (card, UPI and wallets), and your order is placed.`,
        actions: [{ kind: "go-checkout" }],
        chips: [{ label: "Show menu", action: { kind: "show-menu" } }],
      };
    }
    return {
      text: "Your bag is empty — add a few items first. At checkout you can pay securely with Razorpay or Stripe (card, UPI and wallets).",
      chips: [
        { label: "Show menu", action: { kind: "show-menu" } },
        { label: "How do I order?", action: { kind: "show-menu" } },
      ],
    };
  }

  /* 9. order tracking -------------------------------------------- */
  if (trackAsked) {
    const live = context.orderExists
      ? " Live updates stream in on that page automatically."
      : "";
    return {
      text: `Open the tracking page to follow it live: the order is received, then Preparing, then Ready for you.${live}`,
      actions: [{ kind: "track-order" }],
      chips: [{ label: "Show menu", action: { kind: "show-menu" } }],
    };
  }

  /* 10. how to order (step by step) ------------------------------ */
  const HOW_RE =
    /\b(how (do|can|should|to) (i|we|you) order|how to order|ordering steps|step by step|steps|how does (it|this|ordering) work|whats the process|what is the process|guide me|ordering process)\b/;
  if (HOW_RE.test(clean)) {
    return {
      text: [
        "Ordering takes 4 simple steps:",
        "1. Browse the menu and pick what you'd like",
        "2. Add items to your bag",
        "3. Checkout and pay with Razorpay or Stripe",
        "4. Note your order number and track it live",
      ].join("\n"),
      actions: [{ kind: "show-menu" }],
      chips: [
        { label: "Show menu", action: { kind: "show-menu" } },
        { label: "Track my order", action: { kind: "track-order" } },
      ],
    };
  }

  /* 11. table / QR ------------------------------------------------ */
  if (/\b(table|qr|qrcode|scan|scanned|seat|order screen)\b/.test(clean)) {
    if (clean === "open order screen") {
      return {
        text: "Opening the order screen for you.",
        actions: context.cafe ? [{ kind: "go-order", slug: context.cafe.slug }] : [],
        chips: [{ label: "Show menu", action: { kind: "show-menu" } }],
      };
    }
    const codeMatch = clean.match(/\btable\s*(?:is|number|no|code)?\s*#?\s*([a-z0-9]{1,12})\b/);
    const rawCode = codeMatch ? codeMatch[1] : "";
    const stopCodes = new Set([
      "menu", "qr", "qrcode", "code", "number", "the", "is", "my", "for", "where",
      "what", "which", "please", "order", "screen", "scan", "a", "of", "to", "on",
      "in", "and", "or", "no",
    ]);
    const code =
      rawCode && !stopCodes.has(rawCode) && (/\d/.test(rawCode) || rawCode.length <= 3)
        ? rawCode
        : "";
    if (code) {
      return {
        text: `Got it — table ${code.toUpperCase()} is set for your order.`,
        actions: [{ kind: "set-table", code: code.toUpperCase() }],
        chips: [
          { label: "Show menu", action: { kind: "show-menu" } },
          { label: "Open order screen", action: context.cafe ? { kind: "go-order", slug: context.cafe.slug } : { kind: "show-menu" } },
        ],
      };
    }
    const tableNote = context.tableCode
      ? ` You're set for table ${context.tableCode}.`
      : "";
    const qrChips: ChatChip[] = context.cafe
      ? [
          { label: "Open order screen", action: { kind: "go-order", slug: context.cafe.slug } },
          { label: "Show menu", action: { kind: "show-menu" } },
        ]
      : [{ label: "Show menu", action: { kind: "show-menu" } }];
    return {
      text: `The QR code on your table opens this order screen and fills in your table automatically.${tableNote}`,
      chips: qrChips,
    };
  }

  /* 12. published cafe help (FAQ fallback) ----------------------- */
  const faqMatch = matchFaq(message, faqAnswers);
  if (faqMatch) {
    return { text: faqMatch.answer };
  }

  /* 13. fallback -------------------------------------------------- */
  return {
    text: "Sorry, I didn't catch that — I can help with the menu, prices, your bag, payments and order tracking.",
    chips: [
      { label: "Show menu", action: { kind: "show-menu" } },
      { label: "How do I order?", action: { kind: "show-menu" } },
      { label: "Track my order", action: { kind: "track-order" } },
    ],
  };
}
