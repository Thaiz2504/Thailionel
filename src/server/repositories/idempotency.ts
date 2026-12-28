import type { Tx } from '../db.ts';

export type KeyRow = {
  request_hash: string;
  member_id: string | null;
  resource_id: string | null;
  response_body: unknown;
  expires_at: Date;
};
export async function getKey(tx: Tx, scope: string, key: string, now: Date): Promise<KeyRow | undefined> {
  const r = (
    await tx.query<KeyRow>(
      'select request_hash, member_id, resource_id, response_body, expires_at from idempotency_keys where scope = $1 and key = $2',
      [scope, key],
    )
  ).rows[0];
  if (r && r.expires_at.getTime() <= now.getTime()) {
    // khóa sống 24 giờ
    await tx.query('delete from idempotency_keys where scope = $1 and key = $2', [scope, key]);
    return undefined;
  }
  return r;
}
export async function putKey(
  tx: Tx,
  p: {
    scope: string;
    key: string;
    requestHash: string;
    memberId: string | null;
    resourceId: string;
    body: unknown;
    now: Date;
  },
): Promise<void> {
  await tx.query(
    'insert into idempotency_keys (scope, key, request_hash, member_id, resource_id, status_code, response_body, expires_at) values ($1,$2,$3,$4,$5,200,$6,$7)',
    [
      p.scope,
      p.key,
      p.requestHash,
      p.memberId,
      p.resourceId,
      JSON.stringify(p.body),
      new Date(p.now.getTime() + 86_400_000),
    ],
  );
}
// BR-24: khôi phục hay gỡ chỉ thu hồi yêu cầu tham gia. Giữ khóa tài chính khi đổi phiên.
export async function deleteJoinKeysOfMember(tx: Tx, tripId: string, memberId: string): Promise<void> {
  await tx.query('delete from idempotency_keys where member_id = $1 and scope = $2', [
    memberId,
    'join:' + tripId,
  ]);
}

// BR-26: ẩn danh xóa cả phản hồi đã lưu của thành viên.
export async function deleteKeysOfMember(tx: Tx, memberId: string): Promise<void> {
  await tx.query('delete from idempotency_keys where member_id = $1', [memberId]);
}
