export const severities = Object.freeze(['Low', 'Medium', 'High', 'Critical']);
export const statuses = Object.freeze(['Open', 'Investigating', 'In Progress', 'Resolved', 'Closed']);

export function canTransition(current, next, role) {
  if (next === 'Open') return role === 'Admin' && ['Resolved', 'Closed'].includes(current);
  const position = statuses.indexOf(current);
  return position >= 0 && next === statuses[position + 1] && next !== undefined;
}
