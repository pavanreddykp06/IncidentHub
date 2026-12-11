import mongoose from 'mongoose';
import { incidentRepository } from '../models/incident.js';
import { readScope } from './service.js';
import { severities, statuses } from './workflow.js';

const days = 30;
const dayMilliseconds = 24 * 60 * 60 * 1000;

function distribution(field) {
  return [{ $group: { _id: `$${field}`, count: { $sum: 1 } } }, { $sort: { _id: 1 } }];
}

function orderedCounts(keys, rows) {
  const counts = new Map(rows.map(({ _id, count }) => [_id, count]));
  return Object.fromEntries(keys.map((key) => [key, counts.get(key) ?? 0]));
}

export function createDashboardService({ incidents = incidentRepository, now = () => new Date() } = {}) {
  return async function summarize(principal) {
    const admin = principal.role === 'Admin';
    const userId = admin ? undefined : new mongoose.Types.ObjectId(principal.userId);
    const scope = readScope({ role: principal.role, userId });
    const today = now();
    const midnight = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
    const start = midnight - (days - 1) * dayMilliseconds;
    const end = midnight + dayMilliseconds;
    const facets = {
      total: [{ $count: 'count' }],
      statuses: distribution('status'),
      severities: distribution('severity'),
      categories: distribution('category'),
      recent: [{ $sort: { createdAt: -1, _id: -1 } }, { $limit: 10 }, { $project: {
        _id: 0, reference: 1, title: 1, status: 1, severity: 1, category: 1, createdAt: 1,
      } }],
      trend: [
        { $match: { createdAt: { $gte: new Date(start), $lt: new Date(end) } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'UTC' } }, count: { $sum: 1 } } },
      ],
    };
    if (admin) facets.unassigned = [{ $match: { engineerId: null } }, { $count: 'count' }];
    const [data = {}] = await incidents.aggregate([{ $match: scope }, { $facet: facets }]);
    const status = orderedCounts(statuses, data.statuses ?? []);
    const severity = orderedCounts(severities, data.severities ?? []);
    const trend = orderedCounts(Array.from({ length: days }, (_, index) => (
      new Date(start + index * dayMilliseconds).toISOString().slice(0, 10)
    )), data.trend ?? []);
    return {
      total: data.total?.[0]?.count ?? 0,
      status,
      critical: severity.Critical,
      ...(admin ? { unassigned: data.unassigned?.[0]?.count ?? 0 } : {}),
      distributions: {
        status, severity, category: (data.categories ?? []).map(({ _id, count }) => ({ category: _id, count })),
      },
      recent: (data.recent ?? []).map(({ reference, title, status, severity, category, createdAt }) => ({
        reference, title, status, severity, category, createdAt,
      })),
      trend: Object.entries(trend).map(([date, count]) => ({ date, count })),
    };
  };
}
