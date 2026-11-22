import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import * as C from './auth/config.js';           // refuses to start without strong secrets
import { authRouter, requireAdmin, sameOrigin } from './auth/routes.js';
import { startCleanup } from './auth/rateLimit.js';
import pub from './routes/public.js';
import shop from './routes/shop.js';
import admin from './routes/admin.js';
import { paymentRouter } from './payments.js';
import { UPLOAD_DIR } from './upload.js';
process.on('unhandledRejection', e => console.error('Unhandled error:', e));
process.on('uncaughtException', e => console.error('Uncaught error:', e));

for (const k of ['MYSQL_USER', 'MYSQL_DATABASE'])
  if (process.env[k] === undefined) console.warn(`WARNING: ${k} is missing. Copy .env.example to .env (exact name) inside backend/ and restart.`);
if (C.PROD && !process.env.WEBHOOK_SECRET) console.warn('WARNING: WEBHOOK_SECRET is not set, so payment callbacks are rejected in production.');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', Number(process.env.TRUST_PROXY) || false); // number of reverse proxies in front (0 = none)
app.use(cors({ origin: C.allowedOrigins, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d', setHeaders: res => res.setHeader('X-Content-Type-Options', 'nosniff') }));
app.use('/api/payments', paymentRouter);

// ---- Admin API: nothing is reachable without a verified session, except the sign-in steps themselves ----
app.use('/api/admin', (_req, res, next) => { res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' }); next(); });
app.use('/api/admin/auth', sameOrigin, authRouter);
app.use('/api/admin', sameOrigin, requireAdmin, admin);

// ---- Public API: read endpoints, trial sign-up, shop checkout ----
app.use('/api', pub);
app.use('/api', shop);
app.get('/api/health', (_q, r) => r.json({ ok: true }));

app.use((err, _req, res, _next) => {          // never leak stack traces
  console.error(err);
  res.status(err.status && err.status < 500 ? err.status : 500).json({ error: 'Something went wrong. Please try again.' });
});

startCleanup();
app.listen(process.env.PORT || 4000, () => console.log(`API on :${process.env.PORT || 4000}`));
