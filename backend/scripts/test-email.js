// Checks your email settings:  node scripts/test-email.js you@example.com
import 'dotenv/config';
import nodemailer from 'nodemailer';

const to = process.argv[2];
const missing = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM'].filter(k => !process.env[k]);
if (missing.length) { console.error('Missing in backend/.env: ' + missing.join(', ')); process.exit(1); }
if (!to) { console.error('Usage: node scripts/test-email.js you@example.com'); process.exit(1); }

const secure = process.env.SMTP_SECURE === 'true';
const tx = nodemailer.createTransport({
  host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT) || 587, secure, requireTLS: !secure,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 20000,
});

try {
  await tx.verify();
  console.log('Connected and signed in to the mail server: OK');
  const info = await tx.sendMail({ from: process.env.MAIL_FROM, to, subject: 'Test email from Gusii Warriors admin', text: 'If you can read this, sign-in codes will arrive.' });
  console.log('Sent. The mail server said:', info.response);
  console.log('Now check the inbox (and the spam folder) of', to);
} catch (e) {
  console.error('FAILED:', e.code || '', e.responseCode || '', e.message);
  const hints = {
    EAUTH: 'Wrong SMTP_USER or SMTP_PASS. Gmail needs a 16-letter App Password (with 2-Step Verification on), not your normal password.',
    ECONNECTION: 'Cannot reach the mail server. Check SMTP_HOST and SMTP_PORT, your internet connection, and any firewall.',
    ETIMEDOUT: 'Timed out. Your network may block port 587. Try SMTP_PORT=465 with SMTP_SECURE=true.',
    ESOCKET: 'Connection problem. Try SMTP_PORT=465 with SMTP_SECURE=true.',
    ENOTFOUND: 'SMTP_HOST is misspelled, or you are offline.',
    EENVELOPE: 'The recipient address was rejected. Check the address you typed.',
  };
  if (hints[e.code]) console.error('Hint:', hints[e.code]);
  process.exit(1);
}