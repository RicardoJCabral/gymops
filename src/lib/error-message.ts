export function errorMessage(error: unknown, fallback = 'Unknown error') {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null) {
    const value = error as { message?: unknown; details?: unknown; hint?: unknown; code?: unknown };
    const parts = [value.code, value.message, value.details, value.hint]
      .filter((part) => typeof part === 'string' && part.trim())
      .map(String);
    if (parts.length) return [...new Set(parts)].join(' · ');
  }
  if (typeof error === 'string' && error.trim()) return error;
  return fallback;
}
