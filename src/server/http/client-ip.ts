import { isIP } from 'node:net';

export function proxyHops(raw: string | undefined) {
  if (raw === undefined || raw === '') return 0;
  if (!/^[0-9]$/.test(raw)) throw new Error('TRUSTED_PROXY_HOPS phải từ 0 đến 9.');
  return Number(raw);
}

// Only trust the configured suffix. A direct Request has no socket address.
export function clientIp(request: Request, hops: number): string {
  if (!hops) return 'unknown';
  const address = request.headers.get('x-forwarded-for')?.split(',').at(-hops)?.trim();
  if (!address || address.includes('%') || !isIP(address)) return 'unknown';
  return isIP(address) === 6 ? new URL('http://[' + address + ']').hostname.slice(1, -1) : address;
}
