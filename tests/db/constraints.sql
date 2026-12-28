-- Mỗi khối phải ném lỗi đúng như thiết kế; nếu không ném, bài kiểm tra thất bại.
\set ON_ERROR_STOP on
create or replace function expect_fail(label text, stmt text) returns void language plpgsql as $$
begin
  begin execute stmt; exception when others then return; end;
  raise exception 'KHÔNG BỊ CHẶN: %', label;
end $$;

insert into trips (id, name, window_start, window_end, invite_token_hash) values
  ('11111111-1111-1111-1111-111111111111','Đà Lạt','2026-12-10','2026-12-12','h1');
insert into members (id, trip_id, display_name, name_key, is_organizer) values
  ('aaaaaaaa-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111','An','an',true),
  ('aaaaaaaa-0000-0000-0000-000000000002','11111111-1111-1111-1111-111111111111','Bình','binh',false);

select expect_fail('khung 91 ngày', $$insert into trips (name, window_start, window_end, invite_token_hash) values ('x','2026-12-01','2027-03-01','h2')$$);
select expect_fail('khung ngược', $$insert into trips (name, window_start, window_end, invite_token_hash) values ('x','2026-12-02','2026-12-01','h3')$$);
insert into trips (name, window_start, window_end, invite_token_hash) values ('90 ngày','2026-12-01','2027-02-28','h4');
select expect_fail('trùng hash link', $$insert into trips (name, window_start, window_end, invite_token_hash) values ('x','2026-12-01','2026-12-02','h1')$$);
select expect_fail('tên kèo rỗng', $$insert into trips (name, window_start, window_end, invite_token_hash) values ('','2026-12-01','2026-12-02','h5')$$);
select expect_fail('trạng thái lạ', $$update trips set status='OPEN' where id='11111111-1111-1111-1111-111111111111'$$);
select expect_fail('FINALIZED thiếu phương án', $$update trips set status='FINALIZED' where id='11111111-1111-1111-1111-111111111111'$$);

select expect_fail('trùng tên (BR-02)', $$insert into members (trip_id, display_name, name_key) values ('11111111-1111-1111-1111-111111111111','Bình','binh')$$);
select expect_fail('hai người tổ chức (BR-01)', $$insert into members (trip_id, display_name, name_key, is_organizer) values ('11111111-1111-1111-1111-111111111111','C','c',true)$$);
select expect_fail('ngân sách 0', $$update members set budget_vnd=0 where id='aaaaaaaa-0000-0000-0000-000000000002'$$);
select expect_fail('ngân sách quá lớn', $$update members set budget_vnd=1000000001 where id='aaaaaaaa-0000-0000-0000-000000000002'$$);
update members set removed_at=now() where id='aaaaaaaa-0000-0000-0000-000000000002';
insert into members (trip_id, display_name, name_key) values ('11111111-1111-1111-1111-111111111111','Bình','binh'); -- tên được dùng lại sau khi bị gỡ

insert into poll_options (id, trip_id, position, title, destination, start_date, end_date, est_cost_vnd) values
  ('bbbbbbbb-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111',1,'A','Đà Lạt','2026-12-10','2026-12-12',1000000);
select expect_fail('vị trí 4', $$insert into poll_options (trip_id, position, title, destination, start_date, end_date, est_cost_vnd) values ('11111111-1111-1111-1111-111111111111',4,'D','x','2026-12-10','2026-12-12',0)$$);
select expect_fail('trùng vị trí', $$insert into poll_options (trip_id, position, title, destination, start_date, end_date, est_cost_vnd) values ('11111111-1111-1111-1111-111111111111',1,'D','x','2026-12-10','2026-12-12',0)$$);
select expect_fail('ngày ngược', $$insert into poll_options (trip_id, position, title, destination, start_date, end_date, est_cost_vnd) values ('11111111-1111-1111-1111-111111111111',2,'D','x','2026-12-12','2026-12-10',0)$$);

select expect_fail('thành viên khác kèo trả tiền', $$
  insert into trips (id, name, window_start, window_end, invite_token_hash) values ('22222222-2222-2222-2222-222222222222','Kèo 2','2026-12-01','2026-12-02','h6');
  insert into expenses (trip_id, payer_member_id, amount_vnd, description, spent_on, created_by_member_id)
  values ('22222222-2222-2222-2222-222222222222','aaaaaaaa-0000-0000-0000-000000000001',1000,'x','2026-12-01','aaaaaaaa-0000-0000-0000-000000000001')$$);
select expect_fail('khoản chi 0 đồng', $$insert into expenses (trip_id, payer_member_id, amount_vnd, description, spent_on, created_by_member_id) values ('11111111-1111-1111-1111-111111111111','aaaaaaaa-0000-0000-0000-000000000001',0,'x','2026-12-01','aaaaaaaa-0000-0000-0000-000000000001')$$);
insert into expenses (id, trip_id, payer_member_id, amount_vnd, description, spent_on, created_by_member_id)
  values ('cccccccc-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111','aaaaaaaa-0000-0000-0000-000000000001',100000,'Cơm','2026-12-10','aaaaaaaa-0000-0000-0000-000000000001');
select expect_fail('phần chia âm', $$insert into expense_shares values ('cccccccc-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001',-1)$$);

select expect_fail('trả cho chính mình', $$insert into settlements (trip_id, from_member_id, to_member_id, amount_vnd) values ('11111111-1111-1111-1111-111111111111','aaaaaaaa-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001',1000)$$);
select expect_fail('trả 0 đồng', $$insert into settlements (trip_id, from_member_id, to_member_id, amount_vnd) values ('11111111-1111-1111-1111-111111111111','aaaaaaaa-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000002',0)$$);
select expect_fail('trạng thái trả tiền lạ', $$insert into settlements (trip_id, from_member_id, to_member_id, amount_vnd, status) values ('11111111-1111-1111-1111-111111111111','aaaaaaaa-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000002',1000,'DONE')$$);

insert into recovery_links (member_id, token_hash, created_by_member_id, expires_at) values ('aaaaaaaa-0000-0000-0000-000000000001','r1','aaaaaaaa-0000-0000-0000-000000000001',now()+interval '7 days');
select expect_fail('hai link khôi phục còn sống (BR-07)', $$insert into recovery_links (member_id, token_hash, created_by_member_id, expires_at) values ('aaaaaaaa-0000-0000-0000-000000000001','r2','aaaaaaaa-0000-0000-0000-000000000001',now()+interval '7 days')$$);
update recovery_links set revoked_at=now() where token_hash='r1';
insert into recovery_links (member_id, token_hash, created_by_member_id, expires_at) values ('aaaaaaaa-0000-0000-0000-000000000001','r3','aaaaaaaa-0000-0000-0000-000000000001',now()+interval '7 days');

insert into audit_logs (trip_id, action, entity_type, meta) values ('11111111-1111-1111-1111-111111111111','TEST','trip','{"name":"An"}');
update audit_logs set meta='{}'::jsonb;                                    -- BR-26 được làm sạch meta
select expect_fail('sửa action của nhật ký', $$update audit_logs set action='X'$$);
select expect_fail('xóa nhật ký', $$delete from audit_logs$$);

insert into idempotency_keys values ('create:u1','k1','hash',null,null,201,'{}',now()+interval '24 hours');
select expect_fail('trùng khóa idempotency', $$insert into idempotency_keys values ('create:u1','k1','hash2',null,null,201,'{}',now()+interval '24 hours')$$);

select expect_fail('tài khoản bị xóa ghi hai lần', $$insert into account_deletions (user_id) values ('99999999-0000-0000-0000-000000000001'),('99999999-0000-0000-0000-000000000001')$$);

-- RLS bật ở mọi bảng
do $$ declare n int; begin
  select count(*) into n from pg_tables t join pg_class c on c.relname=t.tablename
  where t.schemaname='public' and t.tablename not like 'pg_%' and not c.relrowsecurity;
  if n > 0 then raise exception 'có % bảng chưa bật RLS', n; end if;
end $$;
select 'DB OK' as ket_qua;
