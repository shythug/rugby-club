import axios from 'axios';
import crypto from 'crypto';
import { Router } from 'express';
import { pool } from './db.js';

const daraja = () => process.env.DARAJA_ENV === 'production' ? 'https://api.safaricom.co.ke' : 'https://sandbox.safaricom.co.ke';

export function normalizePhone(p) {
  const d = String(p).replace(/\D/g, '');
  if (/^0[17]\d{8}$/.test(d)) return '254' + d.slice(1);
  if (/^254[17]\d{8}$/.test(d)) return d;
  throw Object.assign(new Error('Enter a valid number like 07XX... or 01XX...'), { status: 400 });
}

const mpesa = {
  async token() {
    const auth = Buffer.from(`${process.env.CONSUMER_KEY}:${process.env.CONSUMER_SECRET}`).toString('base64');
    const { data } = await axios.get(`${daraja()}/oauth/v1/generate?grant_type=client_credentials`, { headers: { Authorization: `Basic ${auth}` } });
    return data.access_token;
  },
  async push({ phone, amount, ref }) {
    const ts = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
    const password = Buffer.from(process.env.SHORTCODE + process.env.PASSKEY + ts).toString('base64');
    const { data } = await axios.post(`${daraja()}/mpesa/stkpush/v1/processrequest`, {
      BusinessShortCode: process.env.SHORTCODE, Password: password, Timestamp: ts, TransactionType: 'CustomerPayBillOnline',
      Amount: Math.ceil(amount), PartyA: phone, PartyB: process.env.SHORTCODE, PhoneNumber: phone,
      CallBackURL: process.env.CALLBACK_URL, AccountReference: ref, TransactionDesc: 'Club shop order',
    }, { headers: { Authorization: `Bearer ${await this.token()}` } });
    return data.CheckoutRequestID;
  },
};

const airtel = {
  async token() {
    const { data } = await axios.post(`${process.env.AIRTEL_BASE_URL}/auth/oauth2/token`,
      { client_id: process.env.AIRTEL_CLIENT_ID, client_secret: process.env.AIRTEL_CLIENT_SECRET, grant_type: 'client_credentials' });
    return data.access_token;
  },
  async push({ phone, amount, ref }) {
    await axios.post(`${process.env.AIRTEL_BASE_URL}/merchant/v2/payments/`, {
      reference: 'Club shop', subscriber: { country: 'KE', currency: 'KES', msisdn: phone.slice(3) },
      transaction: { amount: Math.ceil(amount), country: 'KE', currency: 'KES', id: ref },
    }, { headers: { Authorization: `Bearer ${await this.token()}`, 'X-Country': 'KE', 'X-Currency': 'KES' } });
    return ref; // Airtel callbacks echo our transaction id
  },
};

export const providers = { MPESA: mpesa, AIRTEL: airtel };

/** Atomic, idempotent order confirmation. */
export async function settleOrder({ checkoutId, success, receipt, resultCode, resultDesc, raw }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM orders WHERE checkout_request_id=? FOR UPDATE', [checkoutId]);
    if (!rows.length) { await conn.rollback(); return 'UNKNOWN'; }
    const order = rows[0];
    await conn.query('INSERT INTO payment_logs(order_id,result_code,result_desc,raw_payload) VALUES(?,?,?,?)',
      [order.order_id, String(resultCode), String(resultDesc || '').slice(0, 255), JSON.stringify(raw)]);
    if (order.status !== 'PENDING') { await conn.commit(); return 'DUPLICATE'; }
    if (!success) {
      await conn.query("UPDATE orders SET status='FAILED' WHERE order_id=?", [order.order_id]);
      await conn.commit(); return 'FAILED';
    }
    const items = typeof order.items_snapshot === 'string' ? JSON.parse(order.items_snapshot) : order.items_snapshot;
    await conn.query('SAVEPOINT stock');
    let ok = true;
    for (const it of items) {
      const [r] = await conn.query('UPDATE product_variants SET stock_qty=stock_qty-? WHERE variant_id=? AND stock_qty>=?', [it.qty, it.variantId, it.qty]);
      if (!r.affectedRows) { ok = false; break; }
    }
    if (!ok) await conn.query('ROLLBACK TO SAVEPOINT stock');
    await conn.query('UPDATE orders SET status=?, mpesa_receipt=? WHERE order_id=?', [ok ? 'PAID' : 'PAID_REVIEW', receipt, order.order_id]);
    await conn.commit();
    return ok ? 'PAID' : 'PAID_REVIEW';
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}

export const paymentRouter = Router();

// Safaricom and Airtel call these URLs without a login, so the callback URL carries a secret: ...webhook?key=WEBHOOK_SECRET
const webhookAllowed = req => {
  const want = process.env.WEBHOOK_SECRET || '';
  if (!want) return process.env.NODE_ENV !== 'production';   // production refuses callbacks until a secret is set
  const got = Buffer.from(String(req.query.key || '')), exp = Buffer.from(want);
  return got.length === exp.length && crypto.timingSafeEqual(got, exp);
};

paymentRouter.post('/webhook', async (req, res) => {
  if (!webhookAllowed(req)) return res.sendStatus(403);
  try {
    const cb = req.body?.Body?.stkCallback;
    if (cb) {
      const meta = Object.fromEntries((cb.CallbackMetadata?.Item || []).map(i => [i.Name, i.Value]));
      await settleOrder({ checkoutId: cb.CheckoutRequestID, success: cb.ResultCode === 0, receipt: meta.MpesaReceiptNumber || null,
        resultCode: cb.ResultCode, resultDesc: cb.ResultDesc, raw: req.body });
    }
  } catch (e) { console.error('webhook error', e); }
  res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
});

paymentRouter.post('/airtel-webhook', async (req, res) => {
  if (!webhookAllowed(req)) return res.sendStatus(403);
  try {
    const t = req.body?.transaction;
    if (t) await settleOrder({ checkoutId: t.id, success: t.status_code === 'TS', receipt: t.airtel_money_id || null,
      resultCode: t.status_code, resultDesc: t.message, raw: req.body });
  } catch (e) { console.error('airtel webhook error', e); }
  res.json({ status: 'ok' });
});
