-- Apply in a maintenance window on populated databases. No changes to rows or RLS.
create index if not exists trips_organizer_created
  on trips (organizer_user_id, created_at desc);
create index if not exists audit_trip_recent
  on audit_logs (trip_id, created_at desc, id desc);
