begin;
create extension if not exists pg_net;
create table if not exists applepai_preview.cleanup_jobs (
  token uuid primary key default gen_random_uuid(),
  expires timestamptz not null default now()+interval '10 minutes'
);
alter table applepai_preview.cleanup_jobs enable row level security;
revoke all on applepai_preview.cleanup_jobs from public,anon,authenticated;
create or replace function applepai_preview.queue_cleanup() returns void
language plpgsql security invoker set search_path='' as $$
declare ticket uuid;
begin
  delete from applepai_preview.cleanup_jobs where expires<=now();
  if exists(select from applepai_preview.sessions where month<to_char((now() at time zone 'Asia/Kolkata')-interval '1 month','YYYY-MM')) then
    insert into applepai_preview.cleanup_jobs default values returning token into ticket;
    perform net.http_post(url:='https://applepai2026.vercel.app/api/preview-cleanup',
      headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||ticket),
      body:='{}'::jsonb, timeout_milliseconds:=30000);
  end if;
end $$;
revoke all on function applepai_preview.queue_cleanup() from public,anon,authenticated;
select cron.schedule('applepai-preview-cleanup','17 * * * *','select applepai_preview.queue_cleanup()');
commit;
