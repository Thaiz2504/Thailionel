// Public metadata must never publish localhost URLs or session-specific routes.
export function publicSiteOrigin(value: string | undefined = process.env.APP_ORIGIN): string | null {
  try {
    const url = new URL(value ?? '');
    if (
      url.protocol !== 'https:' ||
      url.origin !== value ||
      url.username ||
      url.password ||
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
      url.hostname.endsWith('.localhost')
    )
      return null;
    return url.origin;
  } catch {
    return null;
  }
}
