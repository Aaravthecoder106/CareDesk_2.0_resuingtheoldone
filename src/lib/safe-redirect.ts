/**
 * Prevent open redirects by allowing only relative same-origin paths.
 * Rejects protocol-relative URLs (`//evil.com`), backslashes, and CRLF.
 */
export function sanitizeRedirectPath(raw: string | null | undefined, fallback = '/dashboard'): string {
  if (!raw) return fallback
  const trimmed = raw.trim()
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    /[\r\n]/.test(trimmed)
  ) {
    return fallback
  }
  return trimmed
}
