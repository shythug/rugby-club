import { pool } from '../db.js';
import { sha256 } from './config.js';

// [max attempts, window in minutes]. Stored in MySQL, so limits survive restarts and work across servers.
const LIMITS = {
  'LOGIN:IP': [10, 15],     // password step, per visitor address
  'LOGIN:EMAIL': [5, 15],   // password step, per admin email (blocks credential stuffing on one account)
  'VERIFY:IP': [20, 15],    // code step, per address
  'VERIFY:EMAIL': [10, 15], // code step, per admin
  'SEND:EMAIL': [5, 60],    // code emails per admin per hour (stops inbox flooding)
  'RESEND:IP': [10, 60],
  'TRIAL:IP': [5, 60],      // public trial sign-up form
};

/** Counts this attempt and returns false when the limit is exceeded. Insert first, then count, so races cannot slip past. */
export async function allow(checks) {
  for (const [kind, scope, subject] of checks) {
    const key = `${kind}:${scope}`;
    const limit = LIMITS[key];
    if (!limit) throw new Error(`No rate limit configured for ${key}`);
    const bucket = sha256(`${key}:${String(subject).toLowerCase()}`);
    await pool.query('INSERT INTO auth_attempts(bucket) VALUES(?)', [bucket]);
    const [[row]] = await pool.query('SELECT COUNT(*) AS n FROM auth_attempts WHERE bucket=? AND created_at > (NOW() - INTERVAL ? MINUTE)', [bucket, limit[1]]);
    if (Number(row.n) > limit[0]) return false;
  }
  return true;
}

export function startCleanup() {
  const run = () => pool.query('DELETE FROM auth_attempts WHERE created_at < (NOW() - INTERVAL 2 DAY)')
    .then(() => pool.query('DELETE FROM admin_otp_challenges WHERE created_at < (NOW() - INTERVAL 7 DAY)'))
    .then(() => pool.query('DELETE FROM admin_sessions WHERE expires_at < (NOW() - INTERVAL 7 DAY)'))
    .catch(e => console.error('Auth cleanup failed:', e.message));
  run();
  setInterval(run, 6 * 3600 * 1000).unref();
}