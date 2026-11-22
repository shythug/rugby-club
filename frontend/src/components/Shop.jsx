import { useState, useEffect, useRef } from 'react';
import { ShoppingBag, Loader2, CheckCircle2, XCircle, Minus, Plus } from 'lucide-react';
import { api, useApi, kes } from '../api.js';

const PRINT_FEE = 500, COURIER_FEE = 300; // display only; the server recalculates the real total
const MAX_PER_LINE = 20;

function Stepper({ value, max, onChange, label }) {
  return (
    <div className="inline-flex items-center border border-black/30 rounded bg-white text-ink" role="group" aria-label={label}>
      <button type="button" className="px-3 py-2 disabled:opacity-40" aria-label="Decrease quantity" disabled={value <= 1} onClick={() => onChange(value - 1)}><Minus size={16} /></button>
      <span className="min-w-[2.5rem] text-center font-black" aria-live="polite">{value}</span>
      <button type="button" className="px-3 py-2 disabled:opacity-40" aria-label="Increase quantity" disabled={value >= max} onClick={() => onChange(value + 1)}><Plus size={16} /></button>
    </div>
  );
}

export default function Shop() {
  const products = useApi('/products');
  const [cart, setCart] = useState([]);
  const [co, setCo] = useState(false);
  // how many of this size are already in the cart, across all lines
  const inCart = variantId => cart.filter(x => x.variantId === variantId).reduce((s, x) => s + x.qty, 0);
  // identical size and identical printing: add to the existing line; anything different gets its own line
  const add = it => setCart(c => {
    const i = c.findIndex(x => x.variantId === it.variantId && x.customName === it.customName && x.customNumber === it.customNumber);
    if (i < 0) return [...c, it];
    const next = [...c];
    next[i] = { ...next[i], qty: Math.min(next[i].max, next[i].qty + it.qty) };
    return next;
  });
  const items = cart.reduce((s, i) => s + i.qty, 0);
  return (
    // Full-width green-950 layer, so the sides and the area below the content are green too
    <div className="min-h-[calc(100vh-7.5rem)] bg-green-950 text-white">
      <div className="wrap">
        <div className="flex items-center justify-between mb-4"><h1 className="text-4xl">Club Shop</h1>
          <button className="btn" disabled={!items} onClick={() => setCo(true)}><ShoppingBag size={18} />Checkout ({items})</button></div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">{products.map(p => <Product key={p.product_id} p={p} onAdd={add} inCart={inCart} />)}</div>
        {co && <Checkout cart={cart} setCart={setCart} onClose={() => setCo(false)} />}
      </div>
    </div>
  );
}

const MAX_ROWS = 10;

function Product({ p, onAdd, inCart }) {
  const custom = p.category === 'JERSEY';
  const word = custom ? 'size group' : 'item';
  const nextId = useRef(2);
  const blankPrint = () => ({ name: '', num: '' });
  const blank = id => ({ id, vid: '', qty: 1, prints: [blankPrint()] });

  const [lines, setLines] = useState([blank(1)]);
  const [added, setAdded] = useState('');

  const variantOf = id => p.variants.find(x => x.variant_id === +id);
  const capOf = v => Math.min(v.stock_qty, MAX_PER_LINE);
  const roomOf = v => Math.max(0, capOf(v) - inCart(v.variant_id));
  const usedElsewhere = (vid, id) =>
    lines.filter(l => l.id !== id && +l.vid === +vid).reduce((s, l) => s + l.qty, 0);
  const left = (v, id) => Math.max(0, roomOf(v) - usedElsewhere(v.variant_id, id));

  // Resize the prints array cleanly whenever qty changes
  const syncPrints = (prints, qty) =>
    Array.from({ length: qty }, (_, idx) => prints[idx] || blankPrint());

  // Calculate price per individual jersey (base + print fee if name or number is filled)
  const unitPrice = pr => p.base_price + (custom && (pr?.name || pr?.num) ? PRINT_FEE : 0);

  // Sum price for a single size row across all its jerseys
  const lineTotal = l => {
    if (!l.vid) return 0;
    if (!custom) return p.base_price * l.qty;
    return l.prints.reduce((s, pr) => s + unitPrice(pr), 0);
  };

  const count = lines.reduce((s, l) => s + (l.vid ? l.qty : 0), 0);
  const total = lines.reduce((s, l) => s + lineTotal(l), 0);
  const missing = lines.findIndex(l => !l.vid);
  const noStock = p.variants.every(v => roomOf(v) < 1);
  const canAddAnother =
    lines.length < MAX_ROWS &&
    p.variants.some(v => roomOf(v) - usedElsewhere(v.variant_id, -1) > 0);

  // Check duplicate numbers across ALL jerseys in ALL size groups
  const allNums = custom
    ? lines.flatMap(l => (l.vid ? l.prints.map(pr => pr.num).filter(Boolean) : []))
    : [];
  const dupNumbers = custom && new Set(allNums).size < allNums.length;

  const update = (id, patch) => {
    setAdded('');
    setLines(ls => ls.map(l => (l.id === id ? { ...l, ...patch } : l)));
  };

  const setQty = (l, q) => {
    const clamped = Math.max(1, q);
    update(l.id, {
      qty: clamped,
      prints: custom ? syncPrints(l.prints, clamped) : l.prints,
    });
  };

  const updatePrint = (lineId, idx, patch) => {
    setAdded('');
    setLines(ls =>
      ls.map(l => {
        if (l.id !== lineId) return l;
        const prints = l.prints.map((pr, i) => (i === idx ? { ...pr, ...patch } : pr));
        return { ...l, prints };
      })
    );
  };

  const addLine = () => {
    setAdded('');
    setLines(ls => [...ls, blank(nextId.current++)]);
  };

  const removeLine = id => {
    setAdded('');
    setLines(ls => ls.filter(l => l.id !== id));
  };

  const pickSize = (l, x) => {
    const avail = left(x, l.id);
    const nextQty = Math.min(Math.max(1, l.qty), Math.max(1, avail));
    update(l.id, {
      vid: x.variant_id,
      qty: nextQty,
      prints: custom ? syncPrints(l.prints, nextQty) : l.prints,
    });
  };

  const addToCart = () => {
    lines.forEach(l => {
      const v = variantOf(l.vid);
      if (custom) {
        // Dispatch each jersey individually so every name/number stays separate in the cart
        l.prints.forEach(pr => {
          onAdd({
            variantId: v.variant_id,
            qty: 1,
            max: capOf(v),
            label: `${p.name} (${v.size})`,
            price: unitPrice(pr),
            customName: pr.name.trim(),
            customNumber: pr.num,
          });
        });
      } else {
        onAdd({
          variantId: v.variant_id,
          qty: l.qty,
          max: capOf(v),
          label: `${p.name} (${v.size})`,
          price: p.base_price,
          customName: '',
          customNumber: '',
        });
      }
    });

    setAdded(`Added ${count} to cart`);
    nextId.current = 2;
    setLines([blank(1)]);
  };

  return (
    <div className="bg-amber-600 text-ink rounded p-4 flex flex-col gap-2">
      <div className="aspect-[4/3] bg-pitch/10 rounded grid place-items-center">
        {p.image_url ? (
          <img src={p.image_url} alt={p.name} className="w-full h-full object-cover rounded" />
        ) : (
          <span className="text-pitch font-black text-xl">{p.category.replace('_', ' ')}</span>
        )}
      </div>

      <h2 className="text-xl">{p.name}</h2>
      <p className="text-sm">{p.description}</p>
      <b>{kes(p.base_price)}</b>

      {lines.map((l, i) => {
        const v = variantOf(l.vid);
        const remaining = v ? left(v, l.id) : 0;

        return (
          <div
            key={l.id}
            role="group"
            aria-label={`${word} ${i + 1}`}
            className="rounded border border-ink/20 bg-white/20 p-2 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-black">
                {v ? `${v.size} (${l.qty})` : `Size ${i + 1}`}
              </p>
              <span className="flex items-center gap-3 text-sm">
                {v && <b>{kes(lineTotal(l))}</b>}
                {lines.length > 1 && (
                  <button
                    type="button"
                    className="underline font-bold"
                    onClick={() => removeLine(l.id)}
                  >
                    Remove
                  </button>
                )}
              </span>
            </div>

            <div
              className="flex flex-wrap gap-2"
              role="radiogroup"
              aria-label={`Size for ${word} ${i + 1}`}
            >
              {p.variants.map(x => {
                const on = +l.vid === x.variant_id;
                const ok = on || (x.stock_qty > 0 && left(x, l.id) > 0);
                return (
                  <button
                    key={x.variant_id}
                    type="button"
                    disabled={!ok}
                    aria-pressed={on}
                    onClick={() => pickSize(l, x)}
                    className={`px-3 py-1 rounded border font-bold ${
                      on ? 'bg-pitch text-white border-pitch' : 'bg-white/40 border-ink/30'
                    } disabled:line-through disabled:opacity-40`}
                  >
                    {x.size}
                  </button>
                );
              })}
            </div>

            {v && roomOf(v) <= 5 && (
              <p className="text-sm font-bold text-red-800">
                {`Only ${roomOf(v)} left in ${v.size}`}
              </p>
            )}

            {v && (
              <Stepper
                value={l.qty}
                max={Math.max(1, remaining)}
                onChange={q => setQty(l, q)}
                label={`How many in size ${v.size}`}
              />
            )}

            {custom && v && (
              <div className="space-y-2 pt-1">
                {l.prints.map((pr, idx) => (
                  <div key={idx} className="grid grid-cols-3 gap-2 items-center">
                    <input
                      className="inp col-span-2"
                      aria-label={`Name for ${v.size} jersey ${idx + 1}`}
                      maxLength={12}
                      value={pr.name}
                      placeholder={`#${idx + 1} Name (+${kes(PRINT_FEE)})`}
                      onChange={e => updatePrint(l.id, idx, { name: e.target.value })}
                    />
                    <input
                      className="inp"
                      aria-label={`Number for ${v.size} jersey ${idx + 1}`}
                      placeholder="No."
                      maxLength={2}
                      value={pr.num}
                      onChange={e =>
                        updatePrint(l.id, idx, { num: e.target.value.replace(/\D/g, '') })
                      }
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}

      <button
        type="button"
        className="rounded border-2 border-dashed border-ink/40 px-3 py-2 font-bold hover:bg-white/30 disabled:opacity-40"
        disabled={!canAddAnother}
        onClick={addLine}
      >
        + Add another size
      </button>

      {custom && (
        <p className="text-xs">
          Pick a size and quantity to brand each jersey separately, then click "+ Add another size" for more sizes. Leave name and number blank for no printing.
        </p>
      )}

      {dupNumbers && (
        <p className="text-xs font-bold text-red-800">
          Two jerseys have the same number. That is fine if you meant it.
        </p>
      )}

      {count > 0 && (
        <p className="text-right text-sm font-black">
          {count > 1 ? `${count} items = ${kes(total)}` : kes(total)}
        </p>
      )}

      <button
        type="button"
        className="btn btn-dark mt-auto"
        disabled={missing >= 0 || noStock}
        onClick={addToCart}
      >
        {noStock
          ? 'Already in cart / sold out'
          : missing >= 0
          ? `Choose a size for ${word} ${missing + 1}`
          : `Add ${count} to cart`}
      </button>

      {added && (
        <p role="status" className="text-sm font-bold text-pitch">
          {added}
        </p>
      )}
    </div>
  );
}

function Checkout({ cart, setCart, onClose }) {
  const [f, setF] = useState({ name: '', phone: '', delivery: 'PICKUP', address: '', provider: 'MPESA' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [ref, setRef] = useState(null);
  const total = cart.reduce((s, i) => s + i.price * i.qty, 0) + (f.delivery === 'COURIER' ? COURIER_FEE : 0);
  const set = k => e => setF({ ...f, [k]: e.target.value });
  // how many of the same size sit on the other cart lines (a size has one shared stock)
  const others = k => cart.reduce((s, x, j) => (j !== k && x.variantId === cart[k].variantId ? s + x.qty : s), 0);
  const maxFor = k => Math.max(1, cart[k].max - others(k));
  const setQtyAt = (k, q) => setCart(cart.map((i, j) => j === k ? { ...i, qty: Math.max(1, Math.min(maxFor(k), q)) } : i));
  const pay = async e => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const r = await api('/orders', { method: 'POST', body: { name: f.name, phone: f.phone, deliveryMethod: f.delivery, address: f.address, provider: f.provider,
        items: cart.map(i => ({ variantId: i.variantId, qty: i.qty, customName: i.customName, customNumber: i.customNumber })) } });
      setRef(r.orderRef);
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  if (ref) return <StkModal orderRef={ref} onDone={() => { setCart([]); onClose(); }} onCancel={() => setRef(null)} />;
  return (<div className="fixed inset-0 bg-ink/70 z-40 grid place-items-center p-4 overflow-y-auto" role="dialog" aria-modal="true">
    <form onSubmit={pay} className="bg-amber-600 text-ink rounded max-w-lg w-full p-6 space-y-3">
      <h2 className="text-3xl">Checkout</h2>
      <ul className="text-sm divide-y divide-black/20">{cart.map((i, k) => <li key={k} className="py-2 flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0">{i.label}{i.customName || i.customNumber ? ` · print: ${i.customName} ${i.customNumber}` : ''}<br /><span className="text-ink/80">{kes(i.price)} each</span></span>
        <span className="flex items-center gap-2">
          <Stepper value={i.qty} max={maxFor(k)} onChange={q => setQtyAt(k, q)} label={`Quantity for ${i.label}`} />
          <b className="min-w-[5.5rem] text-right">{kes(i.price * i.qty)}</b>
          <button type="button" className="underline" onClick={() => setCart(cart.filter((_, j) => j !== k))}>Remove</button>
        </span></li>)}</ul>
      <input className="inp" placeholder="Full name" required value={f.name} onChange={set('name')} />
      <fieldset className="grid grid-cols-2 gap-2"><legend className="font-bold">Delivery</legend>
        {[['PICKUP', 'Matchday clubhouse pickup (free)'], ['COURIER', `Courier delivery (+${kes(COURIER_FEE)})`]].map(([v, l]) =>
          <label key={v} className={`border rounded p-2 text-sm cursor-pointer ${f.delivery === v ? 'border-green-950 bg-green-950/15 font-bold' : 'border-black/30'}`}><input type="radio" className="mr-1" checked={f.delivery === v} onChange={() => setF({ ...f, delivery: v })} />{l}</label>)}</fieldset>
      {f.delivery === 'COURIER' && <input className="inp" placeholder="Delivery address" required value={f.address} onChange={set('address')} />}
      <fieldset className="grid grid-cols-2 gap-2"><legend className="font-bold">Pay with</legend>
        {[['MPESA', 'M-Pesa Express'], ['AIRTEL', 'Airtel Money']].map(([v, l]) =>
          <label key={v} className={`border rounded p-2 cursor-pointer ${f.provider === v ? 'border-green-950 bg-green-950/15 font-bold' : 'border-black/30'}`}><input type="radio" className="mr-1" checked={f.provider === v} onChange={() => setF({ ...f, provider: v })} />{l}</label>)}</fieldset>
      <input className="inp" inputMode="tel" placeholder="Phone: 07XX... or 01XX..." required pattern="(0|254)[17][0-9]{8}" value={f.phone} onChange={set('phone')} />
      {err && <p role="alert" className="text-red-900 font-bold">{err}</p>}
      <button className="btn btn-dark w-full" disabled={busy || !cart.length}>{busy ? <Loader2 className="animate-spin" /> : null}Pay {kes(total)}</button>
      <button type="button" className="underline w-full" onClick={onClose}>Back to shop</button>
    </form></div>);
}

function StkModal({ orderRef, onDone, onCancel }) {
  const [left, setLeft] = useState(60); const [order, setOrder] = useState(null); const [note, setNote] = useState('');
  const timer = useRef();
  useEffect(() => { // countdown
    timer.current = setInterval(() => setLeft(l => Math.max(0, l - 1)), 1000); return () => clearInterval(timer.current);
  }, []);
  useEffect(() => { // status polling
    let stop = false;
    const tick = async () => { try { const o = await api(`/orders/${orderRef}/status`); if (!stop) setOrder(o); } catch {} };
    tick(); const id = setInterval(() => { if (!stop) tick(); }, 3000);
    return () => { stop = true; clearInterval(id); };
  }, [orderRef]);
  const status = order?.status;
  const resend = async () => { setNote(''); try { await api(`/orders/${orderRef}/resend`, { method: 'POST' }); setLeft(60); setNote('Prompt sent again.'); } catch (e) { setNote(e.message); } };
  const paid = ['PAID', 'PAID_REVIEW', 'FULFILLED'].includes(status);
  return (<div className="fixed inset-0 bg-ink/80 z-50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-live="polite">
    <div className="bg-amber-600 text-ink rounded max-w-md w-full p-6 text-center space-y-3">
      {paid ? <>
        <CheckCircle2 className="mx-auto text-green-950" size={56} /><h2 className="text-3xl">Order confirmed</h2>
        <div className="bg-green-950 text-white rounded p-3 text-left text-sm"><p>Order: <b>{orderRef}</b></p><p>Transaction code: <b>{order.mpesa_receipt}</b></p><p>Paid: <b>{kes(order.total_amount)}</b></p>
          <p className="mt-2">{order.delivery_method === 'PICKUP' ? 'Collect your order at the clubhouse on the next matchday. Show this code at the desk.' : `We will deliver to ${order.delivery_address}. Expect a call from the courier.`}</p>
          {status === 'PAID_REVIEW' && <p className="mt-2 font-bold text-gold">One item sold out while you paid. The club will contact you to sort it out.</p>}</div>
        <button className="btn btn-dark w-full" onClick={onDone}>Done</button></>
      : status === 'FAILED' ? <>
        <XCircle className="mx-auto text-red-900" size={56} /><h2 className="text-3xl">Payment not completed</h2><p>The payment was cancelled or declined. You have not been charged.</p>
        <button className="btn btn-dark w-full" onClick={onCancel}>Try again</button></>
      : <>
        <Loader2 className="mx-auto animate-spin text-green-950" size={48} /><h2 className="text-3xl">Check your phone</h2><p>Enter your PIN to approve the payment.</p>
        <p className="text-5xl font-black tabular-nums">{left}s</p>
        {left === 0 && <p>Nothing yet? Resend the prompt, or keep waiting. We are still listening.</p>}
        {note && <p role="status" className="text-sm">{note}</p>}
        <button className="btn btn-dark w-full" onClick={resend} disabled={left > 0 && left > 45}>Resend prompt</button>
        <button className="underline" onClick={onCancel}>Cancel</button></>}
    </div></div>);
}
