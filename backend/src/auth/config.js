import crypto from 'crypto';

// Fail closed: the server refuses to start without strong secrets.
const need = (name, min = 1) => {
  const v = process.env[name];
  if (!v || v.length < min) {
    console.error(`FATAL: ${name} must be set${min > 1 ? ` (at least ${min} characters)` : ''}. See .env.example.`);
    process.exit(1);
  }
  return v;
};
const num = (name, fallback, lo, hi) => Math.min(hi, Math.max(lo, Number(process.env[name]) || fallback));

export const PROD = process.env.NODE_ENV === 'production';
export const JWT_SECRET = need('JWT_SECRET', 32);
export const OTP_PEPPER = need('OTP_PEPPER', 32);
if (JWT_SECRET === OTP_PEPPER) { console.error('FATAL: JWT_SECRET and OTP_PEPPER must be different values.'); process.exit(1); }

export const SESSION_HOURS = num('SESSION_HOURS', 2, 0.25, 12);   // short-lived admin session
export const OTP_MAX_ATTEMPTS = num('OTP_MAX_ATTEMPTS', 5, 3, 5); // wrong guesses before the code is locked
export const OTP_TTL_MIN = 1;            // a code is valid for 1 minute
export const RESEND_COOLDOWN_SEC = 60;   // wait between code emails
export const MAX_RESENDS = 3;            // extra codes per sign-in attempt
export const FLOW_WINDOW_MIN = 15;       // the whole password -> code step must finish within 15 minutes
export const MAX_ADMINS = 4;
export const COOKIE_NAME = 'gw_admin';
export const JWT_ISSUER = 'gusii-warriors-api';
export const JWT_AUDIENCE = 'gusii-warriors-admin';
export const allowedOrigins = (process.env.FRONTEND_ORIGIN || 'http://localhost:5173').split(',').map(s => s.trim()).filter(Boolean);

export const normEmail = e => String(e || '').trim().toLowerCase();
export const sha256 = s => crypto.createHash('sha256').update(String(s)).digest('hex');
// Codes are stored as HMAC(secret pepper, challengeId:code): useless to anyone who only has the database
export const hmac = s => crypto.createHmac('sha256', OTP_PEPPER).update(String(s)).digest('hex');
export const safeEqualHex = (a, b) => {
  const x = Buffer.from(String(a), 'hex'), y = Buffer.from(String(b), 'hex');
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
};
export const maskEmail = e => { const [u, d] = String(e).split('@'); return `${u[0]}***@${d}`; };