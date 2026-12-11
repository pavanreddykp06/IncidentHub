import { incidentRepository } from '../models/incident.js';
import { activityRepository } from '../models/incident-activity.js';
import { commentRepository } from '../models/incident-comment.js';
import { userRepository } from '../models/user.js';
import { accountActor, activityView } from './activity.js';
import { createWithReference, transitionIncident } from './persistence.js';
import {
  adminEditSchema, assignmentSchema, createCommentSchema, createIncidentSchema, detailQuerySchema, listingSchema,
  incidentHistoryQuerySchema, parseIncidentInput as parse, referenceSchema, reporterEditSchema, statusSchema,
} from './validation.js';

function fail(type) {
  throw Object.assign(new Error(), { type });
}

export function incidentView(incident) {
  const { reference, title, description, category, severity, status, reporterId, engineerId,
    createdAt, updatedAt, archivedAt } = incident;
  return {
    reference, title, description, category, severity, status, reporterId: reporterId ?? null,
    engineerId: engineerId ?? null, createdAt, updatedAt, archivedAt: archivedAt ?? null,
  };
}

export function readScope({ userId, role }, archived) {
  if (role === 'Admin') return { archivedAt: archived ? { $ne: null } : null };
  if (archived) fail('auth.permission.denied');
  if (role === 'Engineer') {
    return { archivedAt: null, $or: [{ engineerId: userId }, { reporterId: userId }] };
  }
  return { archivedAt: null, reporterId: userId };
}

function commentView({ _id, author, content, createdAt, updatedAt }) {
  return { id: _id, author: { id: author._id, name: author.name ?? null }, content, createdAt, updatedAt };
}

export function createIncidentService({ incidents = incidentRepository, users = userRepository,
  activities = activityRepository, comments = commentRepository, generateReference, now = () => new Date() } = {}) {
  async function requireIncident(filter) {
    const incident = await incidents.findOne(filter);
    if (!incident) fail('incident.not.found');
    return incident;
  }

  async function update(principal, filter, changes) {
    const incident = await incidents.update(filter, changes, accountActor(principal));
    if (!incident) fail('incident.not.found');
    return incidentView(incident);
  }

  return {
    async create(principal, body) {
      const fields = parse(createIncidentSchema, body);
      return incidentView(await createWithReference(incidents, { ...fields, reporterId: principal.userId },
        generateReference, accountActor(principal)));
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
    async activity(principal, reference, query) {
      const { archived, page, limit } = parse(incidentHistoryQuerySchema, query);
      reference = parse(referenceSchema, reference);
      await requireIncident({ reference, ...readScope(principal, archived) });
      const { items, total } = await activities.list(reference, { skip: (page - 1) * limit, limit });
      return { items: items.map(activityView), total, page, limit };
    },
    async listComments(principal, reference, query) {
      const { archived, page, limit } = parse(incidentHistoryQuerySchema, query);
      reference = parse(referenceSchema, reference);
      await requireIncident({ reference, ...readScope(principal, archived) });
      const { items, total } = await comments.list(reference, { skip: (page - 1) * limit, limit });
      return { items: items.map(commentView), total, page, limit };
    },
    async createComment(principal, reference, body) {
      const { content } = parse(createCommentSchema, body);
      const filter = { reference: parse(referenceSchema, reference), ...readScope(principal) };
      const comment = await comments.create(filter, content, accountActor(principal));
      if (!comment) fail('incident.not.found');
      return commentView(comment);
    },
    edit(principal, reference, body) {
      const filter = { reference: parse(referenceSchema, reference), archivedAt: null };
      if (principal.role === 'Admin') return update(principal, filter, parse(adminEditSchema, body));
      return update(principal, { ...filter, reporterId: principal.userId, status: 'Open' }, parse(reporterEditSchema, body));
    },
    async assign(principal, reference, body) {
      const filter = { reference: parse(referenceSchema, reference), archivedAt: null };
      const { engineerId } = parse(assignmentSchema, body);
      await requireIncident(filter);
      const user = await users.findActiveById(engineerId);
      if (user?.role !== 'Engineer') fail('incident.input.invalid');
      return update(principal, filter, { engineerId });
    },
    async changeStatus(principal, reference, body) {
      const scope = { reference: parse(referenceSchema, reference) };
      if (principal.role !== 'Admin') scope.engineerId = principal.userId;
      const { status } = parse(statusSchema, body);
      const current = await requireIncident({ ...scope, archivedAt: null });
      return incidentView(await transitionIncident(incidents, scope, current.status, status, principal.role,
        accountActor(principal)));
    },
    archive(principal, reference) {
      return update(principal, { reference: parse(referenceSchema, reference), archivedAt: null }, { archivedAt: now() });
    },
    restore(principal, reference) {
      return update(principal, { reference: parse(referenceSchema, reference), archivedAt: { $ne: null } }, { archivedAt: null });
    },
  };
}
