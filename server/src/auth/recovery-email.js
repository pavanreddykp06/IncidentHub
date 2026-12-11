import { randomInt } from 'node:crypto';
import nodemailer from 'nodemailer';

export function newOtp() {
  return String(randomInt(1_000_000)).padStart(6, '0');
}

export function createRecoveryEmail(config, createTransport = nodemailer.createTransport) {
  const transport = createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    requireTLS: !config.secure,
    tls: { rejectUnauthorized: true, minVersion: 'TLSv1.2' },
    auth: { user: config.user, pass: config.pass },
    dnsTimeout: 5_000,
    connectionTimeout: 5_000,
    greetingTimeout: 5_000,
    socketTimeout: 10_000,
  });

  return async (to, otp) => {
    try {
      await transport.sendMail({
        from: config.from,
        to,
        subject: 'IncidentHub password recovery code',
        text: `Your IncidentHub password recovery code is ${otp}. It expires in five minutes.`,
      });
    } catch {
      throw new Error('Password recovery email delivery failed.');
    }
  };
}
