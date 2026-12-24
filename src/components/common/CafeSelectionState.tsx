import { Store } from "lucide-react";
import { useSite } from "../../contexts/SiteContext";


export function CafeSelectionState() {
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
