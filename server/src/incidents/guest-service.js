import { z } from 'zod';
import { email, name } from '../auth/validation.js';
import { incidentRepository } from '../models/incident.js';
import { newOpaqueToken, opaqueTokenDigest } from '../security/opaque-token.js';
import { createWithReference } from './persistence.js';
import { incidentFields, parseIncidentInput, referenceSchema } from './validation.js';

const submissionSchema = z.strictObject({ ...incidentFields, name, email });
const trackingSchema = z.strictObject({
  reference: referenceSchema,
  trackingToken: z.string().length(43).transform((value, ctx) => {
    const digest = opaqueTokenDigest(value);
    if (digest) return digest;
    ctx.addIssue({ code: 'custom', message: 'Invalid token format.' });
    return z.NEVER;
  }),
});

export function createGuestIncidentService({ incidents = incidentRepository, generateReference } = {}) {
  return {
    async submit(body) {
      const { name, email, ...fields } = parseIncidentInput(submissionSchema, body);
      const trackingToken = newOpaqueToken();
      const incident = await createWithReference(incidents, {
        ...fields, guestContact: { name, email }, trackingDigest: opaqueTokenDigest(trackingToken),
      }, generateReference, { actorType: 'guest' });
      return { reference: incident.reference, trackingToken };
    },
    async track(body) {
      const { reference, trackingToken: trackingDigest } = parseIncidentInput(trackingSchema, body);
      const incident = await incidents.findOne({
        reference, trackingDigest, reporterId: null, guestContact: { $ne: null }, archivedAt: null,
      });
      if (!incident) throw Object.assign(new Error(), { type: 'incident.not.found' });
      const { title, category, status, createdAt, updatedAt } = incident;
      return { title, category, status, createdAt, updatedAt };
    },
  };
}
