import { Link, useNavigate } from "react-router-dom";
import { ArrowDown, ArrowRight, ArrowUpRight, Clock3, Coffee, Leaf, QrCode } from "lucide-react";
import { appConfig } from "../../services/config";
import { useSite } from "../../contexts/SiteContext";
import { money, mediaUrl } from "../../utils/format";
import { CafeSwitcher } from "../layout/CafeSwitcher";
import { CafeSetupState } from "../common/CafeSetupState";
import { CafeSelectionState } from "../common/CafeSelectionState";
import { LoadingCard } from "../common/LoadingCard";
import { ErrorCard } from "../common/ErrorCard";


export function HomePage() {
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
