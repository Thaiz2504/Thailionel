import { z } from 'zod';

const email = z
  .string()
  .trim()
  .pipe(z.email().max(254))
  .transform((value) => value.toLowerCase());
const next = z.string().max(500).optional();
export const emailLinkSchema = z.object({ email, next }).strict();
export const newPasswordSchema = z.string().min(8).max(128);
export const passwordLoginSchema = z.object({ email, password: z.string().min(1).max(128), next }).strict();
export const passwordRegisterSchema = z.object({ email, password: newPasswordSchema, next }).strict();
export const passwordUpdateSchema = z.object({ password: newPasswordSchema, next }).strict();
export const recoveryVerifySchema = z.object({ tokenHash: z.string().min(1).max(500) }).strict();
export const tokenPasswordResetSchema = z
  .object({ token: z.string().min(1).max(500), password: newPasswordSchema, next })
  .strict();
export const codePasswordResetSchema = z
  .object({ email, code: z.string().regex(/^\d{6}$/), password: newPasswordSchema, next })
  .strict();
export const emailTokenHashSchema = z.string().min(1).max(500);
export const emailVerifySchema = z.union([
  z.object({ tokenHash: emailTokenHashSchema, next }).strict(),
  z.object({ email, code: z.string().regex(/^\d{6,10}$/), next }).strict(),
]);
