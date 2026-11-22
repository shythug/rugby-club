import { Router } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from '../db.js';
import * as C from './config.js';
import { allow } from './rateLimit.js';
import { sendOtpEmail } from './mailer.js';
import { verifyTotp, openSecret } from './totp.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// One wording for every failure, so nothing reveals which emails are administrators
const BAD_LOGIN = { error: 'Invalid credentials.' };
const BAD_CODE = { error: 'Invalid or expired code.' };
const RESTART = { error: 'This sign-in session has expired. Please sign in again.', restart: true };
const TOO_MANY = { error: 'Too many attempts. Please wait a while and try again.' };
// A real bcrypt hash of a random string. Unknown emails are compared against it, so they cost the same time as real ones.
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 12);

const cookieOpts = { httpOnly: true, secure: C.PROD, sameSite: 'strict', path: '/api' };
const parseCookies = header => Object.fromEntries(String(header || '').split(';').map(p => p.trim()).filter(Boolean).map(p => {
  const i = p.indexOf('='); return [p.slice(0, i), decodeURIComponent(p.slice(i + 1))];
}));

/** Blocks cross-site state-changing requests (on top of SameSite=Strict cookies). */
export function sameOrigin(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.headers.origin;
  if (origin && !C.allowedOrigins.includes(origin)) return res.status(403).json({ error: 'Forbidden.' });
  next();
}

/** Every admin route goes through this: a valid signed cookie AND a live server-side session AND an active admin row. */
export async function requireAdmin(req, res, next) {
  try {
    const token = parseCookies(req.headers.cookie)[C.COOKIE_NAME];
    if (!token) return res.status(401).json({ error: 'Not signed in.' });
    const p = jwt.verify(token, C.JWT_SECRET, { algorithms: ['HS256'], issuer: C.JWT_ISSUER, audience: C.JWT_AUDIENCE });
    const [[s]] = await pool.query(
      `SELECT s.session_id, a.admin_id, a.email, a.is_active
         FROM admin_sessions s JOIN admins a ON a.admin_id = s.admin_id
        WHERE s.session_id=? AND s.admin_id=? AND s.revoked_at IS NULL AND s.expires_at > NOW()`, [p.sid, p.aid]);
    if (!s || !s.is_active) return res.status(401).json({ error: 'Not signed in.' });
    req.admin = { id: s.admin_id, email: s.email, sessionId: s.session_id };
    next();
  } catch { res.status(401).json({ error: 'Not signed in.' }); }
}

/** Creates a fresh code, supersedes any earlier active one, stores only its HMAC, then emails it. */
async function startChallenge(admin, req, previous = null) {
  if (!(await allow([['SEND', 'EMAIL', admin.email]]))) return { status: 429, body: TOO_MANY };
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0'); // cryptographically random
  const id = crypto.randomUUID();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query("UPDATE admin_otp_challenges SET status='SUPERSEDED' WHERE admin_id=? AND status='ACTIVE'", [admin.admin_id]);
    await conn.query(
      `INSERT INTO admin_otp_challenges(challenge_id,admin_id,otp_hash,expires_at,max_attempts,flow_started_at,resend_count,ip_hash)
       VALUES(?,?,?,DATE_ADD(NOW(), INTERVAL ? MINUTE),?,COALESCE(?, NOW()),?,?)`,
      [id, admin.admin_id, C.hmac(`${id}:${code}`), C.OTP_TTL_MIN, C.OTP_MAX_ATTEMPTS,
        previous ? previous.flow_started_at : null, previous ? previous.resend_count + 1 : 0, C.sha256(req.ip)]);
    await conn.commit();
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
  let via;
  try { via = await sendOtpEmail(admin.email, code); }
  catch (e) {
    console.error('OTP email failed:', e.message);
    await pool.query("UPDATE admin_otp_challenges SET status='SUPERSEDED' WHERE challenge_id=?", [id]);
    return { status: 502, body: { error: 'We could not send the verification code. Please try again shortly.' } };
  }
  return { ok: true, id, via };
}

/** Challenge for an admin who uses an authenticator app: nothing is emailed, the app makes the code. */
async function startTotpChallenge(admin, req) {
  const id = crypto.randomUUID();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query("UPDATE admin_otp_challenges SET status='SUPERSEDED' WHERE admin_id=? AND status='ACTIVE'", [admin.admin_id]);
    await conn.query(
      `INSERT INTO admin_otp_challenges(challenge_id,admin_id,otp_hash,expires_at,max_attempts,flow_started_at,resend_count,ip_hash)
       VALUES(?,?,?,DATE_ADD(NOW(), INTERVAL ? MINUTE),?,NOW(),0,?)`,
      [id, admin.admin_id, C.hmac(`${id}:totp`), C.OTP_TTL_MIN, C.OTP_MAX_ATTEMPTS, C.sha256(req.ip)]);
    await conn.commit();
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
  return id;
}

const router = Router();

// Step 1: email + password. No code is created or emailed unless the password is right.
router.post('/login', async (req, res, next) => {
  try {
    const email = C.normEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || email.length > 254 || !password || password.length > 200) return res.status(401).json(BAD_LOGIN);
    if (!(await allow([['LOGIN', 'IP', req.ip], ['LOGIN', 'EMAIL', email]]))) return res.status(429).json(TOO_MANY);

    const [[admin]] = await pool.query('SELECT admin_id,email,password_hash,is_active,totp_enabled FROM admins WHERE email=?', [email]);
    const passwordOk = await bcrypt.compare(password, admin ? admin.password_hash : DUMMY_HASH); // runs for unknown emails too
    if (!admin || !admin.is_active || !passwordOk) return res.status(401).json(BAD_LOGIN);

    if (admin.totp_enabled) {   // authenticator-app admin: the app makes the code, so nothing is emailed
      const id = await startTotpChallenge(admin, req);
      return res.json({ challengeId: id, method: 'totp', expiresInSeconds: C.OTP_TTL_MIN * 60 });
    }
    const r = await startChallenge(admin, req);
    if (!r.ok) return res.status(r.status).json(r.body);
    res.json({ challengeId: r.id, method: 'email', delivery: r.via, maskedEmail: C.maskEmail(admin.email), expiresInSeconds: C.OTP_TTL_MIN * 60, resendAfterSeconds: C.RESEND_COOLDOWN_SEC });
  } catch (e) { next(e); }
});

// New code for the same sign-in attempt (after the cooldown). The older code stops working.
router.post('/resend', async (req, res, next) => {
  try {
    const id = String(req.body?.challengeId || '');
    if (!UUID.test(id)) return res.status(401).json(RESTART);
    if (!(await allow([['RESEND', 'IP', req.ip]]))) return res.status(429).json(TOO_MANY);
    const [[c]] = await pool.query(
      `SELECT c.*, a.email, a.is_active, a.totp_enabled,
              TIMESTAMPDIFF(SECOND, c.created_at, NOW()) AS age,
              TIMESTAMPDIFF(MINUTE, c.flow_started_at, NOW()) AS flow_age
         FROM admin_otp_challenges c JOIN admins a ON a.admin_id = c.admin_id WHERE c.challenge_id=?`, [id]);
    if (!c || !c.is_active || !['ACTIVE', 'EXPIRED'].includes(c.status) || c.flow_age >= C.FLOW_WINDOW_MIN || c.resend_count >= C.MAX_RESENDS) return res.status(401).json(RESTART);
    if (c.totp_enabled) return res.status(400).json({ error: 'Your code comes from your authenticator app. Open the app to see it.' });
    if (c.age < C.RESEND_COOLDOWN_SEC) return res.status(429).json({ error: 'Please wait a moment before requesting another code.', retryAfterSeconds: C.RESEND_COOLDOWN_SEC - c.age });
    const r = await startChallenge({ admin_id: c.admin_id, email: c.email }, req, c);
    if (!r.ok) return res.status(r.status).json(r.body);
    res.json({ challengeId: r.id, expiresInSeconds: C.OTP_TTL_MIN * 60, resendAfterSeconds: C.RESEND_COOLDOWN_SEC, resendsLeft: C.MAX_RESENDS - (c.resend_count + 1) });
  } catch (e) { next(e); }
});

// Step 2: the 6-digit code (emailed, or from the authenticator app). Single use, locked after too many wrong guesses.
router.post('/verify', async (req, res, next) => {
  const id = String(req.body?.challengeId || '');
  const code = String(req.body?.code || '').replace(/\s/g, '');
  if (!UUID.test(id) || !/^\d{6}$/.test(code)) return res.status(401).json(BAD_CODE);
  let conn;
  try {
    if (!(await allow([['VERIFY', 'IP', req.ip]]))) return res.status(429).json(TOO_MANY);
    conn = await pool.getConnection();
    await conn.beginTransaction();
    const [[c]] = await conn.query(
      `SELECT c.*, a.email, a.is_active, a.totp_enabled, a.totp_secret_enc, a.totp_last_step, (c.expires_at < NOW()) AS expired
         FROM admin_otp_challenges c JOIN admins a ON a.admin_id = c.admin_id WHERE c.challenge_id=? FOR UPDATE`, [id]);
    if (!c || !c.is_active || c.status !== 'ACTIVE') { await conn.rollback(); return res.status(401).json(BAD_CODE); }
    if (c.expired) {
      await conn.query("UPDATE admin_otp_challenges SET status='EXPIRED' WHERE challenge_id=?", [id]);
      await conn.commit(); return res.status(401).json(BAD_CODE);
    }
    if (!(await allow([['VERIFY', 'EMAIL', c.email]]))) { await conn.rollback(); return res.status(429).json(TOO_MANY); }

    let step = null, matched;
    if (c.totp_enabled) {       // authenticator app: the code must fit this 30-second window AND be newer than the last one used
      try { step = verifyTotp(openSecret(c.totp_secret_enc), code); } catch { step = null; }
      matched = step !== null && (c.totp_last_step === null || step > Number(c.totp_last_step));
    } else matched = C.safeEqualHex(c.otp_hash, C.hmac(`${id}:${code}`));

    if (!matched) {
      const attempts = c.attempts + 1, locked = attempts >= c.max_attempts;
      await conn.query('UPDATE admin_otp_challenges SET attempts=?, status=? WHERE challenge_id=?', [attempts, locked ? 'LOCKED' : 'ACTIVE', id]);
      await conn.commit();
      return res.status(401).json(locked
        ? { error: 'Too many incorrect codes. Please sign in again.', locked: true, restart: true }
        : { ...BAD_CODE, attemptsLeft: c.max_attempts - attempts });
    }

    // Correct code: burn it first (the status guard makes this atomic), then open the session
    const [used] = await conn.query("UPDATE admin_otp_challenges SET status='USED', used_at=NOW() WHERE challenge_id=? AND status='ACTIVE'", [id]);
    if (used.affectedRows !== 1) { await conn.rollback(); return res.status(401).json(BAD_CODE); }
    const sid = crypto.randomUUID();
    const seconds = Math.round(C.SESSION_HOURS * 3600);
    await conn.query('INSERT INTO admin_sessions(session_id,admin_id,expires_at,ip_hash,user_agent) VALUES(?,?,DATE_ADD(NOW(), INTERVAL ? SECOND),?,?)',
      [sid, c.admin_id, seconds, C.sha256(req.ip), String(req.headers['user-agent'] || '').slice(0, 200)]);
    await conn.query('UPDATE admins SET last_login_at=NOW() WHERE admin_id=?', [c.admin_id]);
    if (c.totp_enabled) await conn.query('UPDATE admins SET totp_last_step=? WHERE admin_id=?', [step, c.admin_id]);   // this code can never be used again
    await conn.commit();

    const token = jwt.sign({ sid, aid: c.admin_id }, C.JWT_SECRET, { algorithm: 'HS256', expiresIn: seconds, issuer: C.JWT_ISSUER, audience: C.JWT_AUDIENCE });
    res.cookie(C.COOKIE_NAME, token, { ...cookieOpts, maxAge: seconds * 1000 });
    res.json({ ok: true });
  } catch (e) { if (conn) await conn.rollback().catch(() => {}); next(e); } finally { if (conn) conn.release(); }
});

router.get('/session', requireAdmin, (req, res) => res.json({ ok: true, email: req.admin.email }));

router.post('/logout', async (req, res) => {
  try {
    const token = parseCookies(req.headers.cookie)[C.COOKIE_NAME];
    const p = token && jwt.verify(token, C.JWT_SECRET, { algorithms: ['HS256'], issuer: C.JWT_ISSUER, audience: C.JWT_AUDIENCE, ignoreExpiration: true });
    if (p?.sid) await pool.query('UPDATE admin_sessions SET revoked_at=NOW() WHERE session_id=? AND revoked_at IS NULL', [p.sid]);
  } catch { /* clear the cookie regardless */ }
  res.clearCookie(C.COOKIE_NAME, cookieOpts);
  res.json({ ok: true });
});

export const authRouter = router;