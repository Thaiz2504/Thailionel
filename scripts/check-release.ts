import { releaseIssues } from '../src/server/release.ts';
const { errors, warnings } = releaseIssues(process.env);
for (const warning of warnings) console.warn('[Cảnh báo]', warning);
for (const error of errors) console.error('[Lỗi]', error);
if (errors.length) process.exitCode = 1;
else console.log('Cấu hình đạt kiểm tra tĩnh. Vẫn cần thử kết nối và gửi thư thực tế.');
