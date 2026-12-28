import { createHash, createHmac, randomBytes } from 'node:crypto';
export const sha256hex = (s: string): string => createHash('sha256').update(s).digest('hex');
// Token phiên và khôi phục: 32 byte ngẫu nhiên, chỉ lưu hash.
export const newSecretToken = (): string => randomBytes(32).toString('base64url');
// Token mời = HMAC(INVITE_SECRET, tripId và inviteVersion). Cơ sở dữ liệu chỉ lưu hash.
export const inviteToken = (secret: string, tripId: string, inviteVersion: number): string =>
  createHmac('sha256', secret).update(`${tripId}:${inviteVersion}`).digest('base64url');
