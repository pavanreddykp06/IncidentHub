import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { hashPassword } from './passwords.js';
import { createRecoveryEmail, newOtp } from './recovery-email.js';
import { forgotPasswordSchema, resetPasswordSchema, verifyOtpSchema } from './validation.js';

const credentialTtl = 5 * 60_000;
const resendCooldown = 60_000;
const deliveryCapacity = 4;

function recoveryError(type) {
  return Object.assign(new Error(), { type });
}

export function createRecovery(config, { users, now, sendEmail, generateOtp = newOtp }) {
  let deliveries = 0;
  const deliver = config && (sendEmail ?? createRecoveryEmail(config));

  function validate(schema, body) {
    if (!config) throw recoveryError('auth.unavailable');
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw recoveryError('auth.input.invalid');
    return parsed.data;
  }

  function digest(...parts) {
    return createHmac('sha256', config.secret).update(JSON.stringify(parts)).digest('hex');
  }

  async function sendChallenge(email) {
    const user = await users.findRecoveryAccount(email);
    if (!user) return;
    const id = randomUUID();
    const otp = generateOtp();
    const startedAt = now();
    const challenge = {
      id,
      digest: digest('otp', String(user._id), id, otp),
      expiresAt: new Date(startedAt.getTime() + credentialTtl),
      attemptsRemaining: 5,
    };
    const resendAt = new Date(startedAt.getTime() + resendCooldown);
    const reservation = await users.reserveRecoveryChallenge(user._id, challenge, resendAt, startedAt);
    if (reservation.modifiedCount === 1) await deliver(user.email, otp);
  }

  return {
    forgotPassword(body) {
      const { email } = validate(forgotPasswordSchema, body);
      if (deliveries >= deliveryCapacity) return;
      deliveries += 1;
      setImmediate(async () => {
        try {
          await sendChallenge(email);
        } catch {
          // Delivery and lookup failures must not expose account or SMTP details.
        } finally {
          deliveries -= 1;
        }
      });
    },

    async verifyOtp(body) {
      const { email, otp } = validate(verifyOtpSchema, body);
      const user = await users.findRecoveryAccount(email);
      const challenge = user?.recoveryChallenge;
      if (!challenge) throw recoveryError('auth.recovery.invalid');

      const id = String(user._id);
      const candidate = digest('otp', id, challenge.id, otp);
      const secret = randomBytes(32).toString('base64url');
      const verifiedAt = now();
      const grant = {
        digest: digest('reset', id, secret),
        expiresAt: new Date(verifiedAt.getTime() + credentialTtl),
      };
      const result = await users.exchangeRecoveryChallenge(id, challenge.id, candidate, grant, verifiedAt);
      if (result.modifiedCount !== 1) {
        await users.consumeRecoveryAttempt(id, challenge.id, candidate, now());
        throw recoveryError('auth.recovery.invalid');
      }
      return { resetToken: `${id}.${secret}` };
    },

    async resetPassword(body) {
      const { resetToken, password } = validate(resetPasswordSchema, body);
      const parts = /^([a-f0-9]{24})\.([A-Za-z0-9_-]{43})$/.exec(resetToken);
      if (!parts || parts[0] !== resetToken || Buffer.from(parts[2], 'base64url').toString('base64url') !== parts[2]) {
        throw recoveryError('auth.recovery.invalid');
      }
      const [, id, secret] = parts;
      const grantDigest = digest('reset', id, secret);
      if (!await users.findRecoveryGrant(id, grantDigest, now())) throw recoveryError('auth.recovery.invalid');
      const passwordHash = await hashPassword(password);
      const result = await users.resetPassword(id, grantDigest, passwordHash, now());
      if (result.modifiedCount !== 1) throw recoveryError('auth.recovery.invalid');
    },
  };
}
