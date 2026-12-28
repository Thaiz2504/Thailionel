import assert from 'node:assert/strict';
import test from 'node:test';
import {
  chromePathCandidates,
  chromeSandboxArgs,
  parseChromeDebuggingPort,
} from '../smoke/chrome-debugging-port.ts';

test('waits for a complete valid Chrome DevTools port line', () => {
  assert.equal(parseChromeDebuggingPort(''), undefined);
  assert.equal(parseChromeDebuggingPort('9'), undefined);
  assert.equal(parseChromeDebuggingPort('\n/devtools/browser/id'), undefined);
  assert.equal(parseChromeDebuggingPort('0\n/devtools/browser/id'), undefined);
  assert.equal(parseChromeDebuggingPort('65536\n/devtools/browser/id'), undefined);
  assert.equal(parseChromeDebuggingPort('9222\n/devtools/browser/id'), 9222);
  assert.equal(parseChromeDebuggingPort('9222\r\n/devtools/browser/id\r\n'), 9222);
});

test('disables Chrome sandbox only for Linux CI fixture runs', () => {
  assert.deepEqual(chromeSandboxArgs('linux', true), ['--no-sandbox']);
  assert.deepEqual(chromeSandboxArgs('linux', false), []);
  assert.deepEqual(chromeSandboxArgs('win32', true), []);
  assert.deepEqual(chromeSandboxArgs('darwin', true), []);
});

test('prefers official Chrome over Chromium on Linux for H.264 fixture video', () => {
  assert.deepEqual(chromePathCandidates('linux'), ['/usr/bin/google-chrome', '/usr/bin/chromium']);
});
