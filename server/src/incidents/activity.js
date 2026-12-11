const metadata = ['title', 'description', 'category'];
const fields = [...metadata, 'severity', 'status', 'engineerId', 'archivedAt', 'commentId'];

function values(incident, keys) {
  return Object.fromEntries(keys.map((key) => [key, incident[key] ?? null]));
}

export function accountActor(principal) {
  return { actorType: 'account', actorId: principal.userId };
}

export function activityView(event) {
  const { _id, action, actorType, actorId, createdAt, previous, next } = event;
  const project = (data) => data && Object.fromEntries(fields.filter((key) => Object.hasOwn(data, key))
    .map((key) => [key, data[key]]));
  return { id: _id, action, actorType, actorId: actorType === 'account' ? actorId : null, createdAt,
    previous: project(previous), next: project(next) };
}

export function incidentEvents(before, after, actor) {
  const base = { reference: after.reference, ...actor };
  if (!before) return [{ ...base, action: 'created', next: values(after, fields.slice(0, -1)) }];

  const changed = (key) => String(before[key] ?? '') !== String(after[key] ?? '');
  const events = [];
  const add = (action, keys) => {
    const keysChanged = keys.filter(changed);
    if (keysChanged.length) events.push({ ...base, action,
      previous: values(before, keysChanged), next: values(after, keysChanged) });
  };
  add('metadata_edited', metadata);
  add('severity_changed', ['severity']);
  add(before.engineerId ? 'reassigned' : 'assigned', ['engineerId']);
  add(after.status === 'Open' ? 'reopened' : 'status_changed', ['status']);
  add(after.archivedAt ? 'archived' : 'restored', ['archivedAt']);
  return events;
}

export async function persistActivity(model, events, session) {
  if (!events.length) return;
  try {
    await model.insertMany(events, { session });
  } catch (cause) {
    if (cause.hasErrorLabel?.('TransientTransactionError')) throw cause;
    throw Object.assign(new Error('Incident activity write failed.', { cause }), { type: 'incident.unavailable' });
  }
}
