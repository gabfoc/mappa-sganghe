-- Sincronizzazione giornaliera con la lista di Google Maps.
-- Da eseguire UNA volta nel SQL Editor, dopo 002. Chi parte da zero usa solo schema.sql.
-- Il risultato è il valore di CRON_SECRET da inserire su Vercel: è un segreto.

begin;

-- Quando la sganga è arrivata sul sito. Per quelle importate created_at è invece
-- il momento in cui il pin è stato aggiunto su Google Maps.
alter table public.sganghe add column added_at timestamptz;
update public.sganghe set added_at = created_at;
alter table public.sganghe alter column added_at set default now(), alter column added_at set not null;

-- Pin importati ed eliminati dal sito: non devono tornare alla sincronizzazione successiva.
create table public.removed_imports (import_key text primary key);
alter table public.removed_imports enable row level security;
revoke all on public.removed_imports from anon, authenticated;

create function public.remember_removed_import() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.removed_imports values (old.import_key) on conflict do nothing;
  return old;
end $$;
create trigger remember_removed_import after delete on public.sganghe
  for each row when (old.import_key is not null) execute function public.remember_removed_import();

create function public.skip_removed_import() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.removed_imports where import_key = new.import_key) then
    return null;
  end if;
  return new;
end $$;
create trigger skip_removed_import before insert on public.sganghe
  for each row when (new.import_key is not null) execute function public.skip_removed_import();

-- sync_secret autorizza la sincronizzazione giornaliera (su Vercel si chiama CRON_SECRET).
-- I pin fino a sync_since sono già stati importati: se mancano, li ha eliminati qualcuno.
alter table public.settings
  add column sync_secret text not null
    default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  add column sync_since timestamptz;
update public.settings set sync_since =
  (select max(created_at) from public.sganghe where import_key is not null);

-- Riceve i pin letti dalla lista, aggiunge i nuovi e restituisce quanto serve per la notifica.
create function public.sync_imported(p_secret text, p_rows jsonb) returns json
language plpgsql security definer set search_path = ''
as $$
declare
  added json;
begin
  if not exists (select 1 from public.settings where sync_secret = p_secret) then
    raise exception 'invalid_secret';
  end if;
  with fresh as (
    insert into public.sganghe
      (user_id, import_key, author_name, place, lat, lng, rating, notes, visited_on, created_at)
    select
      -- Prima per ID Google, che resta uguale anche se la persona cambia nome.
      coalesce(
        (select x.user_id from public.sganghe x
          where x.user_id is not null
            and split_part(x.import_key, '|', 1) = split_part(r.import_key, '|', 1) limit 1),
        (select p.id from public.profiles p where p.claimed_author = r.author_name)),
      r.import_key, r.author_name, r.place, r.lat, r.lng, r.rating, r.notes, r.visited_on, r.created_at
    from jsonb_to_recordset(p_rows) as r (
      import_key text, author_name text, place text, lat double precision, lng double precision,
      rating numeric, notes text, visited_on date, created_at timestamptz)
    where r.import_key is not null
      and r.created_at > coalesce((select sync_since from public.settings), '-infinity')
    on conflict (import_key) do nothing
    returning id, user_id, author_name, place, rating
  )
  select coalesce(json_agg(json_build_object(
    'id', f.id, 'user_id', f.user_id, 'author', coalesce(p.username, f.author_name),
    'place', f.place, 'rating', f.rating)), '[]') into added
  from fresh f left join public.profiles p on p.id = f.user_id;

  return json_build_object('added', added, 'targets', (
    select coalesce(json_agg(json_build_object(
      'user_id', user_id, 'endpoint', endpoint,
      'keys', json_build_object('p256dh', p256dh, 'auth', auth))), '[]')
    from public.push_subscriptions));
end $$;

revoke execute on function public.remember_removed_import(), public.skip_removed_import() from public, anon, authenticated;
-- Chiamata dal server del sito senza un account: a proteggerla è p_secret.
revoke execute on function public.sync_imported(text, jsonb) from public, authenticated;
grant execute on function public.sync_imported(text, jsonb) to anon;

commit;

select sync_secret as cron_secret from public.settings;
