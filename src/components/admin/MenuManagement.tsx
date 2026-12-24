import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { api } from "../../services/api";
import { money } from "../../utils/format";
import { LoadingCard } from "../common/LoadingCard";
import type { AdminMenuItem } from "../../types";

export function MenuManagement({ cafeId, currency }: { cafeId: string; currency: string }) {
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
