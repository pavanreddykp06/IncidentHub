import { incidentRepository } from '../models/incident.js';
import { userRepository } from '../models/user.js';
import { createWithReference, transitionIncident } from './persistence.js';
import {
  adminEditSchema, assignmentSchema, createIncidentSchema, detailQuerySchema, listingSchema,
  parseIncidentInput as parse, referenceSchema, reporterEditSchema, statusSchema,
} from './validation.js';

function fail(type) {
  throw Object.assign(new Error(), { type });
}

function incidentView(incident) {
  const { reference, title, description, category, severity, status, reporterId, engineerId,
    createdAt, updatedAt, archivedAt } = incident;
  return {
    reference, title, description, category, severity, status, reporterId: reporterId ?? null,
    engineerId: engineerId ?? null, createdAt, updatedAt, archivedAt: archivedAt ?? null,
  };
}

function readScope({ userId, role }, archived) {
  if (role === 'Admin') return { archivedAt: archived ? { $ne: null } : null };
  if (archived) fail('auth.permission.denied');
  if (role === 'Engineer') {
    return { archivedAt: null, $or: [{ engineerId: userId }, { reporterId: userId }] };
  }
  return { archivedAt: null, reporterId: userId };
}

export function createIncidentService({ incidents = incidentRepository, users = userRepository,
  generateReference, now = () => new Date() } = {}) {
  async function requireIncident(filter) {
    const incident = await incidents.findOne(filter);
    if (!incident) fail('incident.not.found');
    return incident;
  }

  async function update(filter, changes) {
    const incident = await incidents.update(filter, changes);
    if (!incident) fail('incident.not.found');
    return incidentView(incident);
  }

  return {
    async create(principal, body) {
      const fields = parse(createIncidentSchema, body);
      return incidentView(await createWithReference(incidents, { ...fields, reporterId: principal.userId },
        generateReference));
    },
    async list(principal, query) {
      const { archived, page, limit, search, status, severity, category, engineerId, unassigned,
        sort, direction } = parse(listingSchema, query);
      if ((engineerId || unassigned) && principal.role !== 'Admin') fail('auth.permission.denied');
      const filter = readScope(principal, archived);
      if (status) filter.status = status;
      if (severity) filter.severity = severity;
      if (category) filter.category = category;
      if (engineerId) filter.engineerId = engineerId;
      if (unassigned) filter.engineerId = null;
      if (search) {
        const literal = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        filter.$and = [{ $or: [{ title: literal }, { reference: literal }] }];
      }
      const order = direction === 'asc' ? 1 : -1;
      const { items, total } = await incidents.list(filter, {
        sort: { [sort]: order, _id: order }, skip: (page - 1) * limit, limit,
      });
      return { items: items.map(incidentView), total, page, limit };
    },
    async detail(principal, reference, query) {
      const { archived } = parse(detailQuerySchema, query);
      return incidentView(await requireIncident({ reference: parse(referenceSchema, reference),
        ...readScope(principal, archived) }));
    },
    edit(principal, reference, body) {
      const filter = { reference: parse(referenceSchema, reference), archivedAt: null };
      if (principal.role === 'Admin') return update(filter, parse(adminEditSchema, body));
      return update({ ...filter, reporterId: principal.userId, status: 'Open' }, parse(reporterEditSchema, body));
    },
    async assign(reference, body) {
      const filter = { reference: parse(referenceSchema, reference), archivedAt: null };
      const { engineerId } = parse(assignmentSchema, body);
      await requireIncident(filter);
      const user = await users.findActiveById(engineerId);
      if (user?.role !== 'Engineer') fail('incident.input.invalid');
      return update(filter, { engineerId });
    },
    async changeStatus(principal, reference, body) {
      const scope = { reference: parse(referenceSchema, reference) };
      if (principal.role !== 'Admin') scope.engineerId = principal.userId;
      const { status } = parse(statusSchema, body);
      const current = await requireIncident({ ...scope, archivedAt: null });
      return incidentView(await transitionIncident(incidents, scope, current.status, status, principal.role));
    },
    archive(reference) {
      return update({ reference: parse(referenceSchema, reference), archivedAt: null }, { archivedAt: now() });
    },
    restore(reference) {
      return update({ reference: parse(referenceSchema, reference), archivedAt: { $ne: null } }, { archivedAt: null });
    },
  };
}
