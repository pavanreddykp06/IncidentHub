import { randomBytes } from 'node:crypto';
import { canTransition } from './workflow.js';

export async function transitionIncident(repository, scope, current, next, role, actor) {
  if (canTransition(current, next, role)) {
    const updated = await repository.update({ ...scope, archivedAt: null, status: current }, { status: next }, actor);
    if (updated) return updated;
  }
  throw Object.assign(new Error('Incident status conflict.'), { type: 'incident.conflict' });
}

export async function createWithReference(repository, fields, generateReference = () => (
  `INC-${randomBytes(8).toString('hex').toUpperCase()}`
), actor) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await repository.create({ ...fields, reference: generateReference(), severity: 'Low', status: 'Open' }, actor);
    } catch (error) {
      if (error.code !== 11000 || !error.keyPattern?.reference) throw error;
    }
  }
  throw Object.assign(new Error('Incident reference allocation failed.'), { type: 'incident.unavailable' });
}
