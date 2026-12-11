import { z } from 'zod';

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const password = z.string().min(1).refine((value) => Buffer.byteLength(value, 'utf8') <= 72);

export const registrationSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  email,
  password: password.refine((value) => [...value].length >= 15),
});

export const loginSchema = z.strictObject({ email, password });
