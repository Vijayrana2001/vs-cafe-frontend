import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowUpRight, LoaderCircle, Plus, Printer, QrCode, RefreshCw } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { api } from "../../services/api";
import { LoadingCard } from "../common/LoadingCard";
import type { CafeTable } from "../../types";

export function TableManagement({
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
