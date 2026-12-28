import { z } from 'zod';

export const availabilitySchema = z
  .object({
    days: z.array(z.string()).max(90),
    budgetVnd: z.number().nullable(),
  })
  .strict();

export const openPollSchema = z
  .object({
    options: z
      .array(
        z
          .object({
            title: z.string(),
            destination: z.string(),
            startDate: z.string(),
            endDate: z.string(),
            estCostVnd: z.number(),
            note: z.string().nullable().optional(),
          })
          .strict(),
      )
      .min(2)
      .max(3),
    voteDeadline: z.string(),
  })
  .strict();

export const ballotSchema = z
  .object({ optionIds: z.array(z.string()).max(3), noneOfThem: z.boolean() })
  .strict();

export const finalizeSchema = z
  .object({
    optionId: z.string(),
    confirmDeadline: z.string(),
    confirm: z
      .array(z.enum(['EARLY', 'NOT_TOP']))
      .max(2)
      .optional(),
  })
  .strict();

export const participationSchema = z.object({ participation: z.enum(['JOINED', 'WITHDRAWN']) }).strict();
