// Manage the (maximum 4) administrators.
//   node scripts/admins.js add     person@example.com   create an admin (you type the password, it is never echoed)
//   node scripts/admins.js reset   person@example.com   set a new password and sign them out everywhere
//   node scripts/admins.js remove  person@example.com   delete an admin
//   node scripts/admins.js totp    person@example.com   switch them to Google Authenticator (an app on their phone)
//   node scripts/admins.js totp-off person@example.com  go back to codes by email (use this if a phone is lost)
//   node scripts/admins.js list                          show who is registered and how each signs in
import 'dotenv/config';
import readline from 'readline';
import bcrypt from 'bcryptjs';
import { pool } from '../src/db.js';
import { newSecret, groupKey, otpauthUri, verifyTotp, sealSecret } from '../src/auth/totp.js';

const MAX_ADMINS = 4;
const [cmd, rawEmail] = process.argv.slice(2);
const email = String(rawEmail || '').trim().toLowerCase();
const fail = msg => { console.error(msg); process.exit(1); };

const ask = (q, hidden = true) => new Promise(resolve => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  const write = rl._writeToOutput; let hide = false;
  rl._writeToOutput = s => { if (!hide) write.call(rl, s); };
  rl.question(q, a => { rl.close(); process.stdout.write('\n'); resolve(a); });
  hide = hidden;
});

function checkPassword(pw) {
  const local = email.split('@')[0];
  if (pw.length < 12) return 'Use at least 12 characters.';
  if (pw.length > 100) return 'Use at most 100 characters.';
  if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/\d/.test(pw) || !/[^A-Za-z0-9]/.test(pw)) return 'Use upper and lower case letters, a number and a symbol.';
  if (local.length >= 4 && pw.toLowerCase().includes(local)) return 'The password must not contain the email name.';
  return null;
}
async function newHash() {
  const a = await ask('New password: ');
  const problem = checkPassword(a);
  if (problem) fail(problem);
  if (a !== await ask('Repeat password: ')) fail('The passwords do not match.');
  return bcrypt.hash(a, 12);
}
const endSessions = id => pool.query('UPDATE admin_sessions SET revoked_at=NOW() WHERE admin_id=? AND revoked_at IS NULL', [id]);

try {
  if (cmd === 'list') {
    const [rows] = await pool.query('SELECT email,is_active,totp_enabled,last_login_at FROM admins ORDER BY admin_id');
    console.table(rows.map(r => ({ email: r.email, active: !!r.is_active, sign_in_code: r.totp_enabled ? 'authenticator app' : 'email', last_login: r.last_login_at })));
  } else if (['add', 'reset', 'remove', 'totp', 'totp-off'].includes(cmd)) {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail('Give a valid email address.');
    const [[row]] = await pool.query('SELECT admin_id FROM admins WHERE email=?', [email]);
    if (cmd === 'add') {
      if (row) fail('That admin already exists. Use "reset" to change the password.');
      const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM admins');
      if (Number(n) >= MAX_ADMINS) fail(`There are already ${MAX_ADMINS} administrators. Remove one first.`);
      await pool.query('INSERT INTO admins(email,password_hash,password_changed_at) VALUES(?,?,NOW())', [email, await newHash()]);
      console.log(`Admin ${email} created. Next, run:  node scripts/admins.js totp ${email}   to use Google Authenticator.`);
    } else if (!row) fail('No such admin.');
    else if (cmd === 'reset') {
      await pool.query('UPDATE admins SET password_hash=?, password_changed_at=NOW() WHERE admin_id=?', [await newHash(), row.admin_id]);
      await endSessions(row.admin_id);
      console.log(`Password changed for ${email}. Their sessions were ended.`);
    } else if (cmd === 'remove') {
      await pool.query('DELETE FROM admins WHERE admin_id=?', [row.admin_id]);
      console.log(`Admin ${email} removed.`);
    } else if (cmd === 'totp-off') {
      await pool.query('UPDATE admins SET totp_enabled=0, totp_secret_enc=NULL, totp_last_step=NULL WHERE admin_id=?', [row.admin_id]);
      await endSessions(row.admin_id);
      console.log(`${email} now receives sign-in codes by email again.`);
    } else {                                    // totp: enrol Google Authenticator
      const secret = newSecret();
      console.log(`\nOn ${email}'s phone, open Google Authenticator:\n  1. Tap the + button, then "Enter a setup key"\n  2. Account name: Gusii Warriors\n  3. Your key: ${groupKey(secret)}\n  4. Type of key: Time based, then Add\n`);
      try { const qr = (await import('qrcode-terminal')).default; console.log('Or scan this code instead:'); qr.generate(otpauthUri(email, secret), { small: true }); }
      catch { console.log('(To get a scannable QR code here, run once: npm install qrcode-terminal)\n'); }
      const code = (await ask('Type the 6-digit code now showing in the app: ', false)).replace(/\s/g, '');
      const step = verifyTotp(secret, code);
      if (step === null) fail('That code did not match, so nothing was saved. Check the key and that the phone clock is automatic, then run the command again.');
      await pool.query('UPDATE admins SET totp_secret_enc=?, totp_enabled=1, totp_last_step=? WHERE admin_id=?', [sealSecret(secret), step, row.admin_id]);
      await endSessions(row.admin_id);
      console.log(`Done. ${email} now signs in with the password plus the code from Google Authenticator. No email is needed.`);
    }
  } else fail('Usage: node scripts/admins.js add|reset|remove|totp|totp-off <email>   or   node scripts/admins.js list');
} finally { await pool.end(); }