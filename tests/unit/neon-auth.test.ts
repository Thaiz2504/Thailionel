import { createHandler } from '../../src/server/http/handler.ts';
import { sessionAuthProvider } from '../../src/server/http/sessionAuth.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Pool } from 'pg';
import { PGlite } from '@electric-sql/pglite';
import bcrypt from 'bcryptjs';
import { neonAuthService, migratedPassword, type AuthMail } from '../../src/server/auth/neon.ts';

test(
  'Neon/Better Auth: giữ UUID và mật khẩu cũ; đăng ký, OTP, link, reset, logout, delete trên PostgreSQL cô lập',
  { timeout: 90000 },
  async () => {
    const db = new PGlite();
    await db.exec(readFileSync('supabase/migrations/0004_neon_auth.sql', 'utf8'));
    const pool = {
      query: async (sql: string, values?: unknown[]) => {
        const result = await db.query(sql, values);
        return { rows: result.rows, rowCount: result.affectedRows };
      },
      connect: async () => ({
        query: async (sql: string, values?: unknown[]) => {
          const result = await db.query(sql, values);
          return { rows: result.rows, rowCount: result.affectedRows };
        },
        release() {},
      }),
    } as unknown as Pool;
    const mails: AuthMail[] = [];
    const svc = neonAuthService({
      pool,
      origin: 'http://localhost:3000',
      secret: 'test-only-secret-for-isolated-auth-32chars',
      sendMail: async (m) => {
        mails.push(m);
      },
    });
    const id = '11111111-2222-4333-8444-555555555555';
    const oldPassword = 'Old-password-123!';
    try {
      await db.query('insert into ck_auth_user(id,name,email,"emailVerified") values($1,$2,$3,true)', [
        id,
        'Test',
        'old@example.test',
      ]);
      await db.query(
        'insert into ck_auth_account(id,"accountId","providerId","userId",password) values($1,$2,$3,$2,$4)',
        ['22222222-2222-4333-8444-555555555555', id, 'credential', await bcrypt.hash(oldPassword, 10)],
      );
      await db.exec(
        'create role ck_test_guest; grant usage on schema public to ck_test_guest; grant select, insert on ck_auth_user to ck_test_guest; set role ck_test_guest;',
      );
      try {
        assert.equal(
          (await db.query('select * from ck_auth_user')).rows.length,
          0,
          'RLS không lộ tài khoản kể cả khi bị cấp SELECT công khai',
        );
        await assert.rejects(
          db.query('insert into ck_auth_user(id,name,email) values($1,$2,$3)', [
            'guest-write',
            'Guest',
            'guest@example.test',
          ]),
          (e: any) => e.code === '42501',
        );
      } finally {
        await db.exec('reset role;');
      }
      const login = await svc.signInPassword!('old@example.test', oldPassword);
      assert.equal(login?.userId, id);
      assert.equal((await svc.getUser(login!.accessToken))?.userId, id);
      assert.equal(
        await svc.getUser(login!.accessToken.split('.')[0]),
        null,
        'Không nhận session token chưa ký',
      );
      assert.equal((await svc.refresh(login!.refreshToken))?.userId, id);
      assert.equal(await svc.signInPassword!('old@example.test', 'incorrect'), null);
      const handler = createHandler({
        ctx: { pool, now: () => new Date(), inviteSecret: 'test', authAdmin: svc },
        auth: sessionAuthProvider(svc, false),
        authService: svc,
        appOrigin: 'http://localhost:3000',
        secureCookies: false,
        limiter: {
          async hit() {
            return { ok: true, retryAfterSec: 0 };
          },
        },
        log: () => {},
      });
      const request = async (token: string, method = 'GET', path = '', body?: object) =>
        handler(
          new Request('http://localhost:3000/api/account' + path, {
            method,
            headers: {
              origin: 'http://localhost:3000',
              'content-type': 'application/json',
              cookie: 'ck_at=' + token,
            },
            body: body ? JSON.stringify(body) : undefined,
          }),
        );
      const fresh = await svc.signInPassword!('old@example.test', oldPassword, 'Chrome/119 Windows');
      const access = fresh!.accessToken;
      const result = await request(access);
      assert.equal(result.status, 200);
      const profile = await result.json();
      assert.equal(profile.sessions[0].current, true);
      assert.match(profile.sessions[0].device, /Chrome/);
      assert.ok(!JSON.stringify(profile).includes('token'));
      assert.equal(
        (await request(access, 'PUT', '', { name: 'An', image: 'https://example.org/a.jpg' })).status,
        400,
      );
      assert.equal(
        (await request(access, 'PUT', '', { name: 'An', image: '/images/escape-bay.jpg' })).status,
        200,
      );
      assert.equal((await (await request(access)).json()).name, 'An');
      assert.equal(
        (await request(access, 'POST', '/sessions', { scope: 'one', id: profile.sessions[0].id })).status,
        400,
      );
      const extra = await svc.signInPassword!('old@example.test', oldPassword);
      const extraSession = await svc.accountSession!(extra!.accessToken);
      assert.equal(
        (await request(access, 'POST', '/sessions', { scope: 'one', id: extraSession!.id })).status,
        200,
      );
      assert.equal(await svc.getUser(extra!.accessToken), null);
      assert.ok(await svc.getUser(login!.accessToken));
      assert.equal((await request(access, 'POST', '/sessions', { scope: 'others' })).status, 200);
      assert.equal(await svc.getUser(login!.accessToken), null);
      assert.equal(
        (await request(access, 'POST', '/password', { current: 'wrong', password: 'Testing-123!' })).status,
        400,
      );
      assert.equal(
        (await request(access, 'POST', '/password', { current: oldPassword, password: 'Testing-123!' }))
          .status,
        200,
      );
      assert.equal(await svc.getUser(access), null);
      const replacement = await svc.signInPassword!('old@example.test', 'Testing-123!');
      assert.ok(replacement);
      assert.equal(
        (
          await request(replacement.accessToken, 'POST', '/password', {
            current: 'Testing-123!',
            password: oldPassword,
          })
        ).status,
        200,
      );
      const finalLogin = await svc.signInPassword!('old@example.test', oldPassword);
      const logout = await request(finalLogin!.accessToken, 'POST', '/sessions', { scope: 'all' });
      assert.equal(logout.status, 200);
      assert.match(logout.headers.get('set-cookie') ?? '', /ck_at=/);
      assert.equal(await svc.getUser(finalLogin!.accessToken), null);
      await svc.signOut(login!.accessToken);
      assert.equal(await svc.getUser(login!.accessToken), null);

      const unicode = 'Biển🌊'.repeat(15);
      const hash = await migratedPassword.hash(unicode);
      assert.ok(await migratedPassword.verify({ hash, password: unicode }));
      assert.equal(
        await migratedPassword.verify({ hash, password: unicode + 'X' }),
        false,
        'Mật khẩu mới không bị cắt ở byte 72 của bcrypt',
      );

      assert.equal(
        await svc.signUpPassword!('new@example.test', 'New-password-123!', 'http://localhost:3000/trips'),
        null,
      );
      assert.equal(
        await svc.signInPassword!('new@example.test', 'New-password-123!'),
        null,
        'Chưa xác nhận email chưa đăng nhập được',
      );
      const beforeResend = mails.length;
      await svc.sendVerification!('new@example.test');
      assert.ok(mails.length > beforeResend);
      const otp = mails.findLast((m) => m.to === 'new@example.test')?.text.match(/\b\d{6}\b/)?.[0];
      assert.ok(otp, 'Có email xác nhận thật qua transport thử');
      const verified = await svc.verifyEmailCode('new@example.test', otp!);
      assert.ok(verified?.userId);
      assert.ok(
        await svc.signInPassword!('new@example.test', 'New-password-123!'),
        'Xác nhận OTP không làm mất mật khẩu vừa đăng ký',
      );

      await svc.sendEmailLink('old@example.test', 'http://localhost:3000/trips');
      const link = mails
        .findLast((m) => m.to === 'old@example.test' && m.text.includes('token_hash='))!
        .text.match(/http[^\s]+/)![0];
      const linkToken = new URL(link).searchParams.get('token_hash')!;
      assert.equal(
        mails.filter((m) => m.to === 'old@example.test').length,
        1,
        'Link và OTP gộp trong một email',
      );
      assert.equal((await svc.verifyEmailToken(linkToken))?.userId, id);
      assert.equal(await svc.verifyEmailToken(linkToken), null, 'Link chỉ dùng một lần');
      const signinOtp = mails
        .findLast((m) => m.to === 'old@example.test' && /\b\d{6}\b/.test(m.text))!
        .text.match(/\b\d{6}\b/)![0];
      assert.equal((await svc.verifyEmailCode('old@example.test', signinOtp))?.userId, id);
      assert.equal(await svc.verifyEmailCode('old@example.test', signinOtp), null, 'OTP chỉ dùng một lần');

      const oldSession = await svc.signInPassword!('old@example.test', oldPassword);
      await svc.sendPasswordRecovery!('old@example.test', 'http://localhost:3000/auth/callback');
      const resetLink = mails.findLast((m) => m.subject.includes('Đặt lại'))!.text.match(/http[^\s]+/)![0];
      const resetToken = new URL(resetLink).searchParams.get('token')!;
      await svc.resetPasswordWithToken!(resetToken, 'Changed-password-123!');
      assert.equal(await svc.getUser(oldSession!.accessToken), null, 'Đặt mật khẩu mới thu hồi phiên cũ');
      assert.equal(await svc.signInPassword!('old@example.test', oldPassword), null);
      assert.equal((await svc.signInPassword!('old@example.test', 'Changed-password-123!'))?.userId, id);
      await assert.rejects(svc.resetPasswordWithToken!(resetToken, 'Another-password-123!'));
      const beforeOtpSession = await svc.signInPassword!('old@example.test', 'Changed-password-123!');
      await svc.sendPasswordRecoveryCode!('old@example.test');
      const resetOtp = mails.findLast((m) => m.subject.includes('Mã đặt lại'))!.text.match(/\b\d{6}\b/)![0];
      const identifier = 'forget-password-otp-old@example.test';
      const stored = (
        await db.query<{ value: string }>('select value from ck_auth_verification where identifier=$1', [
          identifier,
        ])
      ).rows[0]!.value;
      assert.ok(!stored.includes(resetOtp), 'Không lưu mã OTP dạng rõ trong DB');
      const wrongOtp = String((Number(resetOtp) + 1) % 1_000_000).padStart(6, '0');
      await assert.rejects(svc.resetPasswordWithCode!('old@example.test', wrongOtp, 'Otp-password-123!'));
      assert.ok(
        await svc.signInPassword!('old@example.test', 'Changed-password-123!'),
        'Mã sai không thay đổi mật khẩu',
      );
      await svc.resetPasswordWithCode!('old@example.test', resetOtp, 'Otp-password-123!');
      assert.equal(
        await svc.getUser(beforeOtpSession!.accessToken),
        null,
        'Đổi bằng OTP thu hồi các phiên cũ',
      );
      assert.equal(await svc.signInPassword!('old@example.test', 'Changed-password-123!'), null);
      assert.ok(await svc.signInPassword!('old@example.test', 'Otp-password-123!'));
      await assert.rejects(
        svc.resetPasswordWithCode!('old@example.test', resetOtp, 'Replay-password-123!'),
        'Mã chỉ dùng một lần',
      );
      await svc.sendPasswordRecoveryCode!('old@example.test');
      const expiredOtp = mails.findLast((m) => m.subject.includes('Mã đặt lại'))!.text.match(/\b\d{6}\b/)![0];
      await db.query(
        'update ck_auth_verification set "expiresAt"=now()-interval \'1 minute\' where identifier=$1',
        [identifier],
      );
      await assert.rejects(
        svc.resetPasswordWithCode!('old@example.test', expiredOtp, 'Expired-password-123!'),
      );
      await svc.sendPasswordRecoveryCode!('old@example.test');
      const lockedOtp = mails.findLast((m) => m.subject.includes('Mã đặt lại'))!.text.match(/\b\d{6}\b/)![0];
      const wrongLocked = String((Number(lockedOtp) + 1) % 1_000_000).padStart(6, '0');
      for (let i = 0; i < 3; i++)
        await assert.rejects(
          svc.resetPasswordWithCode!('old@example.test', wrongLocked, 'Locked-password-123!'),
        );
      await assert.rejects(
        svc.resetPasswordWithCode!('old@example.test', lockedOtp, 'Locked-password-123!'),
        'Đoán sai quá giới hạn làm mã mất hiệu lực',
      );
      const beforeUnknown = mails.length;
      await svc.sendPasswordRecoveryCode!('missing@example.test');
      assert.equal(mails.length, beforeUnknown, 'Email chưa đăng ký không nhận mã và không tạo tài khoản');
      assert.equal(
        (await db.query('select id from ck_auth_user where email=$1', ['missing@example.test'])).rows.length,
        0,
      );
      await svc.deleteUser(id);
      await svc.deleteUser(id);
      assert.equal(
        (await db.query<{ n: number }>('select count(*) n from ck_auth_account where "userId"=$1', [id]))
          .rows[0].n,
        0,
      );
      assert.equal(await svc.signInPassword!('old@example.test', 'Changed-password-123!'), null);
      const noEmail = neonAuthService({
        pool,
        origin: 'http://localhost:3000',
        secret: 'test-no-email-secret-for-isolated-auth-32chars',
        requireEmailVerification: false,
        emailEnabled: false,
        sendMail: async () => {
          throw Error('Email must not be sent');
        },
      });
      assert.deepEqual(noEmail.capabilities, {
        emailVerification: false,
        emailLogin: false,
        passwordRecovery: false,
      });
      const instant = await noEmail.signUpPassword!(
        'instant@example.test',
        'Instant-password-123!',
        'http://localhost:3000/trips',
      );
      assert.ok(instant?.userId, 'Đăng ký không cần email dùng được ngay');
      assert.equal(
        (await noEmail.signInPassword!('instant@example.test', 'Instant-password-123!'))?.userId,
        instant!.userId,
      );
      await assert.rejects(
        noEmail.signUpPassword!(
          'instant@example.test',
          'Another-password-123!',
          'http://localhost:3000/trips',
        ),
      );
      await assert.rejects(noEmail.sendEmailLink('instant@example.test', 'http://localhost:3000/trips'));
      await assert.rejects(
        noEmail.sendPasswordRecovery!('instant@example.test', 'http://localhost:3000/trips'),
      );
      await assert.rejects(noEmail.sendPasswordRecoveryCode!('instant@example.test'));
      await assert.rejects(
        noEmail.resetPasswordWithCode!('instant@example.test', '123456', 'Blocked-password-123!'),
      );
    } finally {
      await db.close();
    }
  },
);
