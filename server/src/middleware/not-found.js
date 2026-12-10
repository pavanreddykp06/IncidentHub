export function notFound(_req, _res, next) {
  next(Object.assign(new Error(), { type: 'route.not.found' }));
}
