import type { AuthMail } from './neon.ts';
import nodemailer from 'nodemailer';

export type AuthEmailConfig =
  | { provider: 'gmail'; user: string; password: string }
  | { provider: 'resend'; apiKey: string; from: string };

export function readAuthEmailConfig(
  env: Record<string, string | undefined> = process.env,
): AuthEmailConfig | null {
  const provider = env.AUTH_EMAIL_PROVIDER || (env.GMAIL_USER || env.GMAIL_APP_PASSWORD ? 'gmail' : 'resend');
  if (provider === 'gmail') {
    const user = env.GMAIL_USER?.trim(),
      password = env.GMAIL_APP_PASSWORD?.replace(/\s/g, '');
    return user && password ? { provider, user, password } : null;
  }
  if (provider !== 'resend') throw new Error('AUTH_EMAIL_PROVIDER phải là gmail hoặc resend.');
  return env.AUTH_EMAIL_API_KEY && env.AUTH_EMAIL_FROM
    ? { provider, apiKey: env.AUTH_EMAIL_API_KEY, from: env.AUTH_EMAIL_FROM }
    : null;
}

export function gmailTransport(config: Extract<AuthEmailConfig, { provider: 'gmail' }>) {
  return nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user: config.user, pass: config.password },
    tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 10_000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
}

export function configuredAuthMailer(config: AuthEmailConfig): (mail: AuthMail) => Promise<void> {
  if (config.provider === 'resend') return authMailer(config.apiKey, config.from);
  const transport = gmailTransport(config);
  return async (mail) => {
    try {
      const result = await transport.sendMail({
        from: { name: 'Chốt Kèo', address: config.user },
        to: mail.to,
        subject: mail.subject,
        text: mail.text,
      });
      if (!result.accepted.length || result.rejected.length) throw new Error('Recipient rejected');
    } catch {
      throw new Error('Không gửi được email xác thực qua Gmail.');
    }
  };
}

// No mail is sent during builds/migrations. Called only by an explicit authentication request.
export function authMailer(apiKey: string, from: string): (mail: AuthMail) => Promise<void> {
  if (!apiKey || !from) throw new Error('Cần AUTH_EMAIL_API_KEY và AUTH_EMAIL_FROM để gửi email xác thực.');
  return async (mail) => {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' },
      body: JSON.stringify({ from, to: [mail.to], subject: mail.subject, text: mail.text }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error('Không gửi được email xác thực.');
  };
}
