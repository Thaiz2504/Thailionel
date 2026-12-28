// Đích của liên kết đăng nhập trong email (UC-01). Xử lý ở src/server/http/routes.ts.
import { getAppHandler } from '../../../server/http/index.ts';

export const GET = (req: Request): Promise<Response> => getAppHandler()(req);
