import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  Clock3,
  Coffee,
  CreditCard,
  Leaf,
  LogIn,
  LogOut,
  LoaderCircle,
  Menu as MenuIcon,
  MessageCircle,
  Minus,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Send,
  ShieldCheck,
  ShoppingBag,
  Store,
  X,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Link,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  api,
  connectToOrderHub,
  getGuestAccessToken,
  getAccessToken,
  getAuthClaims,
  setAccessToken,
  storeGuestAccessToken,
  subscribeToCafe,
  subscribeToOrder,
} from "./api";
import { appConfig } from "./config";
import {
  getChatReply,
  type ChatAction,
  type ChatChip,
  type ChatContext,
  type ChatReply,
} from "./chatbotEngine";
import { openRazorpayCheckout } from "./razorpay";
import type {
  Cafe,
  CafeHelpResponse,
  CafeSettings,
  CafeSummary,
  CafeTable,
  CafeTableContext,
  MenuCategory,
  MenuItem,
  Order,
  PublicTable,
  OrderStatus,
  OrderStatusChanged,
  PaymentMethod,
  PaymentProvider,
  PaymentSession,
  UpiPaymentIntent,
  AdminMenuItem,
  StaffAccount,
} from "./types";

type SiteState = {
  cafe: Cafe | null;
  cafes: CafeSummary[];
  selectedCafeSlug: string;
  selectCafe: (slug: string) => void;
  discoveryLoading: boolean;
  discoveryError: string | null;
  publicCafeDiscovery: boolean;
  requiresCafeSelection: boolean;
  categories: MenuCategory[];
  loading: boolean;
  error: string | null;
  reload: () => void;
};

const SiteContext = createContext<SiteState | null>(null);

type CartLine = { item: MenuItem; quantity: number };
type CartState = {
  lines: CartLine[];
  count: number;
  subtotal: number;
  tableCode: string;
  add: (item: MenuItem) => void;
  decrement: (itemId: string) => void;
  setTableCode: (code: string) => void;
  clear: () => void;
};

const CartContext = createContext<CartState | null>(null);

function useSite(): SiteState {
  const context = useContext(SiteContext);
  if (!context) throw new Error("useSite must be used inside SiteProvider");
  return context;
}

function useCart(): CartState {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used inside CartProvider");
  return context;
}

function SiteProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const slugMatch = location.pathname.match(/^\/order\/([^/]+)/);
  const routeCafeSlug = slugMatch ? decodeURIComponent(slugMatch[1]) : "";
  const [cafes, setCafes] = useState<CafeSummary[]>([]);
  const [selectedCafeSlug, setSelectedCafeSlug] = useState("");
  const shouldDiscoverCafes =
    !routeCafeSlug &&
    (!appConfig.defaultCafeSlug || location.pathname === "/staff/signup");
  const slug = routeCafeSlug || appConfig.defaultCafeSlug || selectedCafeSlug;
  const [cafe, setCafe] = useState<Cafe | null>(null);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [discoveryLoading, setDiscoveryLoading] = useState(shouldDiscoverCafes);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const reload = useCallback(() => setRefreshKey((key) => key + 1), []);

  useEffect(() => {
    let active = true;
    if (!shouldDiscoverCafes) {
      setDiscoveryLoading(false);
      setDiscoveryError(null);
      setCafes([]);
      return () => { active = false; };
    }

    setDiscoveryLoading(true);
    setDiscoveryError(null);
    void api.getPublicCafes()
      .then((result) => {
        if (!active) return;
        const activeCafes = result.filter((entry) => entry.isActive);
        setCafes(activeCafes);
        setSelectedCafeSlug((current) => {
          if (current && activeCafes.some((entry) => entry.slug === current)) return current;
          return activeCafes.length === 1 ? activeCafes[0].slug : "";
        });
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setCafes([]);
        setDiscoveryError(cause instanceof Error ? cause.message : "Could not discover available cafes.");
      })
      .finally(() => {
        if (active) setDiscoveryLoading(false);
      });

    return () => { active = false; };
  }, [refreshKey, shouldDiscoverCafes]);

  useEffect(() => {
    let active = true;
    if (!slug) {
      setCafe(null);
      setCategories([]);
      setLoading(false);
      setError(null);
      return () => {
        active = false;
      };
    }

    setLoading(true);
    setError(null);
    Promise.all([api.getCafe(slug), api.getMenu(slug)])
      .then(([nextCafe, menu]) => {
        if (!active) return;
        setCafe(nextCafe);
        setCategories(menu.categories);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setCafe(null);
        setCategories([]);
        setError(
          cause instanceof Error
            ? cause.message
            : "The cafe menu could not be loaded.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug, refreshKey]);

  const value = useMemo(
    () => ({
      cafe,
      cafes,
      selectedCafeSlug,
      selectCafe: setSelectedCafeSlug,
      discoveryLoading,
      discoveryError,
      publicCafeDiscovery: shouldDiscoverCafes,
      requiresCafeSelection:
        shouldDiscoverCafes && cafes.length > 1 && !selectedCafeSlug,
      categories,
      loading,
      error,
      reload,
    }),
    [
      cafe,
      cafes,
      selectedCafeSlug,
      discoveryLoading,
      discoveryError,
      shouldDiscoverCafes,
      categories,
      loading,
      error,
      reload,
    ],
  );
  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>;
}

function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [tableCode, setTableCode] = useState("");
  const add = useCallback((item: MenuItem) => {
    setLines((current) => {
      const existing = current.find((line) => line.item.id === item.id);
      if (existing) {
        return current.map((line) =>
          line.item.id === item.id ? { ...line, quantity: line.quantity + 1 } : line,
        );
      }
      return [...current, { item, quantity: 1 }];
    });
  }, []);
  const decrement = useCallback((itemId: string) => {
    setLines((current) =>
      current
        .map((line) =>
          line.item.id === itemId ? { ...line, quantity: line.quantity - 1 } : line,
        )
        .filter((line) => line.quantity > 0),
    );
  }, []);
  const clear = useCallback(() => {
    setLines([]);
    setTableCode("");
  }, []);
  const value = useMemo(
    () => ({
      lines,
      count: lines.reduce((total, line) => total + line.quantity, 0),
      subtotal: lines.reduce(
        (total, line) => total + line.item.price * line.quantity,
        0,
      ),
      tableCode,
      add,
      decrement,
      setTableCode,
      clear,
    }),
    [lines, tableCode, add, decrement, setTableCode, clear],
  );
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

function money(amount: number, currency?: string): string {
  try {
    if (!currency) return new Intl.NumberFormat().format(amount);
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return currency ? `${currency} ${amount.toFixed(2)}` : amount.toFixed(2);
  }
}

function App() {
  return (
    <SiteProvider>
      <CartProvider>
        <AppFrame />
      </CartProvider>
    </SiteProvider>
  );
}

function AppFrame() {
  const { cafe } = useSite();
  useEffect(() => {
    document.title = cafe?.name ? `${cafe.name} — Cafe ordering` : "Cafe ordering";
  }, [cafe?.name]);
  return (
    <>
      <Header />
      <main>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/menu" element={<MenuPage />} />
          <Route path="/order/:cafeSlug" element={<MenuPage scanMode />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/track/:orderId?" element={<OrderTrackingPage />} />
          <Route path="/staff/login" element={<StaffLoginPage />} />
          <Route path="/staff/signup" element={<StaffSignupPage />} />
          <Route path="/manager" element={<ManagerPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
      <Footer cafe={cafe} />
      <HelpWidget />
    </>
  );
}

function Header() {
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
          <Link onClick={() => setOpen(false)} to="/manager">For the team</Link>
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

function CafeSetupState() {
  return (
    <div className="empty-state section-wrap cafe-setup-state">
      <span className="empty-state-mark"><Coffee size={25} /></span>
      <div className="eyebrow"><span className="eyebrow-line" /> Cafe setup</div>
      <h1>No active <em>cafes yet.</em></h1>
      <p>A Super Admin needs to sign in and create or activate a cafe before its menu can be shown here.</p>
      <Link className="button button-dark" to="/staff/login">Super Admin sign in <ArrowRight size={15} /></Link>
    </div>
  );
}

function CafeSelectionState() {
  const { cafes, selectedCafeSlug, selectCafe } = useSite();
  return (
    <div className="empty-state section-wrap cafe-setup-state">
      <span className="empty-state-mark"><Store size={25} /></span>
      <div className="eyebrow"><span className="eyebrow-line" /> Choose a cafe</div>
      <h1>Where are you <em>ordering from?</em></h1>
      <p>Select one of the active cafes to see its current menu.</p>
      <label className="cafe-selector">
        <span>Cafe</span>
        <select value={selectedCafeSlug} onChange={(event) => selectCafe(event.target.value)}>
          <option value="">Select a cafe</option>
          {cafes.map((entry) => <option value={entry.slug} key={entry.cafeId}>{entry.name}</option>)}
        </select>
      </label>
    </div>
  );
}

function CafeSwitcher() {
  const { cafes, selectedCafeSlug, selectCafe } = useSite();
  const cart = useCart();
  if (cafes.length < 2) return null;
  return (
    <div className="cafe-switcher" aria-label="Cafe selection">
      <label className="cafe-selector">
        <span>Ordering from</span>
        <select value={selectedCafeSlug} onChange={(event) => {
          cart.clear();
          selectCafe(event.target.value);
        }}>
          {cafes.map((entry) => <option value={entry.slug} key={entry.cafeId}>{entry.name}</option>)}
        </select>
      </label>
    </div>
  );
}

function HomePage() {
  const site = useSite();
  const { cafe, categories, loading } = site;
  const navigate = useNavigate();
  const slug = cafe?.slug ?? appConfig.defaultCafeSlug;
  const menuItems = categories.flatMap((category) => category.items);
  const imagedItems = menuItems.filter((item) => Boolean(mediaUrl(item.imageUrl)));
  const featured = (imagedItems.length >= 3 ? imagedItems : menuItems).slice(0, 3);
  const cafeImage =
    mediaUrl(cafe?.coverImageUrl) ??
    menuItems.map((item) => mediaUrl(item.imageUrl)).find(Boolean) ??
    null;
  const storyImage =
    menuItems
      .map((item) => mediaUrl(item.imageUrl))
      .find((url) => url && url !== cafeImage) ??
    cafeImage;

  if (site.discoveryLoading && site.publicCafeDiscovery && !site.cafes.length) {
    return <div className="section-wrap discovery-state"><LoadingCard label="Finding available cafes" /></div>;
  }
  if (site.discoveryError) {
    return <div className="section-wrap discovery-state"><ErrorCard message={site.discoveryError} onRetry={site.reload} /></div>;
  }
  if (site.publicCafeDiscovery && !site.cafes.length) {
    return <CafeSetupState />;
  }
  if (site.requiresCafeSelection) {
    return <CafeSelectionState />;
  }
  if (loading) {
    return <div className="section-wrap discovery-state"><LoadingCard label="Loading cafe details" /></div>;
  }
  if (site.error) {
    return <div className="section-wrap discovery-state"><ErrorCard message={site.error} onRetry={site.reload} /></div>;
  }

  return (
    <div className="lp-landing">
      <CafeSwitcher />

      <section className="lp-hero">
        <div className="lp-hero-media">
          {cafeImage && <img src={cafeImage} alt="" />}
        </div>
        <div className="lp-hero-inner">
          <div className="lp-hero-copy">
            <div className="lp-kicker lp-kicker-light"><span /> Art of slow brewing</div>
            <h1>
              {cafe?.name ?? "Cafe"}
              <span className="lp-hero-accent">at your table.</span>
            </h1>
            {(cafe?.promotionalText || cafe?.description) && (
              <p className="lp-hero-lede">{cafe.promotionalText || cafe.description}</p>
            )}
            <div className="lp-hero-actions">
              <button className="lp-pill lp-pill-gold" disabled={!slug} onClick={() => navigate(`/order/${slug}`)}>
                Browse the menu <ArrowRight size={16} />
              </button>
              <a className="lp-pill lp-pill-ghost" href="#lp-signature">
                Explore dishes <ArrowDown size={15} />
              </a>
            </div>
          </div>
          <div className="lp-hero-visual" aria-hidden="true">
            {storyImage && <div className="lp-hero-medallion"><img src={storyImage} alt="" /></div>}
            <div className="lp-hero-seal"><Coffee size={20} strokeWidth={1.7} /></div>
          </div>
        </div>
        <div className="lp-hero-strip">
          <div className="lp-hero-strip-inner">
            <div className="lp-strip-item"><span className="lp-strip-icon"><Coffee size={16} /></span><div><b>Live menu</b><small>{menuItems.length} items from the cafe</small></div></div>
            <div className="lp-strip-item"><span className="lp-strip-icon"><QrCode size={16} /></span><div><b>Table-side ordering</b><small>Scan your table QR and settle in</small></div></div>
            <div className="lp-strip-item"><span className="lp-strip-icon"><Clock3 size={16} /></span><div><b>Track every step</b><small>Live status and kitchen ETA</small></div></div>
          </div>
        </div>
      </section>

      <section className="lp-signature" id="lp-signature">
        <div className="lp-container">
          <div className="lp-section-head">
            <div>
              <div className="lp-kicker"><span /> From the current menu</div>
              <h2>Signature <span>selections.</span></h2>
            </div>
            <Link className="lp-arrow-link lp-desktop-only" to="/menu">View all dishes <ArrowUpRight size={16} /></Link>
          </div>
          {loading ? (
            <LoadingCard label="Finding the menu" />
          ) : featured.length ? (
            <div className="lp-dish-grid">
              {featured.map((item, index) => (
                <article className={`lp-dish lp-dish-${index + 1}`} key={item.id}>
                  <div className={mediaUrl(item.imageUrl) ? "lp-dish-media" : "lp-dish-media lp-dish-placeholder"}>
                    {mediaUrl(item.imageUrl) ? (
                      <img src={mediaUrl(item.imageUrl) ?? undefined} alt="" loading="lazy" />
                    ) : (
                      <span className="lp-dish-monogram">{item.name.charAt(0)}</span>
                    )}
                    <span className="lp-dish-index">0{index + 1}</span>
                    <span className="lp-dish-price">{money(item.price, cafe?.currency)}</span>
                  </div>
                  <div className="lp-dish-body">
                    <div>
                      <h3>{item.name}</h3>
                      <p>{item.description}</p>
                    </div>
                    <Link className="lp-round-link" to="/menu" aria-label={`Explore ${item.name}`}>
                      <ArrowUpRight size={16} />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="lp-empty-menu">
              <Coffee size={24} />
              <p>The menu will appear here once the cafe service is connected.</p>
              <Link className="lp-arrow-link" to="/menu">Open menu <ArrowRight size={15} /></Link>
            </div>
          )}
          <Link className="lp-arrow-link lp-mobile-only" to="/menu">View all dishes <ArrowRight size={15} /></Link>
        </div>
      </section>

      <section className="lp-table" id="lp-table">
        <div className="lp-table-grid">
          <div className="lp-table-media">
            {cafeImage && <img src={cafeImage} alt="" loading="lazy" />}
            <div className="lp-table-badge"><QrCode size={24} /><span>Table ordering</span></div>
          </div>
          <div className="lp-table-copy">
            <div className="lp-kicker lp-kicker-light"><span /> Table ordering</div>
            <h2>Order from <span>your table.</span></h2>
            <p>Scan the cafe QR code to link a table to your order. Follow every update from the kitchen with an estimated ready time, right on your phone.</p>
            <button className="lp-pill lp-pill-cream" disabled={!slug} onClick={() => navigate(`/order/${slug}`)}>
              Start an order <ArrowRight size={16} />
            </button>
            <div className="lp-table-note"><QrCode size={15} /> Scan at the cafe to add your table</div>
          </div>
        </div>
      </section>

      <section className="lp-story section-wrap" id="story">
        <div className="lp-story-copy">
          <div className="lp-kicker"><span /> About this cafe</div>
          <h2>{cafe?.name ?? "Cafe"}<br /><span>the details.</span></h2>
          {cafe?.description && <p className="lp-story-lede">{cafe.description}</p>}
          <div className="lp-story-values">
            <div><span className="lp-value-icon"><Leaf size={17} /></span><div><b>Fresh from the kitchen</b><small>Every item comes straight from the cafe’s live menu.</small></div></div>
            <div><span className="lp-value-icon"><QrCode size={17} /></span><div><b>Effortless table service</b><small>Your table stays linked from first order to final sip.</small></div></div>
            <div><span className="lp-value-icon"><Clock3 size={17} /></span><div><b>Always in the loop</b><small>Real-time updates and ETA as your order moves.</small></div></div>
          </div>
          <Link className="lp-arrow-link" to="/menu">View the menu <ArrowRight size={15} /></Link>
        </div>
        <div className="lp-story-visual">
          {storyImage && <img src={storyImage} alt="" loading="lazy" />}
          <div className="lp-story-caption"><span>01</span> Cafe image</div>
        </div>
      </section>

      <section className="lp-closing">
        {cafeImage && <img className="lp-closing-image" src={cafeImage} alt="" loading="lazy" />}
        <div className="lp-closing-inner">
          <div className="lp-kicker lp-kicker-light"><span /> Ready when you are</div>
          <h2>{cafe?.promotionalText ? <span>{cafe.promotionalText}</span> : <>Ready to <span>order?</span></>}</h2>
          {slug && <Link to={`/order/${slug}`} className="lp-pill lp-pill-gold">Browse and order <ArrowRight size={16} /></Link>}
        </div>
      </section>
    </div>
  );
}

function MenuPage({ scanMode = false }: { scanMode?: boolean }) {
  const site = useSite();
  const { cafe, categories, loading, error, reload } = site;
  const cart = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const tableCode = searchParams.get("table")?.trim() ?? "";
  const [activeCategory, setActiveCategory] = useState("all");
  const [addedId, setAddedId] = useState<string | null>(null);
  const [verifiedTable, setVerifiedTable] = useState<CafeTableContext | null>(null);
  const [tableLoading, setTableLoading] = useState(false);
  const [tableError, setTableError] = useState<string | null>(null);
  const [activeTables, setActiveTables] = useState<PublicTable[]>([]);
  const visibleCategories =
    activeCategory === "all"
      ? categories
      : categories.filter((category) => category.id === activeCategory);

  useEffect(() => {
    if (!scanMode) return;
    let active = true;
    setVerifiedTable(null);
    setTableError(null);
    cart.setTableCode("");
    if (!tableCode || !cafe) {
      setTableLoading(false);
      return () => { active = false; };
    }

    setTableLoading(true);
    void api.getTableContext(cafe.slug, tableCode)
      .then((table) => {
        if (!active) return;
        if (
          table.cafeId !== cafe.cafeId ||
          table.cafeSlug !== cafe.slug ||
          table.tableCode !== tableCode
        ) {
          throw new Error("This QR code does not belong to the selected cafe.");
        }
        setVerifiedTable(table);
        cart.setTableCode(table.tableCode);
      })
      .catch(() => {
        if (!active) return;
        cart.setTableCode("");
        setTableError("This table is not available — tables may be full right now. You can still order take away.");
      })
      .finally(() => {
        if (active) setTableLoading(false);
      });
    return () => { active = false; };
  }, [cafe, cart.setTableCode, scanMode, tableCode]);

  useEffect(() => {
    if (!scanMode || !cafe) return;
    let active = true;
    void api.getActiveTables(cafe.slug)
      .then((tables) => { if (active) setActiveTables(tables); })
      .catch(() => { if (active) setActiveTables([]); });
    return () => { active = false; };
  }, [cafe, scanMode]);

  if (site.discoveryLoading && site.publicCafeDiscovery && !site.cafes.length) {
    return <div className="section-wrap discovery-state"><LoadingCard label="Finding available cafes" /></div>;
  }
  if (site.discoveryError) {
    return <div className="section-wrap discovery-state"><ErrorCard message={site.discoveryError} onRetry={site.reload} /></div>;
  }
  if (site.publicCafeDiscovery && !site.cafes.length) {
    return <CafeSetupState />;
  }
  if (site.requiresCafeSelection) {
    return <CafeSelectionState />;
  }
  if (loading) {
    return <div className="section-wrap discovery-state"><LoadingCard label="Loading cafe menu" /></div>;
  }
  if (error) {
    return <div className="section-wrap discovery-state"><ErrorCard message={error} onRetry={reload} /></div>;
  }

  function addToBag(item: MenuItem) {
    cart.add(item);
    setAddedId(item.id);
    window.setTimeout(() => setAddedId(null), 1200);
  }

  return (
    <div className="menu-page section-wrap">
      <CafeSwitcher />
      <div className="menu-top">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" /> The good stuff</div>
          <h1>Our <em>menu.</em></h1>
          <p className="menu-lede">Menu items, pricing, and availability are provided by the cafe.</p>
        </div>
        {cart.count > 0 && (
          <Link className="button button-dark" to="/checkout">
            Your bag · {cart.count} <ArrowRight size={16} />
          </Link>
        )}
      </div>
      {scanMode && (
        <div className={tableError ? "table-banner table-banner-alert" : "table-banner"}>
          <span className="table-banner-icon"><QrCode size={18} /></span>
          <div className="table-banner-content">
            <b>{tableLoading ? "Verifying table QR…" : verifiedTable ? `Table ${verifiedTable.tableNumber}` : tableCode ? "Table unavailable" : "Dine in or take away"}</b>
            <small>{tableLoading ? "Checking this code with the cafe." : tableError ?? (verifiedTable ? "Your verified table is attached to this order." : "Scan the QR at your table, choose a table below, or order take away.")}</small>
            {!tableCode && (
              <div className="service-mode">
                <span className="service-mode-chip selected"><ShoppingBag size={13} /> Take away — no table</span>
                {activeTables.length > 0 ? (
                  <div className="service-mode-tables">
                    <span>Dine in — choose your table:</span>
                    {activeTables.map((table) => (
                      <button
                        key={table.code}
                        type="button"
                        className="service-table-chip"
                        onClick={() => navigate(`${location.pathname}?table=${encodeURIComponent(table.code)}`)}
                      >
                        Table {table.number} · {table.code}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="service-mode-note">No tables available right now — take away is ready to order.</span>
                )}
              </div>
            )}
            {tableError && (
              <button
                type="button"
                className="button button-dark service-fallback"
                onClick={() => {
                  cart.setTableCode("");
                  setTableError(null);
                  navigate(location.pathname);
                }}
              >
                Continue with take away <ArrowRight size={14} />
              </button>
            )}
          </div>
          {verifiedTable && <Check size={17} className="table-check" />}
        </div>
      )}
      <div className="menu-filter" aria-label="Menu categories">
        <button className={activeCategory === "all" ? "filter-chip active" : "filter-chip"} onClick={() => setActiveCategory("all")}>Everything</button>
        {categories.map((category) => (
          <button
            className={activeCategory === category.id ? "filter-chip active" : "filter-chip"}
            key={category.id}
            onClick={() => setActiveCategory(category.id)}
          >
            {category.name}
          </button>
        ))}
      </div>
      {loading ? (
        <LoadingCard label="Brewing up the menu" />
      ) : error ? (
        <ErrorCard message={error} onRetry={reload} />
      ) : visibleCategories.length === 0 ? (
        <div className="empty-menu"><Coffee size={24} /><p>Nothing on the menu just yet. Please check back soon.</p></div>
      ) : (
        <div className="menu-groups">
          {visibleCategories.map((category) => (
            <section className="menu-group" key={category.id}>
              <div className="menu-group-heading">
                <div><span className="menu-count">{String(category.items.length).padStart(2, "0")} PICKS</span><h2>{category.name}</h2></div>
                <span>Available from the cafe</span>
              </div>
              <div className="menu-items">
                {category.items.map((item) => (
                  <article className="menu-item" key={item.id}>
                    <div className={mediaUrl(item.imageUrl) ? "menu-item-photo" : "menu-item-photo image-placeholder"}>
                      {mediaUrl(item.imageUrl) && <img src={mediaUrl(item.imageUrl) ?? undefined} alt="" loading="lazy" />}
                    </div>
                    <div className="menu-item-info">
                      <div className="menu-item-title"><h3>{item.name}</h3><span>{money(item.price, cafe?.currency)}</span></div>
                      <p>{item.description}</p>
                      <div className="menu-item-bottom">
                        <span className={item.isAvailable ? "availability" : "availability unavailable"}>
                          <span /> {item.isAvailable ? "Available today" : "Sold out"}
                        </span>
                        <button
                          className="add-button"
                          disabled={!item.isAvailable || (scanMode && Boolean(tableCode) && (!verifiedTable || tableLoading))}
                          onClick={() => addToBag(item)}
                          aria-label={`Add ${item.name} to bag`}
                        >
                          {addedId === item.id ? <><Check size={15} /> Added</> : <><Plus size={15} /> Add</>}
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
      <div className="menu-footnote"><Leaf size={15} /> Have an allergy or a question? Our team is happy to help in person.</div>
    </div>
  );
}

function CheckoutPage() {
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

function CounterPaymentPanel({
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

  return (
    <div className="counter-pay">
      <div className="counter-pay-head">
        <div className="counter-pay-left">
          <span className="counter-pay-title">Collect payment</span>
          <span className="counter-pay-sub">Cash or UPI · {money(order.total, currency)}</span>
        </div>
        <div className="counter-pay-modes">
          <button type="button" className={mode === "Cash" ? "counter-mode active" : "counter-mode"} onClick={() => { setMode(mode === "Cash" ? null : "Cash"); setError(null); }}>
            <Banknote size={14} /> Cash
          </button>
          <button type="button" className={mode === "Upi" ? "counter-mode active" : "counter-mode"} onClick={() => { if (mode === "Upi") { setMode(null); } else { void openUpi(); } }}>
            <QrCode size={14} /> UPI
          </button>
        </div>
      </div>

      {mode === "Cash" && (
        <div className="counter-pay-form">
          <label className="field field-compact"><span>Amount received</span><input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
          <label className="field field-compact"><span>Note (optional)</span><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. exact cash" /></label>
          <button type="button" className="button button-dark counter-confirm" disabled={working} onClick={() => void confirm("Cash")}>
            {working ? <><LoaderCircle className="spin" size={15} /> Saving…</> : <><Check size={15} /> Confirm cash received</>}
          </button>
        </div>
      )}

      {mode === "Upi" && (
        <div className="counter-pay-form">
          {intent ? (
            <div className="upi-intent">
              <div className="upi-qr" aria-label={`UPI QR for ${intent.orderNumber}`}>
                <QRCodeSVG value={intent.upiUri} size={180} marginSize={2} bgColor="#ffffff" fgColor="#1a1410" />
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
          <label className="field field-compact"><span>UPI transaction ID / UTR <b className="req">*</b></span><input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Enter UTR from customer's payment" /></label>
          <label className="field field-compact"><span>Note (optional)</span><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. paid by GPay" /></label>
          <button type="button" className="button button-dark counter-confirm" disabled={working || !reference.trim()} onClick={() => void confirm("Upi")}>
            {working ? <><LoaderCircle className="spin" size={15} /> Saving…</> : <><Check size={15} /> Confirm UPI payment</>}
          </button>
        </div>
      )}

      {error && <div className="form-error" role="alert">{error}</div>}
      <p className="counter-pay-note"><ShieldCheck size={13} /> Manager confirmation only. This marks the order as placed.</p>
    </div>
  );
}

const statusSteps: { status: OrderStatus; title: string; caption: string }[] = [
  { status: "Placed", title: "Order received", caption: "We’ve got your order." },
  { status: "Preparing", title: "Being made with care", caption: "The kitchen is working on it." },
  { status: "Ready", title: "Ready for you", caption: "Come on over when you’re ready." },
  { status: "Completed", title: "Enjoy every bite", caption: "Thanks for spending time with us." },
];

function OrderTrackingPage() {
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
        <h1>Your order,<br /><em>in good hands.</em></h1>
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

function TrackLookupPage() {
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

function ManagerPage() {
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
    if (!claims || claims.role.toLowerCase() !== "manager") return;
    void loadOrders();
    const timer = window.setInterval(() => void loadOrders(), 30_000);
    let connectionRef: Awaited<ReturnType<typeof connectToOrderHub>> | null = null;
    let disposed = false;
    const cafeId = claims.cafeId;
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
    <RoleGuard role="Manager">
      <div className="dashboard-page section-wrap">
        <div className="dashboard-top">
          <div><div className="eyebrow"><span className="eyebrow-line" /> Team workspace</div><h1>The order <em>board.</em></h1><p>Good service starts with knowing what’s next.</p></div>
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

function AdminPage() {
  return (
    <RoleGuard role="SuperAdmin">
      <AdminDashboard />
    </RoleGuard>
  );
}

function AdminDashboard() {
  const [cafes, setCafes] = useState<CafeSummary[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [settings, setSettings] = useState<CafeSettings>({
    name: "",
    currency: "",
    timeZone: "",
    isActive: false,
    description: "",
    logoUrl: "",
    coverImageUrl: "",
    promotionalText: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [working, setWorking] = useState(false);
  const selectedCafe = cafes.find((cafe) => cafe.cafeId === selectedId);

  const loadCafes = useCallback(async () => {
    try {
      const result = await api.getAdminCafes();
      setCafes(result);
      setSelectedId((current) => current || result[0]?.cafeId || "");
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load cafe settings.");
    }
  }, []);

  useEffect(() => { void loadCafes(); }, [loadCafes]);
  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    api.getCafeSettings(selectedId)
      .then((result) => {
        if (active) {
          setSettings({
            ...result,
            isActive: result.isActive,
            description: result.description ?? "",
            logoUrl: result.logoUrl ?? "",
            coverImageUrl: result.coverImageUrl ?? "",
            promotionalText: result.promotionalText ?? "",
          });
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load cafe settings.");
      });
    return () => { active = false; };
  }, [selectedId]);

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedId) return;
    setWorking(true);
    setSaved(false);
    try {
      const updated = await api.saveCafeSettings(selectedId, settingsPayload(settings));
      setSettings({
        ...updated,
        isActive: updated.isActive,
        description: updated.description ?? "",
        logoUrl: updated.logoUrl ?? "",
        coverImageUrl: updated.coverImageUrl ?? "",
        promotionalText: updated.promotionalText ?? "",
      });
      setCafes((current) => current.map((cafe) =>
        cafe.cafeId === selectedId
          ? {
              ...cafe,
              name: updated.name,
              currency: updated.currency,
              timeZone: updated.timeZone,
              isActive: updated.isActive,
            }
          : cafe,
      ));
      setSaved(true);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save settings.");
    } finally {
      setWorking(false);
    }
  }

  async function createCafe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setWorking(true);
    setError(null);
    try {
      const created = await api.createCafe({
        name: settings.name,
        currency: settings.currency,
        timeZone: settings.timeZone,
      });
      setCafes((current) => [...current, created]);
      try {
        const updated = await api.saveCafeSettings(
          created.cafeId,
          settingsPayload({ ...settings, isActive: created.isActive }),
        );
        setSettings({
          ...updated,
          isActive: updated.isActive,
          description: updated.description ?? "",
          logoUrl: updated.logoUrl ?? "",
          coverImageUrl: updated.coverImageUrl ?? "",
          promotionalText: updated.promotionalText ?? "",
        });
        setSaved(true);
      } catch (cause) {
        setSaved(false);
        setError(
          `Cafe created, but its additional settings could not be saved: ${
            cause instanceof Error ? cause.message : "unknown error"
          }`,
        );
      }
      setSelectedId(created.cafeId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create the cafe.");
    } finally {
      setWorking(false);
    }
  }

  return (
      <div className="dashboard-page admin-page section-wrap">
        <div className="dashboard-top">
          <div><div className="eyebrow"><span className="eyebrow-line" /> Platform workspace</div><h1>Cafe <em>settings.</em></h1><p>Manage platform-level cafe identity and regional defaults.</p></div>
          <div className="admin-badge"><ShieldCheck size={16} /> Super Admin</div>
        </div>
        <div className="admin-layout">
          <aside className="admin-sidebar">
            <span className="admin-label">YOUR CAFES</span>
            {cafes.map((cafe) => <button className={selectedId === cafe.cafeId ? "admin-cafe active" : "admin-cafe"} key={cafe.cafeId} onClick={() => { setSelectedId(cafe.cafeId); setSaved(false); }}><span className="admin-cafe-mark"><Coffee size={15} /></span><span>{cafe.name}<small>{cafe.slug}{cafe.isActive ? "" : " · inactive"}</small></span><ArrowUpRight size={14} /></button>)}
            {!cafes.length && <p className="admin-empty">Cafe configuration will appear here.</p>}
          </aside>
          <section className="admin-settings">
            <div className="form-section-title"><span>01</span><h2>Public identity</h2></div>
            {error && <div className="form-error" role="alert">{error}</div>}
            <form onSubmit={selectedId ? saveSettings : createCafe} className="settings-form">
              <label className="field-label">Cafe name<input value={settings.name} onChange={(event) => setSettings({ ...settings, name: event.target.value })} maxLength={100} required placeholder="Cafe name" /></label>
              <div className="settings-row">
                <label className="field-label">Currency<input value={settings.currency} onChange={(event) => setSettings({ ...settings, currency: event.target.value.toUpperCase() })} maxLength={3} required placeholder="Currency code" /></label>
                <label className="field-label">Time zone<input value={settings.timeZone} onChange={(event) => setSettings({ ...settings, timeZone: event.target.value })} required placeholder="IANA time zone" /></label>
              </div>
              {selectedId && <label className="settings-active"><input type="checkbox" checked={settings.isActive} onChange={(event) => setSettings({ ...settings, isActive: event.target.checked })} /><span><b>Cafe is active</b><small>Inactive cafes are not available to customers.</small></span></label>}
              <label className="field-label">Cafe description <span className="optional-label">optional</span><textarea value={settings.description ?? ""} onChange={(event) => setSettings({ ...settings, description: event.target.value })} maxLength={1000} rows={3} /></label>
              <div className="settings-row">
                <label className="field-label">Logo image URL <span className="optional-label">optional</span><input type="text" value={settings.logoUrl ?? ""} onChange={(event) => setSettings({ ...settings, logoUrl: event.target.value })} placeholder="/images/logo.png or https://…" /></label>
                <label className="field-label">Cover image URL <span className="optional-label">optional</span><input type="text" value={settings.coverImageUrl ?? ""} onChange={(event) => setSettings({ ...settings, coverImageUrl: event.target.value })} placeholder="/images/cover.jpg or https://…" /></label>
              </div>
              <label className="field-label">Promotional text <span className="optional-label">optional</span><textarea value={settings.promotionalText ?? ""} onChange={(event) => setSettings({ ...settings, promotionalText: event.target.value })} maxLength={240} rows={2} /></label>
              <div className="settings-info"><ShieldCheck size={16} /><span>Only cafe configuration is available here. Authorization is enforced by the backend, not this interface.</span></div>
              <button className="button button-dark" disabled={working || (!selectedId && !settings.name.trim())}>{working ? <LoaderCircle className="spin" size={16} /> : saved ? <Check size={16} /> : null}{working ? "Saving…" : saved ? "Saved" : selectedId ? "Save configuration" : "Create cafe"}</button>
            </form>
          </section>
        </div>
        {selectedCafe && (
          <TableManagement
            mode="admin"
            cafeId={selectedCafe.cafeId}
            cafeName={selectedCafe.name}
            cafeSlug={selectedCafe.slug}
          />
        )}
        {selectedCafe && (
          <MenuManagement
            cafeId={selectedCafe.cafeId}
            currency={selectedCafe.currency}
          />
        )}
        <StaffApprovalManagement cafes={cafes} />
      </div>
  );
}

function MenuManagement({ cafeId, currency }: { cafeId: string; currency: string }) {
  const [categories, setCategories] = useState<{ id: string; name: string; sortOrder: number }[]>([]);
  const [items, setItems] = useState<AdminMenuItem[]>([]);
  const [categoryName, setCategoryName] = useState("");
  const [itemName, setItemName] = useState("");
  const [itemDescription, setItemDescription] = useState("");
  const [itemPrice, setItemPrice] = useState("");
  const [itemImageUrl, setItemImageUrl] = useState("");
  const [itemCategoryId, setItemCategoryId] = useState("");
  const [itemAvailable, setItemAvailable] = useState(true);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadMenu = useCallback(async () => {
    setLoading(true);
    try {
      const [nextCategories, nextItems] = await Promise.all([
        api.getAdminCategories(cafeId),
        api.getAdminMenuItems(cafeId),
      ]);
      setCategories(nextCategories);
      setItems(nextItems);
      setItemCategoryId((current) =>
        current && nextCategories.some((category) => category.id === current)
          ? current
          : nextCategories[0]?.id ?? "",
      );
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load cafe menu management.");
    } finally {
      setLoading(false);
    }
  }, [cafeId]);

  useEffect(() => { void loadMenu(); }, [loadMenu]);

  async function createCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setWorking(true);
    setError(null);
    setNotice(null);
    try {
      const next = await api.createAdminCategory(cafeId, {
        name: categoryName.trim(),
        sortOrder: categories.reduce((max, entry) => Math.max(max, entry.sortOrder), -1) + 1,
      });
      setCategories((current) => [...current, next].sort((a, b) => a.sortOrder - b.sortOrder));
      setItemCategoryId((current) => current || next.id);
      setCategoryName("");
      setNotice(`Category “${next.name}” was saved to the cafe menu.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create this menu category.");
    } finally {
      setWorking(false);
    }
  }

  async function createMenuItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const price = Number(itemPrice);
    if (!Number.isFinite(price) || price < 0) {
      setError("Enter a valid non-negative menu price.");
      return;
    }
    if (!itemCategoryId) {
      setError("Create or select a menu category first.");
      return;
    }
    setWorking(true);
    setError(null);
    setNotice(null);
    try {
      const created = await api.createAdminMenuItem(cafeId, {
        categoryId: itemCategoryId,
        name: itemName.trim(),
        description: itemDescription.trim(),
        price,
        imageUrl: itemImageUrl.trim() || null,
        isAvailable: itemAvailable,
      });
      setItems((current) => [...current, created]);
      setItemName("");
      setItemDescription("");
      setItemPrice("");
      setItemImageUrl("");
      setItemAvailable(true);
      setNotice(`Menu item “${created.name}” was saved to the cafe menu.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create this menu item.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <section className="menu-management">
      <div className="table-management-heading">
        <div><div className="eyebrow"><span className="eyebrow-line" /> SQL-backed catalog</div><h2>Menu <em>management.</em></h2><p>Only saved categories and items are displayed to customers.</p></div>
        <button className="refresh-button" type="button" onClick={() => void loadMenu()} disabled={loading}><RefreshCw size={14} /> Refresh</button>
      </div>
      {error && <div className="form-error" role="alert">{error}</div>}
      {notice && <div className="table-success" role="status">{notice}</div>}
      {loading ? <LoadingCard label="Loading menu catalog" /> : (
        <>
          <div className="menu-management-layout">
            <form className="catalog-form" onSubmit={createCategory}>
              <h3>Add a category</h3>
              <label className="field-label">Category name
                <input value={categoryName} onChange={(event) => setCategoryName(event.target.value)} required maxLength={100} />
              </label>
              <button className="button button-dark" disabled={working}>Save category <Plus size={14} /></button>
            </form>
            <form className="catalog-form" onSubmit={createMenuItem}>
              <h3>Add a menu item</h3>
              <label className="field-label">Category
                <select value={itemCategoryId} onChange={(event) => setItemCategoryId(event.target.value)} required disabled={!categories.length}>
                  <option value="">Select category</option>
                  {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                </select>
              </label>
              <label className="field-label">Item name<input value={itemName} onChange={(event) => setItemName(event.target.value)} required maxLength={120} /></label>
              <label className="field-label">Description<textarea value={itemDescription} onChange={(event) => setItemDescription(event.target.value)} maxLength={1000} rows={2} /></label>
              <div className="settings-row">
                <label className="field-label">Price ({currency})<input type="number" min="0" step="0.01" value={itemPrice} onChange={(event) => setItemPrice(event.target.value)} required /></label>
                <label className="field-label">Image URL <span className="optional-label">optional</span><input type="url" value={itemImageUrl} onChange={(event) => setItemImageUrl(event.target.value)} /></label>
              </div>
              <label className="settings-active"><input type="checkbox" checked={itemAvailable} onChange={(event) => setItemAvailable(event.target.checked)} /><span><b>Available to order</b><small>Availability is read from the database by customers.</small></span></label>
              <button className="button button-dark" disabled={working || !categories.length}>Save menu item <Plus size={14} /></button>
            </form>
          </div>
          <div className="catalog-current">
            <h3>Current database menu</h3>
            {!categories.length ? <p>No categories are configured. Add categories from this form.</p> : categories.map((category) => (
              <section className="catalog-category" key={category.id}>
                <h4>{category.name}</h4>
                {items.filter((item) => item.categoryId === category.id).length === 0
                  ? <p>No items in this category yet.</p>
                  : items.filter((item) => item.categoryId === category.id).map((item) => (
                    <div className="catalog-item" key={item.id}>
                      <span><b>{item.name}</b><small>{item.description}</small></span>
                      <span>{money(item.price, currency)} · {item.isAvailable ? "Available" : "Unavailable"}</span>
                    </div>
                  ))}
              </section>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function StaffApprovalManagement({ cafes }: { cafes: CafeSummary[] }) {
  const [staff, setStaff] = useState<StaffAccount[]>([]);
  const [pending, setPending] = useState<StaffAccount[]>([]);
  const [cafeAssignments, setCafeAssignments] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    try {
      const [allStaff, pendingStaff] = await Promise.all([
        api.getAdminStaff(),
        api.getPendingStaff(),
      ]);
      setStaff(allStaff);
      setPending(pendingStaff);
      setCafeAssignments((current) => {
        const next = { ...current };
        for (const applicant of pendingStaff) {
          if (!next[applicant.id] || !cafes.some((cafe) => cafe.cafeId === next[applicant.id])) {
            next[applicant.id] = applicant.cafeId ?? cafes[0]?.cafeId ?? "";
          }
        }
        return next;
      });
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load staff accounts.");
    } finally {
      setLoading(false);
    }
  }, [cafes]);

  useEffect(() => { void loadStaff(); }, [loadStaff]);

  async function setStaffActive(account: StaffAccount, isActive: boolean, cafeId = account.cafeId) {
    if (account.role === "Manager" && !cafeId) {
      setError("Select a cafe before assigning Manager access.");
      return;
    }
    setWorkingId(account.id);
    setError(null);
    setNotice(null);
    try {
      const updated = await api.updateStaffAccount(account.id, {
        role: account.role,
        cafeId: account.role === "SuperAdmin" ? null : cafeId,
        isActive,
      });
      setStaff((current) => current.map((entry) => entry.id === updated.id ? updated : entry));
      setPending((current) => current.filter((entry) => entry.id !== updated.id || !updated.isActive));
      setNotice(updated.isActive ? `${updated.displayName} is approved and active as ${updated.role}.` : `${updated.displayName} is now inactive.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update this staff account.");
    } finally {
      setWorkingId(null);
    }
  }

  return (
    <section className="staff-management">
      <div className="table-management-heading">
        <div><div className="eyebrow"><span className="eyebrow-line" /> Staff access</div><h2>Applications & <em>accounts.</em></h2><p>New staff applications stay inactive until a Super Admin approves them.</p></div>
        <button className="refresh-button" type="button" onClick={() => void loadStaff()} disabled={loading}><RefreshCw size={14} /> Refresh</button>
      </div>
      {error && <div className="form-error" role="alert">{error}</div>}
      {notice && <div className="table-success" role="status">{notice}</div>}
      {loading ? <LoadingCard label="Loading staff accounts" /> : (
        <>
          <h3 className="staff-list-title">Pending applications · {pending.length}</h3>
          {!pending.length ? <p className="staff-empty">There are no pending staff applications.</p> : (
            <div className="staff-account-list">
              {pending.map((account) => (
                <article className="staff-account-card" key={account.id}>
                  <div className="staff-account-identity"><b>{account.displayName}</b><span>{account.email}</span>{account.mobileNumber && <span>{account.mobileNumber}</span>}</div>
                  <label className="field-label">Assign Manager cafe
                    <select value={cafeAssignments[account.id] ?? ""} onChange={(event) => setCafeAssignments((current) => ({ ...current, [account.id]: event.target.value }))} disabled={!cafes.length}>
                      <option value="">Select cafe</option>
                      {cafes.map((cafe) => <option value={cafe.cafeId} key={cafe.cafeId}>{cafe.name}</option>)}
                    </select>
                  </label>
                  <button className="button button-dark" disabled={workingId === account.id || !cafes.length || !cafeAssignments[account.id]} onClick={() => void setStaffActive(account, true, cafeAssignments[account.id])}>
                    {workingId === account.id ? <LoaderCircle className="spin" size={15} /> : <Check size={15} />} Approve as Manager
                  </button>
                </article>
              ))}
            </div>
          )}
          <h3 className="staff-list-title">Staff accounts · {staff.length}</h3>
          {!staff.length ? <p className="staff-empty">No staff accounts were returned.</p> : (
            <div className="staff-account-list">
              {staff.map((account) => (
                <article className="staff-account-card staff-active-card" key={account.id}>
                  <div className="staff-account-identity"><b>{account.displayName}</b><span>{account.email}</span>{account.mobileNumber && <span>{account.mobileNumber}</span>}</div>
                  <span className="staff-account-role">{account.role}{account.role === "Manager" && account.cafeId ? ` · ${cafes.find((cafe) => cafe.cafeId === account.cafeId)?.name ?? account.cafeId}` : ""}</span>
                  <span className={account.isActive ? "staff-status active" : "staff-status"}>{account.isActive ? "Active" : "Pending / inactive"}</span>
                  {account.isActive && <button className="queue-secondary-action" type="button" disabled={workingId === account.id} onClick={() => void setStaffActive(account, false)}>Deactivate</button>}
                  {!account.isActive && !pending.some((entry) => entry.id === account.id) && <button className="queue-secondary-action" type="button" disabled={workingId === account.id} onClick={() => void setStaffActive(account, true)}>Activate</button>}
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function StaffSignupPage() {
  const { cafes, discoveryLoading, discoveryError } = useSite();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [cafeId, setCafeId] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!cafeId && cafes.length === 1) setCafeId(cafes[0].cafeId);
  }, [cafeId, cafes]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 12) {
      setError("Password must be at least 12 characters.");
      return;
    }
    if (!cafeId) {
      setError("Select the cafe you are applying to join.");
      return;
    }
    setWorking(true);
    setError(null);
    try {
      const application = await api.submitStaffApplication({
        cafeId,
        email: email.trim(),
        displayName: displayName.trim(),
        mobileNumber: mobileNumber.trim(),
        password,
      });
      if (application.role !== "Manager" || application.isActive || application.cafeId !== cafeId) {
        throw new Error("The server did not confirm a pending Manager application for the selected cafe.");
      }
      setPassword("");
      setConfirmPassword("");
      setSubmitted(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not submit the staff application.");
    } finally {
      setWorking(false);
    }
  }

  if (discoveryLoading) {
    return <div className="section-wrap discovery-state"><LoadingCard label="Loading active cafes" /></div>;
  }
  if (discoveryError) {
    return <div className="section-wrap discovery-state"><ErrorCard message={discoveryError} onRetry={() => window.location.reload()} /></div>;
  }
  if (!cafes.length) return <CafeSetupState />;

  if (submitted) {
    return (
      <div className="empty-state section-wrap cafe-setup-state">
        <span className="empty-state-mark"><CheckCircle2 size={25} /></span>
        <div className="eyebrow"><span className="eyebrow-line" /> Application received</div>
        <h1>Thanks for <em>applying.</em></h1>
        <p>Your staff application is pending Super Admin approval. It will not be able to sign in until approved.</p>
        <Link className="button button-dark" to="/staff/login">Staff sign in <ArrowRight size={15} /></Link>
      </div>
    );
  }

  return (
    <div className="staff-login-page section-wrap">
      <form className="staff-login-card staff-signup-card" onSubmit={submit}>
        <span className="empty-state-mark"><ShieldCheck size={25} /></span>
        <div className="eyebrow"><span className="eyebrow-line" /> Staff access request</div>
        <h1>Apply to <em>join.</em></h1>
        <p>Applications are reviewed by a Super Admin. Cafe access is assigned only after approval.</p>
        <label className="field-label">Full Name<input value={displayName} onChange={(event) => setDisplayName(event.target.value)} required maxLength={120} autoComplete="name" /></label>
        <label className="field-label">Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} autoComplete="email" /></label>
        <label className="field-label">Mobile Number<input type="tel" value={mobileNumber} onChange={(event) => setMobileNumber(event.target.value)} required maxLength={32} autoComplete="tel" /></label>
        <label className="field-label">Cafe to join
          <select value={cafeId} onChange={(event) => setCafeId(event.target.value)} required>
            <option value="">Select cafe</option>
            {cafes.map((cafe) => <option value={cafe.cafeId} key={cafe.cafeId}>{cafe.name}</option>)}
          </select>
        </label>
        <label className="field-label">Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={12} autoComplete="new-password" /></label>
        <label className="field-label">Confirm Password<input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required minLength={12} autoComplete="new-password" /></label>
        {error && <div className="form-error" role="alert">{error}</div>}
        <button className="button button-dark" disabled={working}>
          {working ? <><LoaderCircle className="spin" size={16} /> Submitting…</> : <>Submit staff application <ArrowRight size={15} /></>}
        </button>
        <Link className="text-link" to="/staff/login">Already approved? Sign in</Link>
        <small>Applications are always pending and cannot choose their own role or access level.</small>
      </form>
    </div>
  );
}

function StaffLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setWorking(true);
    setError(null);
    try {
      const session = await api.login(email.trim(), password);
      if (!session.accessToken) {
        throw new Error("The sign-in response did not include an access token.");
      }
      if (session.role !== "Manager" && session.role !== "SuperAdmin") {
        throw new Error("This sign-in is for cafe staff and Super Admins only.");
      }
      setAccessToken(session.accessToken);
      const claims = getAuthClaims();
      if (claims?.role.toLowerCase() !== session.role.toLowerCase()) {
        setAccessToken(null);
        throw new Error("The access token role did not match the sign-in response. Please contact an administrator.");
      }
      setPassword("");
      navigate(session.role === "Manager" ? "/manager" : "/admin", { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign-in failed. Check your details and try again.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="staff-login-page section-wrap">
      <form className="staff-login-card" onSubmit={submit}>
        <span className="empty-state-mark"><ShieldCheck size={25} /></span>
        <div className="eyebrow"><span className="eyebrow-line" /> Cafe team</div>
        <h1>Staff <em>sign in.</em></h1>
        <p>Use your cafe account to open the order queue or platform settings.</p>
        <label className="field-label">Email
          <input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} />
        </label>
        <label className="field-label">Password
          <input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        </label>
        {error && <div className="form-error" role="alert">{error}</div>}
        <button className="button button-dark" disabled={working}>
          {working ? <><LoaderCircle className="spin" size={16} /> Signing in…</> : <>Sign in securely <ArrowRight size={15} /></>}
        </button>
        <Link className="text-link" to="/staff/signup">Need staff access? Apply here</Link>
        <Link className="text-link" to="/">Back to the cafe</Link>
        <small>Access is validated by the backend. This page only routes the signed-in role to its workspace.</small>
      </form>
    </div>
  );
}

function TableManagement({
  mode,
  cafeId,
  cafeName,
  cafeSlug,
}: {
  mode: "manager" | "admin";
  cafeId: string;
  cafeName: string;
  cafeSlug: string;
}) {
  const [tables, setTables] = useState<CafeTable[]>([]);
  const [number, setNumber] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadTables = useCallback(async () => {
    setLoading(true);
    setTables([]);
    try {
      const result = mode === "manager"
        ? await api.getManagerTables()
        : await api.getAdminCafeTables(cafeId);
      setTables(result);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load cafe tables.");
    } finally {
      setLoading(false);
    }
  }, [cafeId, mode]);

  useEffect(() => { void loadTables(); }, [loadTables]);

  async function createTable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const tableNumber = Number(number);
    if (!Number.isSafeInteger(tableNumber) || tableNumber <= 0) {
      setError("Enter a positive whole-number table number.");
      return;
    }
    if (!code.trim()) {
      setError("Enter a table code.");
      return;
    }
    if (!cafeSlug) {
      setError("The cafe URL is unavailable, so table QR codes cannot be created.");
      return;
    }
    setWorking(true);
    setError(null);
    setMessage(null);
    try {
      const input = { code: code.trim(), number: tableNumber };
      const created = mode === "manager"
        ? await api.createManagerTable(input)
        : await api.createAdminCafeTable(cafeId, input);
      setTables((current) => [...current, created].sort((a, b) => a.number - b.number));
      setNumber("");
      setCode("");
      setMessage(`Table ${created.number} was created.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create this cafe table.");
    } finally {
      setWorking(false);
    }
  }

  function printTable(table: CafeTable) {
    const card = document.querySelector<HTMLElement>(`.table-qr-card[data-table-id="${CSS.escape(table.id)}"]`);
    if (!card || !table.isActive) return;
    card.classList.add("print-table-target");
    document.body.classList.add("printing-table-qr");
    window.print();
    card.classList.remove("print-table-target");
    document.body.classList.remove("printing-table-qr");
  }

  return (
    <section className="table-management">
      <div className="table-management-heading">
        <div><div className="eyebrow"><span className="eyebrow-line" /> Cafe seating</div><h2>Table <em>QR codes.</em></h2><p>Table records and codes are managed by the backend.</p></div>
        <button className="refresh-button table-refresh" type="button" onClick={() => void loadTables()} disabled={loading}><RefreshCw size={14} /> Refresh</button>
      </div>
      {!cafeSlug && <div className="form-error" role="alert">This staff account’s cafe does not match the currently loaded cafe. Configure the matching cafe slug before generating table links.</div>}
      <form className="table-create-form" onSubmit={createTable}>
        <label className="field-label">Table number
          <input type="number" min="1" step="1" value={number} onChange={(event) => setNumber(event.target.value)} required />
        </label>
        <label className="field-label">Table code
          <input value={code} onChange={(event) => setCode(event.target.value)} required maxLength={80} />
        </label>
        <button className="button button-dark" disabled={working || loading || !cafeSlug}>
          {working ? <><LoaderCircle className="spin" size={16} /> Saving…</> : <>Add table <Plus size={15} /></>}
        </button>
      </form>
      {error && <div className="form-error" role="alert">{error}</div>}
      {message && <div className="table-success" role="status">{message}</div>}
      {loading ? <LoadingCard label="Loading cafe tables" /> : tables.length === 0 ? (
        <div className="queue-empty"><QrCode size={24} /><b>No tables configured</b><span>Add table records to create printable QR codes.</span></div>
      ) : (
        <div className="table-qr-grid">
          {tables.map((table) => {
            const orderUrl = `${window.location.origin}/order/${encodeURIComponent(cafeSlug)}?table=${encodeURIComponent(table.code)}`;
            return (
              <article className={`table-qr-card ${table.isActive ? "" : "is-inactive"}`} data-table-id={table.id} key={table.id}>
                <div className="table-qr-copy"><span>TABLE {table.number}</span><b>{cafeName}</b><small>{table.isActive ? "Active" : "Inactive"}</small></div>
                {table.isActive && cafeSlug ? (
                  <>
                    <div className="table-qr-image"><QRCodeSVG value={orderUrl} size={148} level="H" includeMargin /></div>
                    <code>{table.code}</code>
                    <a href={orderUrl} target="_blank" rel="noreferrer">Open order link <ArrowUpRight size={13} /></a>
                    <button className="refresh-button" type="button" onClick={() => printTable(table)}><Printer size={14} /> Print QR</button>
                  </>
                ) : <p className="table-qr-inactive">QR ordering is disabled for this table.</p>}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

function RoleGuard({ role, children }: { role: "Manager" | "SuperAdmin"; children: ReactNode }) {
  const claims = getAuthClaims();
  const allowed =
    claims?.role.toLowerCase() === role.toLowerCase() ||
    (role === "SuperAdmin" && claims?.role.toLowerCase() === "super_admin");
  if (!getAccessToken() || !allowed) {
    return (
      <div className="empty-state access-state section-wrap">
        <span className="empty-state-mark"><ShieldCheck size={25} /></span>
        <div className="eyebrow"><span className="eyebrow-line" /> Team access</div>
        <h1>{role === "Manager" ? "A team-only" : "Platform-only"} <em>space.</em></h1>
        <p>This page needs a signed-in {role === "Manager" ? "cafe manager" : "Super Admin"} session.</p>
        <p className="guard-note">This frontend check is for navigation only. The API must authorize every request independently.</p>
        <Link className="button button-dark" to="/staff/login">Staff sign in <ArrowRight size={15} /></Link>
        <Link className="button button-dark" to="/">Back to the cafe <ArrowRight size={15} /></Link>
      </div>
    );
  }
  return <>{children}</>;
}

type ChatMessage = {
  from: "customer" | "bot";
  text: string;
  chips?: ChatChip[];
};

function HelpWidget() {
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

function Footer({ cafe }: { cafe: Cafe | null }) {
  const cafeName = cafe?.name ?? "Cafe";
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
        <div className="footer-links"><Link to="/menu">Menu</Link><Link to="/track">Track an order</Link><Link to="/manager">Team access</Link></div>
      </div>
      <div className="footer-bottom"><span>© {new Date().getFullYear()} {cafeName}</span></div>
    </footer>
  );
}

function settingsPayload(settings: CafeSettings): CafeSettings {
  return {
    name: settings.name.trim(),
    currency: settings.currency.trim().toUpperCase(),
    timeZone: settings.timeZone.trim(),
    isActive: settings.isActive,
    description: settings.description?.trim() || null,
    logoUrl: settings.logoUrl?.trim() || null,
    coverImageUrl: settings.coverImageUrl?.trim() || null,
    promotionalText: settings.promotionalText?.trim() || null,
  };
}

function LoadingCard({ label }: { label: string }) {
  return <div className="loading-card"><LoaderCircle className="spin" size={22} /><span>{label}…</span></div>;
}

function ErrorCard({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <div className="error-card" role="alert"><CircleHelp size={20} /><span>{message}</span><button onClick={onRetry}><RefreshCw size={14} /> Try again</button></div>;
}

function NotFoundPage() {
  return <div className="empty-state section-wrap"><span className="empty-state-mark"><CircleHelp size={25} /></span><div className="eyebrow"><span className="eyebrow-line" /> Not on the menu</div><h1>Page not <em>found.</em></h1><p>Let’s get you back to something good.</p><Link className="button button-dark" to="/">Back home <ArrowRight size={15} /></Link></div>;
}

function statusLabel(status: OrderStatus): string {
  const labels: Record<OrderStatus, string> = {
    PendingPayment: "Payment pending",
    Placed: "Order received",
    Preparing: "Being prepared",
    Ready: "Ready for you",
    Completed: "Completed",
    Cancelled: "Cancelled",
    PaymentFailed: "Payment failed",
  };
  return labels[status];
}

function formatTime(value: string, timeZone?: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Time not available";
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
      minute: "2-digit",
      timeZone: timeZone || undefined,
    }).format(date);
  } catch {
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
}

function toLocalDateTimeInput(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function applyOrderEvent(order: Order, event: OrderStatusChanged): Order {
  if (event.orderId !== order.id) return order;
  return {
    ...order,
    status: event.status,
    estimatedReadyAt: event.estimatedReadyAt,
    updatedAt: event.updatedAt,
  };
}

function mergeManagerEvent(orders: Order[], event: OrderStatusChanged): Order[] {
  return orders.map((order) => applyOrderEvent(order, event));
}

function mediaUrl(value?: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value, appConfig.apiBaseUrl || window.location.origin);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export default App;
