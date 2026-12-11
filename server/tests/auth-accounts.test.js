import assert from 'node:assert/strict';
import test from 'node:test';
import bcrypt from 'bcrypt';
import { createAccounts } from '../src/auth/accounts.js';
import { loginSchema, registrationSchema } from '../src/auth/validation.js';
import { User } from '../src/models/user.js';

const registration = { name: '  Test Reporter  ', email: ' TEST@example.com ', password: '  a long password  ' };

test('validates strict account inputs and counts UTF-8 bytes without modifying passwords', () => {
  const parse = (body) => registrationSchema.safeParse({ ...registration, ...body });
  assert.deepEqual(parse().data, { ...registration, name: 'Test Reporter', email: 'test@example.com' });
  for (const body of [{ role: 'Admin' }, { active: false }, { name: '  ' },
    { name: 'a'.repeat(101) }, { email: 'invalid' }, { password: '😀'.repeat(14) },
    { password: '😀'.repeat(18) + 'a' }]) {
    assert.equal(parse(body).success, false);
  }
  const password = '😀'.repeat(18);
  assert.equal(parse({ password }).data.password, password);
  assert.equal(loginSchema.safeParse({ email: registration.email, password }).success, true);
  assert.equal(loginSchema.safeParse({ email: registration.email, password: password + 'a' }).success, false);
  assert.equal(loginSchema.safeParse({ email: registration.email, password: 'short' }).success, true);
});

test('declares normalized unique emails, hides hashes and validates roles', async () => {
  const passwordHash = 'test-hash';
  const user = new User({ ...registration, passwordHash, role: 'Reporter' });
  await assert.doesNotReject(user.validate());
  assert.equal(user.email, 'test@example.com');
  assert.equal(user.name, 'Test Reporter');
  assert.equal(user.active, true);
  assert.equal(User.schema.path('passwordHash').options.select, false);
  assert.equal(user.toJSON().passwordHash, undefined);
  assert.equal(user.toObject().passwordHash, undefined);
  assert.ok(User.schema.indexes().some(([fields, options]) => fields.email === 1 && options.unique));
  user.role = 'Owner';
  await assert.rejects(user.validate(), (error) => {
    assert.equal(error.name, 'ValidationError');
    assert.equal(error.errors.role.kind, 'enum');
    return true;
  });
});

test('registers a Reporter, hashes the exact password and sanitizes a concurrent duplicate', async () => {
  let stored;
  const accounts = createAccounts({
    async create(fields) {
      if (stored) throw Object.assign(new Error('duplicate test@example.com'), { code: 11000, keyPattern: { email: 1 } });
      stored = { _id: 'test-id', ...fields, active: true };
      return stored;
    },
  });
  await assert.rejects(accounts.register({ ...registration, role: 'Admin' }), { type: 'auth.input.invalid' });
  assert.equal(stored, undefined);
  const results = await Promise.allSettled([
    accounts.register(registration),
    accounts.register({ ...registration, email: 'test@example.com' }),
  ]);
  assert.equal(results.filter(({ status }) => status === 'fulfilled').length, 1);
  assert.deepEqual(results.find(({ status }) => status === 'fulfilled').value,
    { id: 'test-id', name: 'Test Reporter', email: 'test@example.com', role: 'Reporter' });
  const { reason } = results.find(({ status }) => status === 'rejected');
  assert.equal(reason.type, 'auth.email.duplicate');
  assert.equal(reason.message, '');
  assert.equal(stored.password, undefined);
  assert.equal(bcrypt.getRounds(stored.passwordHash), 12);
  assert.equal(await bcrypt.compare(registration.password, stored.passwordHash), true);
  assert.equal(await bcrypt.compare(registration.password.trim(), stored.passwordHash), false);
});

test('signs in active accounts and rejects unknown, incorrect and inactive credentials uniformly', async () => {
  const passwordHash = await bcrypt.hash(registration.password, 12);
  const user = { _id: 'test-id', email: 'test@example.com', name: 'Test Reporter', role: 'Engineer', active: true, passwordHash };
  const accounts = createAccounts({
    findForSignIn: async (email) => email === user.email ? user : undefined,
  });
  const credentials = { email: registration.email, password: registration.password };
  assert.deepEqual(await accounts.signIn(credentials),
    { id: 'test-id', name: user.name, email: user.email, role: 'Engineer' });
  const invalid = { type: 'auth.credentials.invalid', message: '' };
  await Promise.all([
    assert.rejects(accounts.signIn({ ...credentials, password: 'incorrect' }), invalid),
    assert.rejects(accounts.signIn({ email: 'unknown@example.com', password: 'p@5sw0rd' }), invalid),
  ]);
  user.active = false;
  await assert.rejects(accounts.signIn(credentials), invalid);
});
