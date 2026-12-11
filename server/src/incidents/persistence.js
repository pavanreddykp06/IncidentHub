import { randomBytes } from 'node:crypto';
import { canTransition } from './workflow.js';

export async function transitionIncident(repository, scope, current, next, role) {
  if (canTransition(current, next, role)) {
    const updated = await repository.update({ ...scope, archivedAt: null, status: current }, { status: next });
    if (updated) return updated;
  }
  throw Object.assign(new Error('Incident status conflict.'), { type: 'incident.conflict' });
}

export async function createWithReference(repository, fields, generateReference = () => (
  `INC-${randomBytes(8).toString('hex').toUpperCase()}`
)) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await repository.create({ ...fields, reference: generateReference(), severity: 'Low', status: 'Open' });
    } catch (error) {
      if (error.code !== 11000 || !error.keyPattern?.reference) throw error;
    }
  }
  throw Object.assign(new Error('Incident reference allocation failed.'), { type: 'incident.unavailable' });
}
