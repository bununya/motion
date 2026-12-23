-- All data is behind authenticated functions. Private tables have no client grants.
create schema if not exists notebook;
revoke all on schema notebook from public, anon, authenticated;
create table if not exists notebook.people (
 id uuid primary key references auth.users on delete cascade,
 first_name text not null check(length(trim(first_name)) between 1 and 64),
 last_name text not null check(length(trim(last_name)) between 1 and 64),
 handle text unique not null check(handle ~ '^[a-z0-9][a-z0-9_.]{2,29}$'),
 prefs jsonb not null default '{}', rev bigint not null default 0
);
create table if not exists notebook.spaces (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references notebook.people on delete cascade,
 name text not null check(length(trim(name)) between 1 and 80),
 pages jsonb not null default '[]' check(jsonb_typeof(pages)='array'),
 rev bigint not null default 0
);
create table if not exists notebook.members (
 space uuid references notebook.spaces on delete cascade,
 person uuid references notebook.people on delete cascade,
 accepted boolean not null default false, primary key(space,person)
);
alter table notebook.spaces add column if not exists icon text default '📚', add column if not exists invite uuid unique;
create or replace function public.notebook(action text, args jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 u uuid := auth.uid(); s uuid := (args->>'space')::uuid; target uuid; result jsonb; own boolean;
begin
 if u is null then raise exception 'Please sign in'; end if;
 if action='profile' then
   insert into notebook.people(id,first_name,last_name,handle)
    values (u,trim(args->>'first'),trim(args->>'last'),lower(args->>'handle'))
    on conflict(id) do update set first_name=excluded.first_name,last_name=excluded.last_name,handle=excluded.handle;
   return 'true';
 end if;
 if action='account' then
   select jsonb_build_object('first',p.first_name,'last',p.last_name,'handle',p.handle,'rev',p.rev,
    'prefs',case when p.rev=(args->>'rev')::bigint then null else p.prefs end,
    'spaces',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'name',a.name,'icon',a.icon,'invite',case when a.owner_id=u then a.invite end,'owner',a.owner_id=u,
      'from',o.handle,'accepted',m.accepted) order by a.name,a.id)
     from notebook.members m join notebook.spaces a on a.id=m.space join notebook.people o on o.id=a.owner_id
     where m.person=u),'[]')) into result from notebook.people p where p.id=u;
   return result;
 end if;
 if action='settings' then
   update notebook.people set prefs=args->'prefs',rev=rev+1 where id=u and rev=(args->>'rev')::bigint returning to_jsonb(rev) into result;
   return result;
 end if;
 if action='create' then
   insert into notebook.spaces(owner_id,name,pages) values (u,trim(args->>'name'),coalesce(args->'pages','[]')) returning id into s;
   insert into notebook.members values(s,u,true);
   return to_jsonb(s);
 end if;
 if action='join' then
   select id into s from notebook.spaces where invite=(args->>'invite')::uuid;
   if s is null then raise exception 'Invalid invitation'; end if;
   insert into notebook.members values(s,u,true) on conflict(space,person) do update set accepted=true;
   return to_jsonb(s);
 end if;
 if action='accept' then
   update notebook.members set accepted=true where person=u and space=s;
   if not found then raise exception 'Invitation unavailable'; end if;
   return 'true';
 end if;
 select owner_id=u into own from notebook.spaces where id=s;
 if action='leave' and not own then
   delete from notebook.members where person=u and space=s;
   return 'true';
 end if;
 if not exists(select 1 from notebook.members where space=s and person=u and accepted) then
   raise exception 'Space access denied';
 end if;
 if action='read' then
   select jsonb_build_object('rev',rev,'pages',case when rev=(args->>'rev')::bigint then null else pages end)
     into result from notebook.spaces where id=s;
   return result;
 elsif action='save' then
   update notebook.spaces set pages=args->'pages',rev=rev+1 where id=s and rev=(args->>'rev')::bigint returning to_jsonb(rev) into result;
   return result;
 elsif action='members' then
   select jsonb_agg(jsonb_build_object('handle',p.handle,'name',p.first_name||' '||p.last_name,'accepted',m.accepted,'me',p.id=u))
     into result from notebook.members m join notebook.people p on m.person=p.id where m.space=s and (own or m.accepted);
   return result;
 end if;
 if not own then raise exception 'Only the space owner can manage access'; end if;
 if action='rename' then
   update notebook.spaces set name=trim(args->>'name'),icon=left(args->>'icon',16) where id=s;
   return 'true';
 elsif action='link' then
   update notebook.spaces set invite=case when (args->>'enabled')::boolean then gen_random_uuid() end where id=s returning to_jsonb(invite) into result;
   return result;
 end if;
 select id into target from notebook.people where handle=lower(args->>'handle');
 if target is null or target=u then raise exception 'Choose another registered username'; end if;
 if action='invite' then
   insert into notebook.members values(s,target,false) on conflict do nothing;
   if not found then raise exception 'Already a member or invited'; end if;
 elsif action='remove' then
   delete from notebook.members where person=target and space=s;
 else raise exception 'Unknown operation';
 end if;
 return 'true';
exception when unique_violation then raise exception 'That username is taken';
end $$;
revoke all on function public.notebook(text,jsonb) from public,anon;
grant execute on function public.notebook(text,jsonb) to authenticated;
