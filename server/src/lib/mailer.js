import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from './logger.js';

// Optional SMTP. Without SMTP_* env vars, email is skipped and the
// admin-generated reset link (Users page) is the delivery channel.
const transporter = env.SMTP_HOST
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth:
        env.SMTP_USER && env.SMTP_PASS
          ? { user: env.SMTP_USER, pass: env.SMTP_PASS }
          : undefined,
    })
  : null;

export async function sendPasswordResetEmail(email, resetUrl) {
  if (!transporter) {
    logger.info('SMTP not configured; password reset email skipped');
    return false;
  }
  await transporter.sendMail({
    from: env.SMTP_FROM || 'MaintainIQ <no-reply@maintainiq.local>',
    to: email,
    subject: 'Reset your MaintainIQ password',
    text: `Someone requested a password reset for your MaintainIQ account.\n\nReset it here (link valid for 1 hour, works once):\n${resetUrl}\n\nIf this was not you, ignore this email — your password stays unchanged.`,
  });
  return true;
}
