import type { Tx } from '../db.ts';
import { updates, type TripUpdate } from '../../shared/notifications.ts';

// Only after resolveActor. Never expose the actor, entity, vote or audit metadata.
export async function tripUpdates(tx: Tx, tripId: string, memberId: string): Promise<TripUpdate[]> {
  const result = await tx.query<{ id: string; action: TripUpdate['action']; created_at: Date }>(
    `select a.id::text as id,a.action,a.created_at
 from audit_logs a join members viewer on viewer.trip_id=a.trip_id and viewer.id=$2
 where a.trip_id=$1 and viewer.removed_at is null and viewer.anonymized_at is null
 and a.created_at >= viewer.created_at and a.actor_member_id is distinct from viewer.id
 and (viewer.is_organizer or a.action <> 'BALLOT_SUBMITTED')
 and a.action=any($3::text[])
 order by a.created_at desc,a.id desc limit 30`,
    [tripId, memberId, Object.keys(updates)],
  );
  return result.rows.map((row) => ({
    id: row.id,
    action: row.action,
    createdAt: row.created_at.toISOString(),
  }));
}
// BR-25: cùng giao dịch; meta không chứa token, email hay ngân sách.
export async function audit(
  tx: Tx,
  a: {
    tripId: string | null;
    actorMemberId: string | null;
    action: string;
    entityType: string;
    entityId?: string;
    requestId?: string;
    meta?: Record<string, unknown>;
  },
): Promise<void> {
  await tx.query(
    'insert into audit_logs (trip_id, actor_member_id, action, entity_type, entity_id, request_id, meta) values ($1,$2,$3,$4,$5,$6,$7)',
    [
      a.tripId,
      a.actorMemberId,
      a.action,
      a.entityType,
      a.entityId ?? null,
      a.requestId ?? null,
      JSON.stringify(a.meta ?? {}),
    ],
  );
}

// Chỉ gọi sau khi resolveActor xác nhận người tổ chức của chính kèo.
export async function recentActivity(tx: Tx, tripId: string) {
  const result = await tx.query<{
    id: string;
    action: string;
    created_at: Date;
    display_name: string | null;
  }>(
    `select a.id::text, a.action, a.created_at, m.display_name
       from audit_logs a left join members m on m.id = a.actor_member_id and m.trip_id = a.trip_id
      where a.trip_id = $1 order by a.created_at desc, a.id desc limit 30`,
    [tripId],
  );
  return result.rows.map((row) => ({
    id: row.id,
    action: row.action,
    createdAt: row.created_at.toISOString(),
    actorName: row.display_name ?? 'Hệ thống',
  }));
}
