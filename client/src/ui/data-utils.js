export const statuses = ['Open', 'Investigating', 'In Progress', 'Resolved', 'Closed']
export const severities = ['Low', 'Medium', 'High', 'Critical']
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export function formatDate(value) {
  return value ? dateTime.format(new Date(value)) : '—'
}

export function incidentFormValues(form) {
  const values = Object.fromEntries(new FormData(form))
  for (const key of ['title', 'category', 'description', 'content']) {
    if (!(key in values)) continue
    values[key] = values[key].trim()
    if (!values[key]) throw new Error(`Enter a ${key === 'content' ? 'comment' : key}.`)
  }
  return values
}
