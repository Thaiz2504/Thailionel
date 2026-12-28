import assert from 'node:assert/strict';
import test from 'node:test';
import { parseChromeDebuggingPort } from '../smoke/chrome-debugging-port.ts';

test('waits for a complete valid Chrome DevTools port line', () => {
  assert.equal(parseChromeDebuggingPort(''), undefined);
  assert.equal(parseChromeDebuggingPort('9'), undefined);
  assert.equal(parseChromeDebuggingPort('\n/devtools/browser/id'), undefined);
  assert.equal(parseChromeDebuggingPort('0\n/devtools/browser/id'), undefined);
  assert.equal(parseChromeDebuggingPort('65536\n/devtools/browser/id'), undefined);
  assert.equal(parseChromeDebuggingPort('9222\n/devtools/browser/id'), 9222);
  assert.equal(parseChromeDebuggingPort('9222\r\n/devtools/browser/id\r\n'), 9222);
});
