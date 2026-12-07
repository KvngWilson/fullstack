import { useEffect, useState } from "react";
import apiClient from "@/api/client";
import ControlCenterPage from "@/components/layout/ControlCenterPage";

const labels = { id: "ID", name: "Product", slug: "Slug", base_price: "Base price", is_active: "Active", sku: "SKU", stock: "Stock", version: "Version", order_number: "Order", status: "Status", payment_status: "Payment", currency: "Currency", item_id: "Item", quantity: "Quantity", subtotal_cents: "Subtotal (minor units)", active_products: "Active products", units: "Units in stock", low_stock: "Low-stock variants (1–5)", out_of_stock: "Out of stock" };
export default function VendorOperationsPage({ title, endpoint, fields }) {
  const [state, setState] = useState({ loading: true, rows: [], error: null });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let cancelled = false;
    apiClient.get(`/vendors/me/operations/${endpoint}`).then(result => {
      if (!cancelled) setState({ loading: false, rows: Array.isArray(result.data) ? result.data : [], error: null });
    }).catch(() => { if (!cancelled) setState({ loading: false, rows: [], error: 'Unable to load vendor data. Confirm onboarding and permissions.' }); });
    return () => { cancelled = true; };
  }, [endpoint, revision]);
  const summary = endpoint === 'summary' && !state.loading && !state.error && state.rows.length ? fields.map(field => ({ label: labels[field], value: String(state.rows[0][field] ?? '—') })) : [];
  return <><ControlCenterPage title={title} badge="Vendor workspace" description="Verified marketplace data. Lists show up to the latest 100 records." stats={summary} />
    <section className="mx-auto max-w-7xl px-4 pb-8">
      {state.loading && <p role="status">Loading…</p>}
      {state.error && <p role="alert">{state.error}</p>}
      <button type="button" onClick={() => { setState({ loading: true, rows: [], error: null }); setRevision(x => x + 1); }} className="rounded border px-4 py-2">Refresh</button>
      {!state.loading && !state.error && !state.rows.length && <p>No records found.</p>}
      {endpoint !== 'summary' && state.rows.length > 0 && <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr>{fields.map(field => <th scope="col" key={field} className="p-3">{labels[field] || field}</th>)}</tr></thead><tbody>{state.rows.map((row, i) => <tr key={row.item_id ?? row.id ?? i}>{fields.map(field => <td key={field} className="border-t p-3">{String(row[field] ?? '—')}</td>)}</tr>)}</tbody></table></div>}
      {title === 'Analytics' && <p>Revenue and conversion reporting are not yet available.</p>}
    </section></>;
}
