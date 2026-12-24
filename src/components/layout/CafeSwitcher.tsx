import { useSite } from "../../contexts/SiteContext";
import { useCart } from "../../contexts/CartContext";


export function CafeSwitcher() {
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
