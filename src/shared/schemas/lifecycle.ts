import { z } from 'zod';

// Cờ xác nhận thêm của người dùng khi còn số dư hoặc khoản PENDING (UC-16, UC-17).
export const unsettledSchema = z
  .object({
    confirm: z
      .array(z.enum(['UNSETTLED']))
      .max(1)
      .optional(),
  })
  .strict();
export const renameSchema = z.object({ name: z.string(), version: z.number().int() }).strict();
export const extendVoteSchema = z.object({ voteDeadline: z.string() }).strict();
export const extendConfirmSchema = z.object({ confirmDeadline: z.string() }).strict();
export const cancelPollSchema = z.object({ version: z.number().int() }).strict();
