import { z } from 'zod';
import { severities, statuses } from './workflow.js';

export const incidentFields = {
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().min(1).max(5000),
  category: z.string().trim().toLowerCase().min(1).max(80),
};

export const createIncidentSchema = z.strictObject(incidentFields);
export const createCommentSchema = z.strictObject({ content: z.string().trim().min(1).max(2000) });
export const referenceSchema = z.string().regex(/^INC-[A-F0-9]{16}$/);
const objectId = z.string().regex(/^[a-fA-F0-9]{24}$/).toLowerCase();
const severity = z.enum(severities);
const status = z.enum(statuses);
const archiveFlag = z.enum(['true', 'false']).transform((value) => value === 'true').optional();
const positiveInteger = (max, fallback) => z.string().regex(/^[1-9][0-9]*$/)
  .transform(Number).pipe(z.number().int().max(max)).default(fallback);

export const adminEditSchema = z.strictObject({ ...incidentFields, severity }).partial()
  .refine((fields) => Object.keys(fields).length > 0);
export const reporterEditSchema = z.strictObject({ description: incidentFields.description });
export const assignmentSchema = z.strictObject({ engineerId: objectId });
export const statusSchema = z.strictObject({ status });
export const detailQuerySchema = z.strictObject({ archived: archiveFlag });
export const paginationFields = {
  page: positiveInteger(1000, 1),
  limit: positiveInteger(100, 20),
};
export const incidentHistoryQuerySchema = detailQuerySchema.extend(paginationFields);
export const listingSchema = z.strictObject({
  archived: archiveFlag,
  ...paginationFields,
  search: z.string().trim().min(1).max(80).optional(),
  status: status.optional(),
  severity: severity.optional(),
  category: incidentFields.category.optional(),
  engineerId: objectId.optional(),
  unassigned: z.literal('true').optional(),
  sort: z.enum(['createdAt', 'updatedAt']).default('createdAt'),
  direction: z.enum(['asc', 'desc']).default('desc'),
}).refine(({ engineerId, unassigned }) => !(engineerId && unassigned));

export function parseIncidentInput(schema, input) {
  const result = schema.safeParse(input);
  if (!result.success) throw Object.assign(new Error('Invalid incident input.'), { type: 'incident.input.invalid' });
  return result.data;
}
