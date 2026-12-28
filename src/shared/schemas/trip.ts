import { z } from 'zod';
import { AppError } from '../../server/errors.ts';

export const createTripSchema = z
  .object({
    name: z.string(),
    displayName: z.string(),
    windowStart: z.string(),
    windowEnd: z.string(),
  })
  .strict();
export const joinSchema = z.object({ displayName: z.string(), consent: z.literal(true) }).strict();

export function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const r = schema.safeParse(input);
  if (!r.success) {
    throw new AppError('ERR_VALIDATION', 'Dữ liệu không hợp lệ.', {
      fields: r.error.issues.map((i) => i.path.join('.') || '(root)'),
    });
  }
  return r.data;
}
