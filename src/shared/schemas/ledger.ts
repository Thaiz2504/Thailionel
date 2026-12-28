import { z } from 'zod';

// PostgreSQL trả mã UUID chữ thường, kể cả khi người gọi gửi chữ hoa.
const memberId = z.uuid().transform((id) => id.toLowerCase());
const version = z.int().min(1).max(2_147_483_647);

export const expenseSchema = z
  .object({
    amountVnd: z.int().min(1).max(1_000_000_000),
    description: z.string(),
    spentOn: z.string(),
    payerId: memberId,
    participantIds: z
      .array(memberId)
      .min(1)
      .max(30)
      .refine((ids) => new Set(ids).size === ids.length),
    shares: z
      .array(z.object({ memberId, shareVnd: z.int().min(0).max(1_000_000_000) }).strict())
      .min(1)
      .max(30)
      .refine((shares) => new Set(shares.map((share) => share.memberId)).size === shares.length)
      .optional(),
  })
  .strict();

export const updateExpenseSchema = expenseSchema.extend({ version });
export const deleteExpenseSchema = z.object({ version }).strict();
export const createSettlementSchema = z.object({ toId: memberId, amountVnd: z.int().positive() }).strict();
