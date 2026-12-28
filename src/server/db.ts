import pg from 'pg';
import type { PoolClient } from 'pg';
import { AppError } from './errors.ts';
import type { Ctx } from './ctx.ts';

pg.types.setTypeParser(1082, (v: string) => v); // DATE giữ nguyên chuỗi YYYY-MM-DD, không đổi múi giờ
pg.types.setTypeParser(20, (v: string) => Number(v)); // bigint: mọi giá trị tiền không quá 1e9 nên an toàn

export type Tx = PoolClient;

// Mỗi thao tác ghi nằm trọn trong một giao dịch (NFR-04).
export async function withTx<T>(
  ctx: Ctx,
  fn: (tx: Tx) => Promise<T>,
  { serializationRetries = 0 } = {},
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const tx = await ctx.pool.connect();
    try {
      await tx.query('begin');
      const out = await fn(tx);
      await tx.query('commit');
      return out;
    } catch (e) {
      await tx.query('rollback').catch(() => {});
      if (attempt >= serializationRetries || (e as { code?: string } | null)?.code !== '40001') throw e;
    } finally {
      tx.release();
    }
  }
}

export const isUniqueViolation = (e: unknown, constraint?: string): boolean =>
  typeof e === 'object' &&
  e !== null &&
  (e as { code?: string }).code === '23505' &&
  (!constraint || (e as { constraint?: string }).constraint === constraint);

export function assertFound<T>(
  row: T | undefined | null,
  code: 'ERR_NOT_FOUND' | 'ERR_LINK_INVALID' = 'ERR_NOT_FOUND',
): T {
  if (row === undefined || row === null) throw new AppError(code);
  return row;
}
