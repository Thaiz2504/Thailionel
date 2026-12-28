export function chromeSandboxArgs(platform: NodeJS.Platform, isCI: boolean): string[] {
  return platform === 'linux' && isCI ? ['--no-sandbox'] : [];
}

export function chromePathCandidates(platform: NodeJS.Platform): string[] {
  if (platform === 'win32') {
    return [
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
      'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    ];
  }
  if (platform === 'darwin') return ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
  if (platform === 'linux') return ['/usr/bin/google-chrome', '/usr/bin/chromium'];
  return [];
}

export function parseChromeDebuggingPort(contents: string): number | undefined {
  const lineEnd = contents.indexOf('\n');
  if (lineEnd < 0) return undefined;

  const firstLine = contents.slice(0, lineEnd).trim();
  if (!/^[1-9]\d{0,4}$/.test(firstLine)) return undefined;

  const port = Number(firstLine);
  return port <= 65535 ? port : undefined;
}
