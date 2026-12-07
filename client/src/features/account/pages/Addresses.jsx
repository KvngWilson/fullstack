import { useEffect, useState } from "react";
import AccountHeader from "@/components/layout/AccountHeader";
import { profileApi } from "@/api/endpoints/profile";
const empty = { type: 'shipping', street: '', city: '', state: '', postal_code: '', country: '' };
export default function Addresses() {
  const [rows,setRows] = useState([]), [form,setForm] = useState(empty), [id,setId] = useState(null), [busy,setBusy] = useState(true), [error,setError] = useState('');
  useEffect(() => { let ignore = false; profileApi.getAddresses().then(data => { if (!ignore) setRows(data); }).catch(() => { if (!ignore) setError('Could not load addresses'); }).finally(() => { if (!ignore) setBusy(false); }); return () => { ignore = true; }; }, []);
  async function mutate(action) { setBusy(true); setError(''); try { await action(); setRows(await profileApi.getAddresses()); setId(null); setForm(empty); } catch { setError('Address operation failed. Refresh before retrying.'); } finally { setBusy(false); } }
  return <div className="landing-container section-wrap"><AccountHeader title="Addresses" description="Manage delivery and billing addresses" />
    {error && <p role="alert">{error}</p>}
    <form className="grid gap-3 max-w-xl" onSubmit={e => { e.preventDefault(); mutate(() => id ? profileApi.updateAddress(id,form) : profileApi.addAddress(form)); }}>
      <label>Type<select className="border p-2" value={form.type} onChange={e=>setForm({...form,type:e.target.value})}><option value="shipping">Shipping</option><option value="billing">Billing</option></select></label>
      {['street','city','state','postal_code','country'].map(field => <label key={field} className="grid gap-1">{field.replace('_',' ')}<input className="border rounded p-2" required value={form[field]} onChange={e=>setForm({...form,[field]:e.target.value})}/></label>)}
      <button disabled={busy} className="border rounded p-2">{id ? 'Update' : 'Save address'}</button>
      {id && <button type="button" onClick={()=>{setId(null);setForm(empty);}}>Cancel edit</button>}
    </form><ul className="grid gap-3 mt-6">{rows.map(row=><li key={row.id} className="border rounded p-3"><p>{row.type}: {row.street}, {row.city}, {row.state} {row.postal_code}, {row.country}</p><button disabled={busy} onClick={()=>{setId(row.id);setForm(Object.fromEntries(Object.keys(empty).map(k=>[k,row[k]??empty[k]])));}}>Edit</button>{' '}<button disabled={busy} onClick={()=>mutate(()=>profileApi.deleteAddress(row.id))}>Delete</button></li>)}</ul>
  </div>;
}
