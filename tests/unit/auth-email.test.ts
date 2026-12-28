import test from 'node:test';
import assert from 'node:assert/strict';
import { gmailTransport, readAuthEmailConfig } from '../../src/server/auth/email.ts';

test('Gmail SMTP: thiếu thông tin thì chưa bật; mật khẩu ứng dụng bỏ khoảng trắng; TLS bắt buộc', () => {
  assert.equal(readAuthEmailConfig({ AUTH_EMAIL_PROVIDER: 'gmail' }), null);
  assert.equal(readAuthEmailConfig({ AUTH_EMAIL_PROVIDER: 'gmail', GMAIL_USER: 'test@example.test' }), null);
  const config = readAuthEmailConfig({
    AUTH_EMAIL_PROVIDER: 'gmail',
    GMAIL_USER: ' test@example.test ',
    GMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop',
  });
  assert.ok(config?.provider === 'gmail');
  assert.equal(config.password.length, 16);
  const transport = gmailTransport(config);
  const options = transport.options as {
    host: string;
    secure: boolean;
    port: number;
    tls: { rejectUnauthorized: boolean };
  };
  assert.equal(options.host, 'smtp.gmail.com');
  assert.equal(options.port, 465);
  assert.equal(options.secure, true);
  assert.equal(options.tls.rejectUnauthorized, true);
  transport.close();
  assert.equal(
    readAuthEmailConfig({
      AUTH_EMAIL_PROVIDER: 'gmail',
      AUTH_EMAIL_API_KEY: 'test',
      AUTH_EMAIL_FROM: 'test@example.test',
    }),
    null,
    'Không âm thầm dùng dịch vụ khác khi Gmail chưa cấu hình',
  );
  assert.equal(
    readAuthEmailConfig({
      AUTH_EMAIL_PROVIDER: 'resend',
      AUTH_EMAIL_API_KEY: 'test',
      AUTH_EMAIL_FROM: 'test@example.test',
    })?.provider,
    'resend',
  );
});
