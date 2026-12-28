import test from 'node:test';
import assert from 'node:assert/strict';
import {
  expensesCsv,
  expenseSplitPreview,
  filterExpenses,
  sortExpenses,
  totalExpenses,
} from '../../src/lib/expense-ui.ts';

test('sắp xếp khoản chi theo ngày/số tiền giữ nguồn, thứ tự bằng nhau và xuất CSV theo thứ tự đang xem', () => {
  const source = [
    {
      id: 'a',
      description: 'Ăn tối',
      payerId: 'a',
      amountVnd: 1_000_000_000,
      spentOn: '2026-12-31',
      shares: [],
    },
    { id: 'b', description: 'Ăn sáng', payerId: 'b', amountVnd: 90_000, spentOn: '2027-01-01', shares: [] },
    { id: 'c', description: 'Taxi', payerId: 'b', amountVnd: 90_000, spentOn: '2026-12-31', shares: [] },
  ];
  assert.deepEqual(
    sortExpenses(source, 'DATE_DESC').map((e) => e.id),
    ['b', 'a', 'c'],
  );
  assert.deepEqual(
    sortExpenses(source, 'DATE_ASC').map((e) => e.id),
    ['a', 'c', 'b'],
  );
  assert.deepEqual(
    sortExpenses(source, 'AMOUNT_ASC').map((e) => e.id),
    ['b', 'c', 'a'],
  );
  assert.deepEqual(
    sortExpenses(source, 'AMOUNT_DESC').map((e) => e.id),
    ['a', 'b', 'c'],
  );
  assert.deepEqual(
    sortExpenses(source, 'DEFAULT').map((e) => e.id),
    ['a', 'b', 'c'],
  );
  assert.deepEqual(
    source.map((e) => e.id),
    ['a', 'b', 'c'],
  );
  const csv = expensesCsv(sortExpenses(source, 'AMOUNT_ASC'), []);
  assert.ok(csv.indexOf('Ăn sáng') < csv.indexOf('Ăn tối'));
  assert.equal(totalExpenses(source), 1_000_180_000);
});

const expenses = [
  { id: 'dinner', description: 'Ăn tối ở Đà Lạt', payerId: 'a', amountVnd: 300_001 },
  { id: 'ride', description: 'Đi taxi', payerId: 'b', amountVnd: 150_000 },
  { id: 'breakfast', description: 'Ăn sáng Đà Lạt', payerId: 'b', amountVnd: 90_000 },
];

test('tìm khoản chi không dấu, không phân biệt hoa thường và thứ tự từ', () => {
  assert.deepEqual(
    filterExpenses(expenses, '  DA   an  ', '').map((e) => e.id),
    ['dinner', 'breakfast'],
  );
  assert.deepEqual(
    filterExpenses(expenses, 'ĐI TAXI', '').map((e) => e.id),
    ['ride'],
  );
  assert.deepEqual(
    filterExpenses(expenses, 'a\u0306n to\u0302\u0301i', '').map((e) => e.id),
    ['dinner'],
  );
});

test('kết hợp người trả với mô tả, tính tổng đúng các khoản đang hiển thị', () => {
  const visible = filterExpenses(expenses, 'da lat', 'b');
  assert.deepEqual(
    visible.map((e) => e.id),
    ['breakfast'],
  );
  assert.equal(totalExpenses(visible), 90_000);
  assert.equal(totalExpenses(filterExpenses(expenses, '', 'a')), 300_001);
  assert.equal(totalExpenses(expenses), 540_001);
});

test('xóa bộ lọc giữ nguyên thứ tự và dữ liệu nguồn; kết quả rỗng có tổng bằng không', () => {
  const original = structuredClone(expenses);
  assert.deepEqual(filterExpenses(expenses, '  ', ''), expenses);
  assert.deepEqual(filterExpenses(expenses, 'khách sạn', ''), []);
  assert.deepEqual(filterExpenses(expenses, '', 'removed'), []);
  assert.equal(totalExpenses([]), 0);
  assert.deepEqual(expenses, original);
});

test('CSV giữ tiếng Việt, dấu phẩy, dấu nháy và xuống dòng; số tiền vẫn là số đồng', () => {
  const csv = expensesCsv(
    [
      {
        description: 'Ăn tối, "cả nhóm"\nĐà Lạt',
        payerId: 'a',
        amountVnd: 300001,
        spentOn: '2026-12-09',
        shares: [{ memberId: 'a', shareVnd: 300001 }],
      },
    ],
    [{ id: 'a', displayName: 'An' }],
  );
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.ok(csv.includes('"Ăn tối, ""cả nhóm""\nĐà Lạt"'));
  assert.ok(csv.includes('"300001"'));
  assert.ok(csv.includes('"An: 300001"'));
  assert.ok(csv.endsWith('\r\n'));
});

test('CSV không cho mô tả hay tên bắt đầu bằng công thức được thực thi', () => {
  for (const text of ['=1+1', '+SUM(1,2)', '-1+2', '@SUM(1,2)', ' \t=1+1']) {
    const csv = expensesCsv(
      [
        {
          description: text,
          payerId: 'a',
          amountVnd: 10,
          spentOn: '2026-12-09',
          shares: [{ memberId: 'a', shareVnd: 10 }],
        },
      ],
      [{ id: 'a', displayName: text }],
    );
    assert.ok(csv.includes('"\'' + text));
    assert.equal(csv.includes('"' + text + '"'), false);
  }
});

test('CSV chỉ xuất đúng danh sách đã lọc', () => {
  const data = expenses.map((e) => ({ ...e, spentOn: '2026-12-09', shares: [] }));
  const csv = expensesCsv(filterExpenses(data, 'taxi', 'b'), [{ id: 'b', displayName: 'Bình' }]);
  assert.ok(csv.includes('Đi taxi'));
  assert.equal(csv.includes('Ăn tối'), false);
  assert.equal(csv.includes('Ăn sáng'), false);
});

test('xem trước chia đều dùng thứ tự vào nhóm và đồng dư đúng với server', () => {
  const result = expenseSplitPreview('100000', ['c', 'a', 'b'], ['a', 'b', 'c'], 'EQUAL', {});
  assert.equal(result.valid, true);
  assert.deepEqual(result.shares, [
    { memberId: 'a', shareVnd: 33334 },
    { memberId: 'b', shareVnd: 33333 },
    { memberId: 'c', shareVnd: 33333 },
  ]);
});

test('xem trước chia riêng nêu tổng thiếu/thừa và chặn số chưa nhập hay người không hợp lệ', () => {
  const preview = (amounts: Record<string, string>) =>
    expenseSplitPreview('100000', ['a', 'b'], ['a', 'b'], 'CUSTOM', amounts);
  assert.equal(preview({ a: '60000', b: '30000' }).differenceVnd, 10000);
  assert.equal(preview({ a: '60000', b: '50000' }).differenceVnd, -10000);
  assert.equal(preview({ a: '100000', b: '0' }).valid, true);
  for (const value of ['', '-1', '0.5', '1000000001'])
    assert.equal(preview({ a: '100000', b: value }).valid, false);
  assert.equal(expenseSplitPreview('', ['a'], ['a'], 'EQUAL', {}).valid, false);
  assert.equal(expenseSplitPreview('100', ['other'], ['a'], 'EQUAL', {}).valid, false);
});
