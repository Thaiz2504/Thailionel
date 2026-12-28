// Lớp bọc mỏng cho Next.js (App Router): không chứa quy tắc nghiệp vụ. Toàn bộ xử lý nằm ở src/server/http.
import { getAppHandler } from '../../../server/http/index.ts';

const h = (req: Request): Promise<Response> => getAppHandler()(req);
export const GET = h,
  POST = h,
  PUT = h,
  PATCH = h,
  DELETE = h;
