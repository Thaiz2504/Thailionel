-- Dọn dữ liệu hết hạn. Gọi định kỳ (ví dụ mỗi giờ bằng pg_cron của Supabase, xem README).
-- KHÔNG đụng audit_logs (chỉ thêm) và không đụng dữ liệu nghiệp vụ (kèo, thành viên, sổ cái).
-- Giữ thêm 7 ngày sau khi hết hạn để còn dò lỗi; rate_limits chỉ cần giữ 1 ngày.
create function purge_expired(p_now timestamptz default now())
returns table(table_name text, rows_deleted bigint)
language plpgsql as $$
declare n bigint;
begin
  delete from idempotency_keys where expires_at < p_now - interval '7 days';
  get diagnostics n = row_count; table_name := 'idempotency_keys'; rows_deleted := n; return next;

  delete from rate_limits where window_start < p_now - interval '1 day';
  get diagnostics n = row_count; table_name := 'rate_limits'; rows_deleted := n; return next;

  delete from member_sessions
   where expires_at < p_now - interval '7 days' or revoked_at < p_now - interval '7 days';
  get diagnostics n = row_count; table_name := 'member_sessions'; rows_deleted := n; return next;

  delete from recovery_links
   where expires_at < p_now - interval '7 days' or used_at < p_now - interval '7 days' or revoked_at < p_now - interval '7 days';
  get diagnostics n = row_count; table_name := 'recovery_links'; rows_deleted := n; return next;
end $$;
revoke all on function purge_expired(timestamptz) from public;
