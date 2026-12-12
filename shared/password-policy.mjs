const encoder = new TextEncoder()

export function withinPasswordLimit(value) {
  return encoder.encode(value).length <= 72
}

export function evaluateNewPassword(value) {
  const requirements = {
    length: [...value].length >= 8,
    uppercase: /[A-Z]/.test(value),
    lowercase: /[a-z]/.test(value),
    number: /[0-9]/.test(value),
    special: /[\x21-\x2f\x3a-\x40\x5b-\x60\x7b-\x7e]/.test(value),
  }
  return { requirements, valid: withinPasswordLimit(value) && Object.values(requirements).every(Boolean) }
}
