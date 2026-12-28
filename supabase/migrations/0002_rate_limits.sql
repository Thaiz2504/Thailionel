-- Bộ đếm giới hạn tần suất dùng chung giữa các tiến trình (bộ nhớ serverless không dùng chung). Khóa đã băm, không lưu IP hay email thô.
create table rate_limits (
  bucket_hash text not null,
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (bucket_hash, window_start)
);
create index rate_limits_window on rate_limits (window_start);
alter table rate_limits enable row level security;
