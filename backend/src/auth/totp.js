import crypto from 'crypto';
import { OTP_PEPPER } from './config.js';

// Authenticator-app codes (RFC 6238): works with Google Authenticator, Microsoft Authenticator, Authy and others.
// No email and no internet needed on the phone: the app makes a new 6-digit code every 30 seconds.
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_SECONDS = 30;

export const base32 = buf => {
  let bits = 0, value = 0, out = '';
  for (const b of buf) { value = (value << 8) | b; bits += 8; while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
};
export const fromBase32 = s => {
  let bits = 0, value = 0; const out = [];
  for (const ch of String(s).toUpperCase().replace(/[^A-Z2-7]/g, '')) {
    value = (value << 5) | B32.indexOf(ch); bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
};

export const newSecret = () => base32(crypto.randomBytes(20));           // 160 bits
export const groupKey = s => s.replace(/(.{4})/g, '$1 ').trim();          // easier to type: ABCD EFGH ...
export const otpauthUri = (email, secret) =>
  `otpauth://totp/${encodeURIComponent('Gusii Warriors')}:${encodeURIComponent(email)}?secret=${secret}&issuer=${encodeURIComponent('Gusii Warriors')}&algorithm=SHA1&digits=6&period=${STEP_SECONDS}`;

const hotp = (key, counter) => {
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', key).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1_000_000).padStart(6, '0');
};
export const totpAt = (secret, ms = Date.now()) => hotp(fromBase32(secret), Math.floor(ms / 1000 / STEP_SECONDS));

/** Returns the 30-second time step that matched, or null. Accepts one step either side to allow for clock drift. */
export function verifyTotp(secret, code, ms = Date.now()) {
  const key = fromBase32(secret), now = Math.floor(ms / 1000 / STEP_SECONDS), given = Buffer.from(String(code));
  let hit = null;
  for (const d of [0, -1, 1]) {
    const expected = Buffer.from(hotp(key, now + d));
    if (expected.length === given.length && crypto.timingSafeEqual(expected, given) && hit === null) hit = now + d;
  }
  return hit;
}

// The secret is stored encrypted (AES-256-GCM), so a copy of the database alone cannot produce valid codes.
const KEY = crypto.createHash('sha256').update('totp-secret-encryption:' + OTP_PEPPER).digest();
export const sealSecret = s => {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const enc = Buffer.concat([c.update(s, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64');
};
export const openSecret = blob => {
  const b = Buffer.from(blob, 'base64'), d = crypto.createDecipheriv('aes-256-gcm', KEY, b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
};