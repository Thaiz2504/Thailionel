import { createInterface } from 'node:readline';
import { ROUTES } from '../src/server/http/routes.ts';

const allowed = new Set(ROUTES.map((r) => r.method + ' ' + r.path));
allowed.add('UNMATCHED');
const groups = new Map<string, { times: number[]; errors: number; critical: boolean }>();
let skipped = 0;
for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  let row;
  try {
    row = JSON.parse(line);
  } catch {
    skipped++;
    continue;
  }
  if (
    !allowed.has(row?.route) ||
    !Number.isInteger(row.status) ||
    row.status < 100 ||
    row.status > 599 ||
    !Number.isFinite(row.durationMs) ||
    row.durationMs < 0
  ) {
    skipped++;
    continue;
  }
  const group = groups.get(row.route) ?? { times: [] as number[], errors: 0, critical: false };
  group.times.push(row.durationMs);
  if (row.status >= 500) group.errors++;
  if (row.level === 'alert') group.critical = true;
  groups.set(row.route, group);
}
const routes = Array.from(groups, ([route, { times, errors, critical }]) => {
  times.sort((a, b) => a - b);
  const requests = times.length;
  const percentile = (p: number) => times[Math.ceil(requests * p) - 1]!;
  const p95Ms = percentile(0.95);
  const alerts: string[] = [];
  if (critical) alerts.push('critical');
  if (requests >= 20 && errors / requests >= 0.05) alerts.push('5xx');
  if (requests >= 20 && p95Ms > 2000) alerts.push('latency');
  return { route, requests, errors, p50Ms: percentile(0.5), p95Ms, p99Ms: percentile(0.99), alerts };
});
console.log(JSON.stringify({ skipped, routes }));
process.exitCode = routes.length === 0 ? 1 : routes.some((r) => r.alerts.length) ? 2 : 0;
