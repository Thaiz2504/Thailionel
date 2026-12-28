import { gmailTransport, readAuthEmailConfig } from '../src/server/auth/email.ts';

// Only checks SMTP authentication; never sends a message or prints credentials.
const config = readAuthEmailConfig();
if (!config) {
  console.error('Chưa cấu hình gửi thư. Điền GMAIL_USER và GMAIL_APP_PASSWORD trong .env.local.');
  process.exitCode = 1;
} else if (config.provider !== 'gmail') {
  console.error('Lệnh này chỉ kiểm tra Gmail SMTP.');
  process.exitCode = 1;
} else {
  const transport = gmailTransport(config);
  try {
    await transport.verify();
    console.log('Kết nối và xác thực Gmail SMTP thành công. Chưa gửi email nào.');
  } catch {
    console.error(
      'Chưa kết nối được Gmail SMTP. Kiểm tra email, Mật khẩu ứng dụng, Xác minh 2 bước và mạng.',
    );
    process.exitCode = 1;
  } finally {
    transport.close();
  }
}
