import { Router } from 'express';
import crypto from 'crypto';
import { pool } from '../db.js';
import { normalizePhone, providers } from '../payments.js';

const r = Router();
const bad = (m, status = 400) => Object.assign(new Error(m), { status });
const H = fn => (req, res) => fn(req, res).catch(e => res.status(e.status || 500).json({ error: e.status ? e.message : 'Something went wrong. Try again.' }));

r.get('/products', H(async (_q, res) => {
  const [p] = await pool.query('SELECT * FROM products WHERE is_active=1');
  const [v] = await pool.query('SELECT variant_id,product_id,size,stock_qty FROM product_variants');
  res.json(p.map(x => ({ ...x, variants: v.filter(y => y.product_id === x.product_id) })));
}));

async function pushFor(o, phone) {
  const id = await providers[o.payment_provider].push({ phone, amount: o.total_amount, ref: o.order_ref });
  await pool.query('UPDATE orders SET checkout_request_id=? WHERE order_id=?', [id, o.order_id]);
}

r.post('/orders', H(async (req, res) => {
  const { name, phone, items, deliveryMethod, address, provider } = req.body;
  if (!name || !Array.isArray(items) || !items.length) throw bad('Missing order details');
  if (!['MPESA', 'AIRTEL'].includes(provider)) throw bad('Choose a payment method');
  if (deliveryMethod === 'COURIER' && !address) throw bad('Enter a delivery address');
  const msisdn = normalizePhone(phone);
  let total = 0; const snapshot = []; const used = {};
  for (const it of items) {
    const qty = Math.min(20, Math.max(1, parseInt(it.qty, 10) || 1));
    const [[v]] = await pool.query('SELECT v.variant_id,v.size,v.stock_qty,p.name,p.base_price FROM product_variants v JOIN products p ON p.product_id=v.product_id WHERE v.variant_id=? AND p.is_active=1', [it.variantId]);
    if (v) used[v.variant_id] = (used[v.variant_id] || 0) + qty;
    if (!v || v.stock_qty < used[v.variant_id]) throw bad(`${v?.name || 'Item'} is out of stock in that size`, 409);
    const print = it.customName || it.customNumber ? +process.env.PRINT_FEE || 0 : 0;
    const unit = v.base_price + print; total += unit * qty;
    snapshot.push({ variantId: v.variant_id, name: v.name, size: v.size, qty, unit, customName: it.customName || null, customNumber: it.customNumber || null });
  }
  if (deliveryMethod === 'COURIER') total += +process.env.COURIER_FEE || 0;
  const ref = 'FRC-' + crypto.randomBytes(4).toString('hex').toUpperCase();
  const [ins] = await pool.query('INSERT INTO orders(order_ref,customer_name,customer_phone,delivery_method,delivery_address,items_snapshot,total_amount,payment_provider) VALUES(?,?,?,?,?,?,?,?)',
    [ref, name, msisdn, deliveryMethod === 'COURIER' ? 'COURIER' : 'PICKUP', address || null, JSON.stringify(snapshot), total, provider]);
  try { await pushFor({ order_id: ins.insertId, order_ref: ref, total_amount: total, payment_provider: provider }, msisdn); }
  catch (e) {
    await pool.query("UPDATE orders SET status='FAILED' WHERE order_id=?", [ins.insertId]);
    console.error(e.response?.data || e);
    throw bad('Could not send the payment prompt. Check the number and try again.', 502);
  }
  res.status(201).json({ orderRef: ref, total });
}));

r.post('/orders/:ref/resend', H(async (req, res) => {
  const [[o]] = await pool.query('SELECT * FROM orders WHERE order_ref=?', [req.params.ref]);
  if (!o || o.status !== 'PENDING') throw bad('This order is no longer awaiting payment', 409);
  try { await pushFor(o, o.customer_phone); } catch { throw bad('Could not resend the prompt', 502); }
  res.json({ ok: true });
}));

r.get('/orders/:ref/status', H(async (req, res) => {
  const [[o]] = await pool.query('SELECT order_ref,status,mpesa_receipt,total_amount,delivery_method,delivery_address,items_snapshot FROM orders WHERE order_ref=?', [req.params.ref]);
  if (!o) throw bad('Order not found', 404);
  res.json(o);
}));
export default r;
