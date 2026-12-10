const errors = new Map([
  ['entity.parse.failed', { status: 400, code: 'INVALID_JSON', message: 'Request body contains invalid JSON.' }],
  ['cors.origin.denied', { status: 403, code: 'ORIGIN_DENIED', message: 'Request origin is not allowed.' }],
  ['route.not.found', { status: 404, code: 'NOT_FOUND', message: 'Route not found.' }],
  ['entity.too.large', { status: 413, code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large.' }],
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
