import { z } from 'zod';

export const inviteEnabledSchema = z.object({ enabled: z.boolean() }).strict();
export const inviteRotateSchema = z.object({ version: z.number().int() }).strict();
export const redeemSchema = z.object({ token: z.string().min(1).max(200) }).strict();
