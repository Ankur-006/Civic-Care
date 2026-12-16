import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

let transporter = null;

if (env.smtpHost && env.smtpUser && env.smtpPass) {
  transporter = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpPort === 465,
    auth: {
      user: env.smtpUser,
      pass: env.smtpPass,
    },
  });
}

export async function sendEmail({ to, subject, text, html }) {
  if (!to) return { delivered: false, reason: 'missing_recipient' };
  if (!transporter) {
    logger.info('Email notification simulated (SMTP not configured)', { to, subject });
    return { delivered: true, simulated: true };
  }
  try {
    const info = await transporter.sendMail({
      from: env.emailFrom,
      to,
      subject,
      text,
      html: html || `<p>${text}</p>`,
    });
    return { delivered: true, messageId: info.messageId };
  } catch (err) {
    logger.warn('Email delivery failed', { to, subject, error: err.message });
    return { delivered: false, error: err.message };
  }
}

