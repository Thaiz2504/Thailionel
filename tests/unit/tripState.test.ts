import test from 'node:test';
import assert from 'node:assert/strict';
import {
  nextStatus,
  canJoin,
  isBeforeDeadline,
  canEditAvailability,
  isReadOnly,
  type TripStatus,
  type TripCommand,
} from '../../src/server/domain/tripState.ts';
import { AppError } from '../../src/server/errors.ts';

const STATES: TripStatus[] = ['COLLECTING', 'VOTING', 'FINALIZED', 'CLOSED', 'CANCELLED'];
const CMDS: TripCommand[] = ['OPEN_POLL', 'CANCEL_POLL', 'FINALIZE', 'CLOSE', 'CANCEL'];
const ALLOWED: Record<string, TripStatus> = {
  'OPEN_POLL:COLLECTING': 'VOTING',
  'CANCEL_POLL:VOTING': 'COLLECTING',
  'FINALIZE:VOTING': 'FINALIZED',
  'CLOSE:FINALIZED': 'CLOSED',
  'CANCEL:COLLECTING': 'CANCELLED',
  'CANCEL:VOTING': 'CANCELLED',
  'CANCEL:FINALIZED': 'CANCELLED',
};

test('mọi cặp (lệnh, trạng thái): chỉ các chuyển trong sơ đồ được phép, còn lại ERR_STATE', () => {
  for (const c of CMDS)
    for (const s of STATES) {
      const want = ALLOWED[`${c}:${s}`];
      if (want) assert.equal(nextStatus(s, c), want, `${c} từ ${s}`);
      else
        assert.throws(
          () => nextStatus(s, c),
          (e) => e instanceof AppError && e.code === 'ERR_STATE',
          `${c} từ ${s}`,
        );
    }
});

test('BR-04: đúng thời điểm hạn thì đã hết hạn', () => {
  const d = new Date('2026-12-01T10:00:00Z');
  assert.equal(isBeforeDeadline(new Date('2026-12-01T09:59:59.999Z'), d), true);
  assert.equal(isBeforeDeadline(new Date('2026-12-01T10:00:00.000Z'), d), false);
  assert.equal(isBeforeDeadline(new Date(), null), false);
});

test('BR-06: tham gia theo trạng thái và hạn xác nhận', () => {
  const now = new Date('2026-12-01T10:00:00Z');
  const future = new Date('2026-12-02T00:00:00Z'),
    past = new Date('2026-11-30T00:00:00Z');
  assert.equal(canJoin('COLLECTING', null, now), true);
  assert.equal(canJoin('VOTING', null, now), true);
  assert.equal(canJoin('FINALIZED', future, now), true);
  assert.equal(canJoin('FINALIZED', past, now), false);
  assert.equal(canJoin('FINALIZED', null, now), false);
  assert.equal(canJoin('CLOSED', future, now), false);
  assert.equal(canJoin('CANCELLED', future, now), false);
});

test('BR-09 và BR-22', () => {
  assert.deepEqual(STATES.map(canEditAvailability), [true, true, false, false, false]);
  assert.deepEqual(STATES.map(isReadOnly), [false, false, false, true, true]);
});
