import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterPaymentHistory,
  filterPending,
  paymentAttention,
  type PaymentItem,
} from '../../src/lib/payment-ui.ts';

const payments: PaymentItem[] = [
  { id: 'incoming', fromId: 'a', toId: 'me', amountVnd: 200000, status: 'PENDING', canRespond: true },
  { id: 'outgoing', fromId: 'me', toId: 'b', amountVnd: 100000, status: 'PENDING' },
  { id: 'other', fromId: 'a', toId: 'b', amountVnd: 300000, status: 'PENDING', canRespond: true },
  { id: 'readonly', fromId: 'a', toId: 'me', amountVnd: 50000, status: 'PENDING', canRespond: false },
  { id: 'confirmed', fromId: 'me', toId: 'a', amountVnd: 70000, status: 'CONFIRMED' },
  { id: 'rejected', fromId: 'b', toId: 'me', amountVnd: 30000, status: 'REJECTED' },
  { id: 'cancelled-other', fromId: 'a', toId: 'b', amountVnd: 40000, status: 'CANCELLED' },
];

test('tóm tắt chỉ tính khoản chờ đúng người, không cộng lịch sử hay quyền nhận của người khác', () => {
  assert.deepEqual(paymentAttention(payments, 'me'), {
    incomingCount: 1,
    incomingVnd: 200000,
    outgoingCount: 1,
    outgoingVnd: 100000,
  });
  assert.deepEqual(paymentAttention([], 'me'), {
    incomingCount: 0,
    incomingVnd: 0,
    outgoingCount: 0,
    outgoingVnd: 0,
  });
});

test('lọc khoản chờ phân biệt liên quan, cần phản hồi và toàn nhóm; không sửa dữ liệu gốc', () => {
  const before = structuredClone(payments);
  assert.deepEqual(
    filterPending(payments, 'me', 'mine').map((item) => item.id),
    ['incoming', 'outgoing', 'readonly'],
  );
  assert.deepEqual(
    filterPending(payments, 'me', 'respond').map((item) => item.id),
    ['incoming'],
  );
  assert.equal(filterPending(payments, 'me', 'all').length, 4);
  assert.deepEqual(payments, before);
});

test('lịch sử kết hợp trạng thái và quan hệ, không trộn khoản đang chờ', () => {
  assert.deepEqual(
    filterPaymentHistory(payments, 'me', 'ALL', true).map((item) => item.id),
    ['confirmed', 'rejected'],
  );
  assert.deepEqual(filterPaymentHistory(payments, 'me', 'CANCELLED', true), []);
  assert.deepEqual(
    filterPaymentHistory(payments, 'me', 'CANCELLED', false).map((item) => item.id),
    ['cancelled-other'],
  );
  assert.deepEqual(
    filterPaymentHistory(payments, 'me', 'CONFIRMED', true).map((item) => item.id),
    ['confirmed'],
  );
});
