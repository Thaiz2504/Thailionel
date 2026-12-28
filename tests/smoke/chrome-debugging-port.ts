export function chromeSandboxArgs(platform: NodeJS.Platform, isCI: boolean): string[] {
  return platform === 'linux' && isCI ? ['--no-sandbox'] : [];
}

export function parseChromeDebuggingPort(contents: string): number | undefined {
  const lineEnd = contents.indexOf('\n');
  if (lineEnd < 0) return undefined;

  const firstLine = contents.slice(0, lineEnd).trim();
  if (!/^[1-9]\d{0,4}$/.test(firstLine)) return undefined;

  const port = Number(firstLine);
  return port <= 65535 ? port : undefined;
}
