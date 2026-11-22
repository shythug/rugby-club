import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarDays, CalendarClock, Video, Trophy, Newspaper, Users, Handshake, Shirt, Boxes,
  ShoppingCart, UserPlus, LayoutDashboard, LogOut, Menu, X, Plus, Pencil, Trash2, Search, ExternalLink,
} from 'lucide-react';
import { api, kes, uploadFile, isVideo, notifyEventsChanged } from '../api.js';

const T = (name, label, type = 'text', opts) => ({ name, label, type, opts });
const toLocalInput = v => { const d = new Date(v), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
const eventState = r => { const t = new Date(r.event_date).getTime(), n = Date.now(); return n >= t ? 'ended' : n >= t - 14 * 864e5 ? 'VISIBLE NOW' : 'not visible yet'; };

const RES = {
  fixtures: { pk: 'fixture_id', title: r => `${r.is_home ? 'v' : '@'} ${r.opponent} (${r.status})`, fields: [T('opponent', 'Opponent'), T('is_home', 'Home?', 'bool'), T('match_date', 'Kickoff', 'datetime-local'), T('venue', 'Venue'), T('competition', 'Competition'), T('stream_url', 'Livestream link (paste the YouTube, Facebook or other link)', 'url'), T('our_score', 'Our score', 'number'), T('opponent_score', 'Their score', 'number'), T('live_updates', 'Live match updates (shown while the game is on)', 'area'), T('scorers_summary', 'Scorers', 'area'), T('match_report', 'Match report', 'area'), T('video_url', 'Highlights video (MP4, WebM or MOV)', 'file', 'video'), T('team_sheet', '1-23 team sheet (JSON)', 'json'), T('status', 'Status', 'select', ['SCHEDULED', 'FINISHED', 'POSTPONED'])] },
  events: { pk: 'event_id', title: r => `${r.title} · ${new Date(r.event_date).toLocaleString('en-KE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${eventState(r)}`, fields: [T('title', 'Event title (e.g. Gusii Warriors vs Kisii RFC)'), T('opponent', 'Opponent (optional, shows a VS layout)'), T('is_home', 'Home?', 'bool'), T('event_date', 'Kickoff / event time', 'datetime-local'), T('venue', 'Venue'), T('competition', 'Competition'), T('stream_url', 'Livestream link (optional)', 'url'), T('description', 'Short description (optional)', 'area')] },
  highlights: { pk: 'highlight_id', title: r => `${r.title} · ${r.is_home === 0 ? '@' : 'v'} ${r.opponent ?? 'unknown match'}`, fields: [T('fixture_id', 'Match this highlight is from', 'fixture'), T('title', 'Title (e.g. Full highlights, Try of the match)'), T('video_url', 'Highlight video (MP4, WebM or MOV)', 'file', 'video'), T('thumbnail_url', 'Cover image (optional, PNG or JPG)', 'file', 'image'), T('description', 'Description (optional)', 'area')] },
  standings: { pk: 'team_id', title: r => `${r.team_name} - ${r.total_points} pts`, fields: [T('team_name', 'Team'), T('is_our_team', 'Our team?', 'bool'), ...['played', 'won', 'drawn', 'lost', 'points_diff', 'bonus_points', 'total_points'].map(k => T(k, k.replace('_', ' '), 'number')), T('form', 'Form (e.g. WWLDW)')] },
  news: { pk: 'news_id', title: r => r.title, fields: [T('title', 'Title'), T('category', 'Category', 'select', ['NEWS', 'TEAM_SHEET', 'REPORT']), T('summary', 'Summary'), T('content', 'Content', 'area'), T('image_url', 'Image (PNG or JPG)', 'file', 'image'), T('video_url', 'Video (MP4, WebM or MOV)', 'file', 'video')] },
  players: { pk: 'player_id', title: r => `#${r.jersey_number ?? '-'} ${r.full_name}`, fields: [T('full_name', 'Name'), T('position_group', 'Group', 'select', ['FORWARD', 'BACK', 'STAFF']), T('specific_position', 'Position'), T('jersey_number', 'Jersey', 'number'), T('height_cm', 'Height cm', 'number'), T('weight_kg', 'Weight kg', 'number'), T('appearances', 'Appearances', 'number'), T('tries', 'Tries', 'number'), T('points', 'Points', 'number'), T('photo_url', 'Photo (PNG or JPG)', 'file', 'image'), T('sponsor_id', 'Sponsor ID', 'number')] },
  sponsors: { pk: 'sponsor_id', title: r => `${r.name} (${r.tier})`, fields: [T('name', 'Name'), T('tier', 'Tier', 'select', ['MAIN_JERSEY', 'MATCH_BALL', 'PLAYER', 'PITCHSIDE']), T('logo_url', 'Logo (PNG or JPG)', 'file', 'image'), T('website_url', 'Website'), T('tagline', 'Short tagline (one line)'), T('description', 'About the sponsor', 'area'), T('video_url', 'Sponsor video (MP4, WebM or MOV)', 'file', 'video'), T('active', 'Active?', 'bool')] },
  products: { pk: 'product_id', title: r => `${r.name} - ${kes(r.base_price)}`, fields: [T('name', 'Name'), T('description', 'Description', 'area'), T('category', 'Category', 'select', ['JERSEY', 'TRAINING', 'FAN_GEAR']), T('base_price', 'Price (KES)', 'number'), T('image_url', 'Image (PNG or JPG)', 'file', 'image'), T('is_active', 'Active?', 'bool')] },
  variants: { pk: 'variant_id', title: r => `Product ${r.product_id} · ${r.size}: ${r.stock_qty}`, fields: [T('product_id', 'Product ID', 'number'), T('size', 'Size', 'select', ['S', 'M', 'L', 'XL', 'XXL']), T('stock_qty', 'Stock', 'number')] },
};

// Sidebar structure: same order as the list you asked for, grouped under small headings
const NAV = [
  { group: 'Matches', items: [
    { id: 'fixtures', label: 'Fixtures', icon: CalendarDays, hint: 'Matches, scores, reports and livestream links' },
    { id: 'events', label: 'Scheduled Events', icon: CalendarClock, hint: 'Events shown on the bell and the home page (visible 14 days before the start)' },
    { id: 'highlights', label: 'Highlights', icon: Video, hint: 'Highlight videos for each match' },
    { id: 'standings', label: 'Standings', icon: Trophy, hint: 'League table' },
  ] },
  { group: 'Content', items: [
    { id: 'news', label: 'News and team sheets', icon: Newspaper, hint: 'Articles, match reports and team sheets' },
  ] },
  { group: 'Club', items: [
    { id: 'players', label: 'Squad', icon: Users, hint: 'Players and staff' },
    { id: 'sponsors', label: 'Sponsors', icon: Handshake, hint: 'Partners, logos and videos' },
  ] },
  { group: 'Shop', items: [
    { id: 'products', label: 'Products', icon: Shirt, hint: 'Items for sale' },
    { id: 'variants', label: 'Stock', icon: Boxes, hint: 'Sizes and quantities in stock' },
    { id: 'orders', label: 'Orders', icon: ShoppingCart, hint: 'Customer orders and fulfilment' },
  ] },
  { group: 'Recruitment', items: [
    { id: 'trials', label: 'Trial sign-ups', icon: UserPlus, hint: 'Review and approve new player applications' },
  ] },
];
const ALL = NAV.flatMap(g => g.items);

// Little red numbers in the sidebar: pending sign-ups, orders to fulfil, events visible now
function useBadges(enabled, tab) {
  const [b, setB] = useState({});
  useEffect(() => {
    if (!enabled) return;
    let stop = false;
    const list = p => api(p, { admin: true }).then(d => (Array.isArray(d) ? d : [])).catch(() => []);
    const load = async () => {
      const [t, o, e] = await Promise.all([list('/admin/trials'), list('/admin/orders'), list('/admin/events')]);
      if (stop) return;
      setB({
        trials: t.filter(x => (x.status || 'PENDING') === 'PENDING').length,
        orders: o.filter(x => ['PAID', 'PAID_REVIEW'].includes(x.status)).length,
        events: e.filter(x => eventState(x) === 'VISIBLE NOW').length,
      });
    };
    load();
    const id = setInterval(load, 30000);
    return () => { stop = true; clearInterval(id); };
  }, [enabled, tab]);
  return b;
}

function SidebarNav({ tab, onPick, badges, onSignOut }) {
  return (
    <nav aria-label="Admin sections" className="flex h-full flex-col bg-pitch text-white">
      <div className="flex items-center gap-3 border-b border-white/15 px-5 py-4">
        <span className="grid h-10 w-10 place-items-center rounded-lg bg-gold text-ink"><LayoutDashboard size={22} /></span>
        <div>
          <p className="text-xl font-black leading-none">Admin</p>
          <p className="mt-1 text-xs text-white/70">Gusii Warriors RFC</p>
        </div>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {NAV.map(g => (
          <div key={g.group}>
            <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-widest text-gold/80">{g.group}</p>
            <ul className="space-y-1">
              {g.items.map(({ id, label, icon: Icon }) => {
                const active = tab === id, n = badges[id];
                return (
                  <li key={id}>
                    <button type="button" onClick={() => onPick(id)} aria-current={active ? 'page' : undefined}
                      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left font-bold transition ${active ? 'bg-gold text-ink shadow' : 'text-white/90 hover:bg-white/10'}`}>
                      <Icon size={19} className="shrink-0" />
                      <span className="flex-1">{label}</span>
                      {n > 0 && <span className={`grid h-5 min-w-[1.25rem] place-items-center rounded-full px-1.5 text-xs font-black ${active ? 'bg-ink text-white' : 'bg-red-600 text-white'}`}>{n}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      <div className="space-y-1 border-t border-white/15 p-3">
        <button type="button" onClick={() => window.open('/', '_blank', 'noopener,noreferrer')} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left font-bold text-white/90 hover:bg-white/10">
          <ExternalLink size={19} />View website
        </button>
        <button type="button" onClick={onSignOut} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left font-bold text-white/90 hover:bg-red-600/80">
          <LogOut size={19} />Sign out
        </button>
      </div>
    </nav>
  );
}

export default function Admin() {
  const navigate = useNavigate();
  const [tab, setTab] = useState('fixtures');
  const [drawer, setDrawer] = useState(false);
  const badges = useBadges(true, tab);

  const current = ALL.find(i => i.id === tab) || ALL[0];
  const Icon = current.icon;
  const pick = id => { setTab(id); setDrawer(false); window.scrollTo({ top: 0 }); };
  const signOut = async () => {
    try { await api('/admin/auth/logout', { method: 'POST' }); } catch { /* leave anyway */ }
    navigate('/admin-login', { replace: true });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      {/* phone and tablet: top bar that opens the menu */}
      <div className="mb-4 flex items-center justify-between rounded-xl bg-pitch px-4 py-3 text-white lg:hidden">
        <button type="button" onClick={() => setDrawer(true)} aria-label="Open admin menu" className="flex items-center gap-2 font-bold">
          <Menu size={22} />{current.label}
        </button>
        <button type="button" onClick={signOut} aria-label="Sign out"><LogOut size={20} /></button>
      </div>

      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu">
          <div className="absolute inset-0 bg-ink/60" onClick={() => setDrawer(false)} />
          <aside className="absolute left-0 top-0 h-full w-72 max-w-[85%] shadow-2xl">
            <button type="button" onClick={() => setDrawer(false)} aria-label="Close menu" className="absolute right-3 top-4 z-10 text-white"><X size={22} /></button>
            <SidebarNav tab={tab} onPick={pick} badges={badges} onSignOut={signOut} />
          </aside>
        </div>
      )}

      <div className="lg:flex lg:items-start lg:gap-6">
        <aside className="hidden w-64 shrink-0 lg:block">
          {/* fixed height, so the list inside scrolls and Sign out is always reachable */}
          <div className="sticky top-24 h-[calc(100vh-7rem)] overflow-hidden rounded-xl shadow-lg">
            <SidebarNav tab={tab} onPick={pick} badges={badges} onSignOut={signOut} />
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          <header className="mb-5 flex items-center gap-4 rounded-xl border-l-8 border-gold bg-white p-5 shadow-sm">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-pitch text-gold"><Icon size={26} /></span>
            <div className="min-w-0">
              <h1 className="text-3xl leading-none">{current.label}</h1>
              <p className="mt-1 text-sm text-ink/70">{current.hint}</p>
            </div>
          </header>

          {tab === 'orders' ? <Orders /> : tab === 'trials' ? <Trials /> : <Crud key={tab} res={tab} label={current.label} />}
        </main>
      </div>
    </div>
  );
}

function Crud({ res, label }) {
  const cfg = RES[res]; const [rows, setRows] = useState([]); const [form, setForm] = useState(null); const [msg, setMsg] = useState('');
  const [fixtures, setFixtures] = useState([]); const [q, setQ] = useState(''); const [saving, setSaving] = useState(false);
  const needsFixtures = cfg.fields.some(f => f.type === 'fixture');
  const formOpen = Boolean(form);
  const load = useCallback(() => api('/admin/' + res, { admin: true }).then(setRows).catch(e => setMsg(e.message)), [res]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (needsFixtures) api('/admin/fixtures', { admin: true }).then(setFixtures).catch(() => {}); }, [needsFixtures]);

  // Esc closes the window, and the page behind it stays still while it is open
  useEffect(() => {
    if (!formOpen) return;
    const onKey = e => { if (e.key === 'Escape') setForm(null); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [formOpen]);

  // "Saved" and "Deleted" fade away after 4 seconds
  useEffect(() => {
    if (!/^(Saved|Deleted)$/.test(msg)) return;
    const t = setTimeout(() => setMsg(''), 4000);
    return () => clearTimeout(t);
  }, [msg]);

  const fixtureLabel = f => `${f.is_home ? 'v' : '@'} ${f.opponent} · ${new Date(f.match_date).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' })}${f.status === 'POSTPONED' ? ' (postponed)' : ''}`;
  const add = () => { setMsg(''); setForm(Object.fromEntries(cfg.fields.map(f => [f.name, f.type === 'bool' ? 1 : '']))); };
  const edit = r => { setMsg(''); setForm(Object.fromEntries(cfg.fields.map(f => [f.name, f.type === 'json' ? (typeof r[f.name] === 'string' ? r[f.name] : JSON.stringify(r[f.name] ?? null)) : f.type === 'datetime-local' && r[f.name] ? toLocalInput(r[f.name]) : r[f.name] ?? '']).concat([['__id', r[cfg.pk]]]))); };
  const save = async e => {
    e.preventDefault(); setMsg('');
    if (saving) return;
    const { __id, ...body } = form;
    if (res === 'highlights' && (!body.fixture_id || !body.video_url)) { setMsg('Choose the match and upload the highlight video first.'); return; }
    setSaving(true);
    try {
      cfg.fields.filter(f => f.type === 'json').forEach(f => { body[f.name] = body[f.name] ? JSON.parse(body[f.name]) : null; });
      await api('/admin/' + res + (__id ? '/' + __id : ''), { method: __id ? 'PUT' : 'POST', body, admin: true });
      if (res === 'events') notifyEventsChanged();
      setForm(null); load(); setMsg('Saved');
    } catch (x) { setMsg(x.message); } finally { setSaving(false); }
  };
  const del = async r => {
    if (!confirm(`Delete "${cfg.title(r)}"? This cannot be undone.`)) return;
    try { await api(`/admin/${res}/${r[cfg.pk]}`, { method: 'DELETE', admin: true }); if (res === 'events') notifyEventsChanged(); load(); setMsg('Deleted'); }
    catch (x) { setMsg(/foreign key/i.test(x.message) ? 'This record is linked to other records (for example, a match that still has highlights). Remove those first.' : x.message); }
  };

  const shown = rows.filter(r => cfg.title(r).toLowerCase().includes(q.trim().toLowerCase()));
  const ok = /^(Saved|Deleted)$/.test(msg);

  return (<div className="space-y-4">
    <div className="flex flex-wrap items-center gap-3">
      <div className="relative min-w-[12rem] flex-1">
        <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink/50" />
        <input className="inp !pl-10" placeholder={`Search ${label.toLowerCase()}`} value={q} onChange={e => setQ(e.target.value)} aria-label={`Search ${label}`} />
      </div>
      <button type="button" className="btn btn-dark" onClick={add}><Plus size={18} />Add new</button>
    </div>

    {msg && <p role="status" className={`rounded-lg px-4 py-3 font-bold ${ok ? 'bg-green-100 text-green-900' : 'bg-red-100 text-red-900'}`}>{msg}</p>}

    <div className="overflow-hidden rounded-xl bg-white shadow-sm">
      <div className="flex items-center justify-between border-b bg-mist/60 px-4 py-2 text-sm font-bold text-ink/70">
        <span>{label}</span><span>{shown.length}{q ? ` of ${rows.length}` : ''} {shown.length === 1 ? 'record' : 'records'}</span>
      </div>
      {shown.length === 0
        ? <p className="px-4 py-10 text-center text-ink/60">{rows.length === 0 ? 'Nothing here yet. Click "Add new" to create the first one.' : 'No matches for your search.'}</p>
        : <ul className="divide-y">{shown.map(r => (
          <li key={r[cfg.pk]} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-mist/40">
            <span className="min-w-0 break-words font-medium">{cfg.title(r)}</span>
            <span className="flex shrink-0 gap-1">
              <button type="button" className="inline-flex items-center gap-1 rounded px-2.5 py-1.5 font-bold text-pitch hover:bg-pitch/10" onClick={() => edit(r)}><Pencil size={16} />Edit</button>
              <button type="button" className="inline-flex items-center gap-1 rounded px-2.5 py-1.5 font-bold text-red-700 hover:bg-red-50" onClick={() => del(r)}><Trash2 size={16} />Delete</button>
            </span>
          </li>))}</ul>}
    </div>

    {form && (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-ink/70 p-4" role="dialog" aria-modal="true" aria-label={`${form.__id ? 'Edit' : 'Add'} ${label}`} onClick={() => setForm(null)}>
        <form onSubmit={save} onClick={e => e.stopPropagation()} className="mx-auto my-6 w-full max-w-3xl rounded-xl bg-white shadow-2xl">
          <div className="flex items-center justify-between rounded-t-xl bg-pitch px-5 py-4 text-white">
            <h2 className="text-2xl">{form.__id ? 'Edit' : 'Add'}: {label}</h2>
            <button type="button" onClick={() => setForm(null)} aria-label="Close"><X size={22} /></button>
          </div>
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            {cfg.fields.map(f => <label key={f.name} className={f.type === 'area' || f.type === 'json' ? 'sm:col-span-2' : ''}><span className="text-sm font-bold">{f.label}</span>
              {f.type === 'file' ? <FileField kind={f.opts} value={form[f.name]} onChange={v => setForm({ ...form, [f.name]: v })} />
                : f.type === 'fixture' ? <select className="inp" required value={form[f.name] ?? ''} onChange={e => setForm({ ...form, [f.name]: e.target.value })}><option value="">Select a match</option>{fixtures.map(x => <option key={x.fixture_id} value={x.fixture_id}>{fixtureLabel(x)}</option>)}</select>
                : f.type === 'select' ? <select className="inp" value={form[f.name]} onChange={e => setForm({ ...form, [f.name]: e.target.value })}><option value="">Select</option>{f.opts.map(o => <option key={o}>{o}</option>)}</select>
                : f.type === 'bool' ? <select className="inp" value={form[f.name]} onChange={e => setForm({ ...form, [f.name]: +e.target.value })}><option value={1}>Yes</option><option value={0}>No</option></select>
                : f.type === 'area' || f.type === 'json' ? <textarea className="inp" rows={4} value={form[f.name] ?? ''} onChange={e => setForm({ ...form, [f.name]: e.target.value })} />
                : <input className="inp" type={f.type} value={form[f.name] ?? ''} onChange={e => setForm({ ...form, [f.name]: e.target.value })} />}</label>)}
          </div>
          <div className="flex gap-2 rounded-b-xl border-t bg-mist/60 px-5 py-4">
            <button className="btn btn-dark" disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
            <button type="button" className="btn bg-white" onClick={() => setForm(null)}>Cancel</button>
          </div>
        </form>
      </div>
    )}
  </div>);
}

function FileField({ kind, value, onChange }) {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const accept = kind === 'video' ? 'video/mp4,video/webm,video/quicktime' : 'image/png,image/jpeg';
  const pick = async e => {
    const file = e.target.files[0]; if (!file) return;
    setBusy(true); setErr('');
    try { onChange((await uploadFile(file)).url); } catch (x) { setErr(x.message); } finally { setBusy(false); e.target.value = ''; }
  };
  return (<div className="space-y-2">
    <input className="inp" type="file" accept={accept} onChange={pick} disabled={busy} />
    {busy && <p role="status" className="text-sm">Uploading...</p>}
    {err && <p role="alert" className="text-sm font-bold text-red-700">{err}</p>}
    {value && <div className="flex items-start gap-3">
      {isVideo(value) ? <video src={value} controls className="h-28 rounded" /> : <img src={value} alt="Uploaded preview" className="h-28 rounded" />}
      <button type="button" className="text-red-700 underline" onClick={() => onChange('')}>Remove</button></div>}
  </div>);
}

const itemsOf = o => { try { return typeof o.items_snapshot === 'string' ? JSON.parse(o.items_snapshot) : (o.items_snapshot || []); } catch { return []; } };

function Orders() {
  const [rows, setRows] = useState([]); const [filter, setFilter] = useState(''); const [msg, setMsg] = useState('');
  const load = useCallback(() => api('/admin/orders' + (filter ? '?status=' + filter : ''), { admin: true }).then(setRows).catch(e => setMsg(e.message)), [filter]);
  useEffect(() => { load(); }, [load]);
  const fulfill = async id => {
    try { await api(`/admin/orders/${id}/fulfill`, { method: 'POST', admin: true }); setMsg(''); load(); }
    catch (x) { setMsg(x.message); }
  };
  return (<div className="space-y-4">
    {msg && <p role="alert" className="rounded-lg bg-red-100 px-4 py-3 font-bold text-red-900">{msg}</p>}
    <div className="flex flex-wrap gap-2">{['', 'PENDING', 'PAID', 'PAID_REVIEW', 'FULFILLED', 'FAILED'].map(s => <button key={s} onClick={() => setFilter(s)} className={`btn ${filter === s ? 'btn-dark' : 'bg-white'}`}>{s || 'All'}</button>)}</div>
    <div className="overflow-x-auto rounded-xl bg-white shadow-sm"><table className="w-full text-left text-sm"><thead className="bg-ink text-white"><tr>{['Ref', 'Customer', 'Total', 'Items', 'Delivery', 'Receipt', 'Status', ''].map(h => <th key={h} className="p-2">{h}</th>)}</tr></thead>
      <tbody>{rows.length === 0 && <tr><td colSpan={8} className="p-6 text-center text-ink/60">No orders here.</td></tr>}{rows.map(o => <tr key={o.order_id} className="border-b align-top"><td className="p-2">{o.order_ref}</td><td className="p-2">{o.customer_name}<br />{o.customer_phone}</td><td className="p-2">{kes(o.total_amount)}</td>
        <td className="p-2">{itemsOf(o).map((it, n) => <div key={n}>{it.qty} x {it.name} ({it.size}){it.customName || it.customNumber ? <b> · print: {it.customName} {it.customNumber}</b> : null}</div>)}</td>
        <td className="p-2">{o.delivery_method}{o.delivery_address ? ` · ${o.delivery_address}` : ''}</td><td className="p-2">{o.mpesa_receipt}</td><td className="p-2 font-bold">{o.status}</td>
        <td className="p-2">{['PAID', 'PAID_REVIEW'].includes(o.status) && <button className="btn btn-dark" onClick={() => fulfill(o.order_id)}>Mark fulfilled</button>}</td></tr>)}</tbody></table></div></div>);
}

// Guess Forward or Back from the position the player typed; the admin can change it
const guessGroup = pos => {
  const p = String(pos || '').toLowerCase();
  if (/(back ?row|second ?row|front ?row|prop|hook|lock|flank|number ?8|no\.? ?8|eighth|row|forward|pack|loose|tight)/.test(p)) return 'FORWARD';
  if (/(scrum|fly|half|cent(re|er)|wing|full|back|outside|inside|utility)/.test(p)) return 'BACK';
  return '';
};
const STATUS_STYLE = { PENDING: 'bg-amber-100 text-amber-900', APPROVED: 'bg-green-100 text-green-900', REJECTED: 'bg-red-100 text-red-900' };
const STATUS_LABEL = { PENDING: 'Pending', APPROVED: 'Approved', REJECTED: 'Declined' };

function Trials() {
  const [rows, setRows] = useState([]);
  const [filter, setFilter] = useState('PENDING');
  const [review, setReview] = useState(null);
  const [form, setForm] = useState({ fullName: '', positionGroup: '', specificPosition: '', jerseyNumber: '' });
  const [msg, setMsg] = useState('');
  const [msgOk, setMsgOk] = useState(true);
  const [modalErr, setModalErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api('/admin/trials', { admin: true }).then(setRows).catch(e => { setMsg(e.message); setMsgOk(false); }), []);
  useEffect(() => { load(); }, [load]);

  const statusOf = t => t.status || 'PENDING';
  const count = s => rows.filter(t => statusOf(t) === s).length;
  const shown = rows.filter(t => filter === 'ALL' || statusOf(t) === filter);

  const startReview = t => {
    setMsg(''); setModalErr(''); setReview(t);
    setForm({ fullName: t.full_name, positionGroup: guessGroup(t.preferred_position), specificPosition: t.preferred_position || '', jerseyNumber: '' });
  };
  const approve = async e => {
    e.preventDefault(); setBusy(true); setModalErr('');
    try {
      await api(`/admin/trials/${review.signup_id}/approve`, { method: 'POST', body: form, admin: true });
      setMsg(`${form.fullName} has been approved and added to the squad.`); setMsgOk(true);
      setReview(null); load();
    } catch (x) { setModalErr(x.message); } finally { setBusy(false); }
  };
  const decline = async t => {
    if (!confirm(`Decline ${t.full_name}'s application?`)) return;
    try { await api(`/admin/trials/${t.signup_id}/reject`, { method: 'POST', admin: true }); setMsg(`${t.full_name} was declined.`); setMsgOk(true); load(); }
    catch (x) { setMsg(x.message); setMsgOk(false); }
  };
  const set = k => e => setForm({ ...form, [k]: e.target.value });

  return (<div className="space-y-4">
    {msg && <p role="status" className={`rounded-lg px-4 py-3 font-bold ${msgOk ? 'bg-green-100 text-green-900' : 'bg-red-100 text-red-900'}`}>{msg}</p>}

    <div className="flex flex-wrap gap-2">{['PENDING', 'APPROVED', 'REJECTED', 'ALL'].map(s => (
      <button key={s} onClick={() => setFilter(s)} className={`btn ${filter === s ? 'btn-dark' : 'bg-white'}`}>
        {s === 'ALL' ? 'All' : STATUS_LABEL[s]} ({s === 'ALL' ? rows.length : count(s)})
      </button>))}
    </div>

    <div className="overflow-x-auto rounded-xl bg-white shadow-sm">
      <table className="w-full text-left text-sm">
        <thead className="bg-ink text-white"><tr>
          {['No.', 'Full name', 'Age', 'Phone', 'Email', 'Preferred position', 'Previous club', 'Date of Application', 'Status', 'Action'].map(h => <th key={h} className="whitespace-nowrap p-2">{h}</th>)}
        </tr></thead>
        <tbody>
          {shown.length === 0 && <tr><td colSpan={10} className="p-6 text-center text-ink/60">No sign-ups here.</td></tr>}
          {shown.map((t, i) => {
            const st = statusOf(t);
            return (
              <tr key={t.signup_id} className="border-b align-top">
                <td className="p-2 font-bold">{i + 1}</td>
                <td className="p-2 font-bold">{t.full_name}</td>
                <td className="p-2">{t.age}</td>
                <td className="whitespace-nowrap p-2">{t.phone}</td>
                <td className="break-all p-2">{t.email || '-'}</td>
                <td className="p-2">{t.preferred_position || '-'}</td>
                <td className="p-2">{t.previous_club || '-'}</td>
                <td className="whitespace-nowrap p-2">{t.created_at ? new Date(t.created_at).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' }) : '-'}</td>
                <td className="p-2"><span className={`rounded px-2 py-1 text-xs font-bold ${STATUS_STYLE[st]}`}>{STATUS_LABEL[st]}</span></td>
                <td className="whitespace-nowrap p-2">
                  {st === 'PENDING'
                    ? <span className="flex gap-2"><button className="btn btn-dark" onClick={() => startReview(t)}>Approve</button><button className="btn bg-white" onClick={() => decline(t)}>Decline</button></span>
                    : st === 'APPROVED' ? <span className="font-bold text-pitch">In the squad</span>
                    : <span className="text-ink/60">Not accepted</span>}
                </td>
              </tr>);
          })}
        </tbody>
      </table>
    </div>

    {review && (
      <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/70 p-4" role="dialog" aria-modal="true" aria-label="Approve player" onClick={() => setReview(null)}>
        <form onSubmit={approve} onClick={e => e.stopPropagation()} className="w-full max-w-lg space-y-3 rounded-xl bg-white p-6">
          <h2 className="text-2xl">Approve and add to squad</h2>
          <p className="rounded bg-mist p-2 text-sm">Age {review.age} · {review.phone}{review.email ? ` · ${review.email}` : ''}{review.previous_club ? ` · Previous club: ${review.previous_club}` : ''}</p>
          <label className="block"><span className="text-sm font-bold">Full name</span>
            <input className="inp" required value={form.fullName} onChange={set('fullName')} /></label>
          <label className="block"><span className="text-sm font-bold">Position group</span>
            <select className="inp" required value={form.positionGroup} onChange={set('positionGroup')}>
              <option value="">Select</option><option value="FORWARD">Forward</option><option value="BACK">Back</option>
            </select></label>
          <label className="block"><span className="text-sm font-bold">Specific position</span>
            <input className="inp" value={form.specificPosition} onChange={set('specificPosition')} /></label>
          <label className="block"><span className="text-sm font-bold">Jersey number (optional, 1 to 99)</span>
            <input className="inp" type="number" min="1" max="99" value={form.jerseyNumber} onChange={set('jerseyNumber')} /></label>
          {modalErr && <p role="alert" className="font-bold text-red-700">{modalErr}</p>}
          <div className="flex gap-2">
            <button className="btn btn-dark" disabled={busy}>{busy ? 'Saving...' : 'Approve'}</button>
            <button type="button" className="btn bg-white" onClick={() => setReview(null)}>Cancel</button>
          </div>
        </form>
      </div>
    )}
  </div>);
}