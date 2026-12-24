import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowUpRight, Check, Coffee, LoaderCircle, ShieldCheck } from "lucide-react";
import { api } from "../../services/api";
import { settingsPayload } from "../../utils/format";
import { TableManagement } from "../orders/TableManagement";
import { MenuManagement } from "./MenuManagement";
import { StaffApprovalManagement } from "./StaffApprovalManagement";
import type { CafeSettings, CafeSummary } from "../../types";

export function AdminDashboard() {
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
