import { hashPassword, comparePassword } from './passwords.js';
import { loginSchema, registrationSchema } from './validation.js';

function accountError(type) {
  return Object.assign(new Error(), { type });
}

function validate(schema, body) {
  const result = schema.safeParse(body);
  if (!result.success) throw accountError('auth.input.invalid');
  return result.data;
}

export function publicProfile(user) {
  return { id: String(user._id), name: user.name, email: user.email, role: user.role };
}

export function createAccounts(users) {
  async function verifySignIn(body) {
    const { email, password } = validate(loginSchema, body);
    const user = await users.findForSignIn(email);
    const matches = await comparePassword(password, user?.passwordHash);
    if (!user?.active || !user.passwordHash || !matches) {
      throw accountError('auth.credentials.invalid');
    }
    return { profile: publicProfile(user), sessionGeneration: user.sessionGeneration ?? 0 };
  }

  return {
    verifySignIn,
    async register(body) {
      const { name, email, password } = validate(registrationSchema, body);
      const passwordHash = await hashPassword(password);
      try {
        const user = await users.create({ name, email, passwordHash, role: 'Reporter' });
        return publicProfile(user);
      } catch (error) {
        if (error?.code === 11000 && error.keyPattern?.email === 1) {
          throw accountError('auth.email.duplicate');
        }
        throw error;
      }
    },

    async signIn(body) {
      return (await verifySignIn(body)).profile;
    },
  };
}
