begin;
set local lock_timeout = '5s';
alter table applepai_ops.media
  drop constraint if exists media_folder_check,
  add constraint media_folder_check
    check (folder in ('visits','quotes','projects','expenses','payouts'));
commit;
