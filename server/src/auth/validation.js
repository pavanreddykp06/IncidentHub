import { z } from 'zod';
import { evaluateNewPassword, withinPasswordLimit } from '../../../shared/password-policy.mjs';

export const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
export const name = z.string().trim().min(1).max(100);
const password = z.string().min(1).refine(withinPasswordLimit);
const newPassword = z.string().refine((value) => evaluateNewPassword(value).valid);

export const registrationSchema = z.strictObject({
  name,
  email,
  password: newPassword,
});

export const loginSchema = z.strictObject({ email, password });
export const forgotPasswordSchema = z.strictObject({ email });
export const verifyOtpSchema = z.strictObject({ email, otp: z.string().length(6).regex(/^\d{6}$/) });
export const resetPasswordSchema = z.strictObject({ resetToken: z.string(), password: newPassword });
