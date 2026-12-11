export function authorize({ roles = [], policy } = {}) {
  const allowedRoles = new Set(roles);
  return async (req, _res, next) => {
    const { principal } = req;
    if (!principal) return next(Object.assign(new Error(), { type: 'auth.session.invalid' }));
    if (allowedRoles.has(principal.role) || (policy && await policy(principal, req) === true)) {
      return next();
    }
    return next(Object.assign(new Error(), { type: 'auth.permission.denied' }));
  };
}
