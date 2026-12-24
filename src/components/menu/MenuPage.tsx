import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, Check, Coffee, Leaf, Plus, QrCode, ShoppingBag } from "lucide-react";
import { api } from "../../services/api";
import { useSite } from "../../contexts/SiteContext";
import { useCart } from "../../contexts/CartContext";
import { money, mediaUrl } from "../../utils/format";
import { CafeSwitcher } from "../layout/CafeSwitcher";
import { CafeSetupState } from "../common/CafeSetupState";
import { CafeSelectionState } from "../common/CafeSelectionState";
import { LoadingCard } from "../common/LoadingCard";
import { ErrorCard } from "../common/ErrorCard";
import type { CafeTableContext, MenuItem, PublicTable } from "../../types";

export function MenuPage({ scanMode = false }: { scanMode?: boolean }) {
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
