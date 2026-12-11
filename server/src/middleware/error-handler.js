const errors = new Map([
  ['incident.input.invalid', { status: 400, code: 'INVALID_INPUT', message: 'Incident input is invalid.' }],
  ['incident.not.found', { status: 404, code: 'NOT_FOUND', message: 'Incident not found.' }],
  ['incident.conflict', { status: 409, code: 'INCIDENT_CONFLICT', message: 'Incident change conflicts with its current state.' }],
  ['incident.unavailable', { status: 503, code: 'INCIDENT_UNAVAILABLE', message: 'Incident service is temporarily unavailable.' }],
  ['entity.parse.failed', { status: 400, code: 'INVALID_JSON', message: 'Request body contains invalid JSON.' }],
  ['cors.origin.denied', { status: 403, code: 'ORIGIN_DENIED', message: 'Request origin is not allowed.' }],
  ['route.not.found', { status: 404, code: 'NOT_FOUND', message: 'Route not found.' }],
  ['entity.too.large', { status: 413, code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large.' }],
  ['charset.unsupported', { status: 415, code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Request media type is not supported.' }],
  ['encoding.unsupported', { status: 415, code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Request media type is not supported.' }],
  ['auth.input.invalid', { status: 400, code: 'INVALID_INPUT', message: 'Request body is invalid.' }],
  ['auth.credentials.invalid', { status: 401, code: 'INVALID_CREDENTIALS', message: 'Credentials are invalid.' }],
  ['auth.session.invalid', { status: 401, code: 'INVALID_SESSION', message: 'Session is invalid.' }],
  ['auth.recovery.invalid', { status: 401, code: 'INVALID_RECOVERY', message: 'Recovery credentials are invalid.' }],
  ['auth.permission.denied', { status: 403, code: 'PERMISSION_DENIED', message: 'Permission denied.' }],
  ['admin.user.not.found', { status: 404, code: 'NOT_FOUND', message: 'User not found.' }],
  ['admin.user.self.protected', { status: 409, code: 'SELF_PROTECTED', message: 'You cannot demote or deactivate your own account.' }],
  ['auth.csrf.denied', { status: 403, code: 'CSRF_DENIED', message: 'Request failed CSRF validation.' }],
  ['auth.email.duplicate', { status: 409, code: 'EMAIL_ALREADY_REGISTERED', message: 'Email is already registered.' }],
  ['auth.media.unsupported', { status: 415, code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Request media type is not supported.' }],
  ['auth.rate.exceeded', { status: 429, code: 'RATE_LIMIT_EXCEEDED', message: 'Too many requests.' }],
  ['auth.unavailable', { status: 503, code: 'AUTH_UNAVAILABLE', message: 'Authentication is temporarily unavailable.' }],
]);

const unexpectedError = {
  status: 500,
  code: 'INTERNAL_ERROR',
  message: 'An unexpected error occurred.',
};

export function errorHandler(err, _req, res, next) {
  if (res.headersSent) return next(err);

  const { status, code, message } = errors.get(err.type) ?? unexpectedError;
  res.status(status).json({ error: { code, message } });
}
