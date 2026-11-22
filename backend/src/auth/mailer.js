import nodemailer from 'nodemailer';
import { PROD, OTP_TTL_MIN } from './config.js';

const configured = () => ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM'].every(k => process.env[k]);
let tx;
const transport = () => tx || (tx = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT) || 587,
  secure: process.env.SMTP_SECURE === 'true',        // true for port 465, false for 587 (STARTTLS)
  requireTLS: process.env.SMTP_SECURE !== 'true',
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000, // never leave the sign-in page hanging
}));

// Returns 'email' when sent, or 'console' when (development only) the code was printed in the backend terminal
export async function sendOtpEmail(to, code) {
  if (!configured()) {
    if (PROD) throw new Error('SMTP is not configured'); // never fall back to logging codes in production
    console.warn(`\n[DEV ONLY] SMTP is not configured, so the code is printed here instead of emailed.\n[DEV ONLY] Sign-in code for ${to}: ${code}\n`);
    return 'console';
  }
  await transport().sendMail({
    from: process.env.MAIL_FROM,
    to,
    subject: 'Your Gusii Warriors admin sign-in code',
    text: `Your sign-in code is ${code}.\n\nIt expires in ${OTP_TTL_MIN} minutes and works once.\nIf you did not try to sign in, ignore this email and change your password.`,
    html: `<p>Your Gusii Warriors admin sign-in code is:</p><p style="font-size:28px;font-weight:bold;letter-spacing:6px">${code}</p><p>It expires in ${OTP_TTL_MIN} minutes and works once.</p><p>If you did not try to sign in, ignore this email and change your password.</p>`,
  });
  return 'email';
}