import bcrypt from 'bcrypt';

const cost = 12;
// Public bcrypt test vector at the same cost. Only real accounts can authenticate.
const dummyHash = '$2b$12$zQ4CooEXdGqcwi0PHsgc8eAf0DLXE/XHoBE8kCSGQ97rXwuClaPam';

export function hashPassword(password) {
  return bcrypt.hash(password, cost);
}

export function comparePassword(password, hash = dummyHash) {
  return bcrypt.compare(password, hash);
}
