import test from 'node:test';
import assert from 'node:assert/strict';
import { recentActivity } from '../../src/server/repositories/audit.ts';
import type { Tx } from '../../src/server/db.ts';
import { activityLabel } from '../../src/lib/activity-ui.ts';

test('nhật ký công khai ra giao diện không chứa metadata, token, request id hay định danh đích', async () => {
  const tx = {
    query: async (_sql: string, values: string[]) => {
      assert.deepEqual(values, ['my-trip']);
      return {
        rows: [
          {
            id: '101',
            action: 'EXPENSE_CREATED',
            created_at: new Date('2026-12-09T10:00:00Z'),
            display_name: 'Thành viên ẩn danh',
            meta: { token: 'secret', budgetVnd: 987654321 },
            request_id: 'private',
            entity_id: 'private-target',
          },
        ],
      };
    },
  } as unknown as Tx;
  const result = await recentActivity(tx, 'my-trip');
  assert.deepEqual(result, [
    {
      id: '101',
      action: 'EXPENSE_CREATED',
      createdAt: '2026-12-09T10:00:00.000Z',
      actorName: 'Thành viên ẩn danh',
    },
  ]);
  assert.equal(JSON.stringify(result).includes('secret'), false);
});

test('hoạt động hệ thống không cần tên và mã hoạt động mới không lộ thông tin kỹ thuật', async () => {
  const tx = {
    query: async () => ({
      rows: [
        { id: '1', action: 'NEW_ACTION', created_at: new Date('2026-12-09T10:00:00Z'), display_name: null },
      ],
    }),
  } as unknown as Tx;
  assert.equal((await recentActivity(tx, 'trip'))[0]!.actorName, 'Hệ thống');
  assert.equal(activityLabel('NEW_ACTION'), 'Cập nhật thông tin kèo');
  assert.equal(activityLabel('SETTLEMENT_CONFIRMED'), 'Xác nhận nhận tiền');
});
