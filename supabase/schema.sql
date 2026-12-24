-- Mappa Sganghe: schema del database.
-- Da incollare ed eseguire UNA volta nel SQL Editor di Supabase.
-- L'ultima riga mostra il codice invito da dare agli amici.

begin;

-- Chi ha un profilo fa parte del gruppo. Il profilo si crea solo con join_group().
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null check (username = btrim(username) and char_length(username) between 2 and 24),
  -- Quale profilo della lista di Google Maps è il suo, e se ha già risposto alla domanda.
  claimed_author text unique,
  import_answered boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index profiles_username_key on public.profiles (lower(username));

create table public.sganghe (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references public.profiles (id) on delete cascade,
  -- Solo per i posti importati da Google Maps: il nome di chi li aveva aggiunti lì.
  -- Finché user_id è vuoto il sito mostra questo nome.
  author_name text check (char_length(author_name) between 1 and 120),
  -- Permette di ripetere l'importazione senza creare doppioni, anche dopo una modifica.
  import_key text unique,
  place text not null check (char_length(btrim(place)) between 1 and 120),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  -- In decimi, mezzi punti ammessi. Vuoto solo per i posti importati senza voto.
  rating numeric(3, 1) check (rating between 1 and 10 and mod(rating * 2, 1) = 0),
  notes text not null default '' check (char_length(notes) <= 2000),
  visited_on date not null default current_date,
  created_at timestamptz not null default now(),
  check (user_id is not null or author_name is not null),
  check (rating is not null or author_name is not null)
);
create index sganghe_user_id_idx on public.sganghe (user_id);

-- Impostazioni segrete: nessuna policy, quindi illeggibili dal sito.
create table public.settings (
  only_row boolean primary key default true check (only_row),
  invite_code text not null check (char_length(invite_code) >= 6)
);
insert into public.settings (invite_code)
values (substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));

create function public.is_member() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.profiles where id = (select auth.uid())) $$;

create function public.join_group(p_username text, p_code text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if not exists (
    select 1 from public.settings where invite_code = lower(btrim(p_code))
  ) then
    raise exception 'invalid_code';
  end if;
  insert into public.profiles (id, username) values (auth.uid(), btrim(p_username));
end $$;

-- Scelta del proprio profilo di Google Maps dopo l'iscrizione. null = "nessuno di questi".
create function public.claim_imported(p_author text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_member() then
    raise exception 'not_authenticated';
  end if;
  if p_author is null then
    update public.profiles set import_answered = true where id = auth.uid();
    return;
  end if;
  -- Il vincolo unique su claimed_author impedisce che due persone prendano lo stesso profilo.
  update public.profiles set claimed_author = p_author, import_answered = true
    where id = auth.uid() and claimed_author is null;
  if not found then
    raise exception 'already_claimed';
  end if;
  update public.sganghe set user_id = auth.uid() where user_id is null and author_name = p_author;
  if not found then
    raise exception 'not_available';
  end if;
exception when unique_violation then
  raise exception 'not_available';
end $$;

-- Da usare solo nel SQL Editor: annulla la scelta di chi ha sbagliato profilo.
create function public.release_imported(p_username text) returns integer
language plpgsql set search_path = ''
as $$
declare
  target uuid;
  moved integer;
begin
  select id into target from public.profiles where lower(username) = lower(btrim(p_username));
  if target is null then
    raise exception 'Nessun utente si chiama "%"', p_username;
  end if;
  update public.sganghe set user_id = null where user_id = target and author_name is not null;
  get diagnostics moved = row_count;
  update public.profiles set claimed_author = null, import_answered = false where id = target;
  return moved;
end $$;

alter table public.profiles enable row level security;
alter table public.sganghe enable row level security;
alter table public.settings enable row level security;

create policy "il gruppo vede i membri" on public.profiles
  for select to authenticated using ((select public.is_member()));

create policy "il gruppo vede tutte le sganghe" on public.sganghe
  for select to authenticated using ((select public.is_member()));
create policy "ognuno aggiunge le proprie" on public.sganghe
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "ognuno modifica le proprie" on public.sganghe
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "ognuno elimina le proprie" on public.sganghe
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.profiles, public.sganghe, public.settings from anon, authenticated;
grant select on public.profiles to authenticated;
grant select, delete on public.sganghe to authenticated;
-- Autore e data di inserimento li decide il database, non il sito.
grant insert (place, lat, lng, rating, notes, visited_on),
  update (place, lat, lng, rating, notes, visited_on) on public.sganghe to authenticated;

revoke execute on function public.is_member() from public, anon;
revoke execute on function public.join_group(text, text) from public, anon;
revoke execute on function public.claim_imported(text) from public, anon;
grant execute on function public.claim_imported(text) to authenticated;
revoke execute on function public.release_imported(text) from public, anon, authenticated;
grant execute on function public.is_member() to authenticated;
grant execute on function public.join_group(text, text) to authenticated;

-- Ultima visita di ognuno, per il riepilogo delle novità. Nessuna policy:
-- la vede solo il diretto interessato, tramite le funzioni qui sotto.
create table public.member_state (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  last_seen_at timestamptz not null default now()
);

-- Dispositivi che ricevono le notifiche.
create table public.push_subscriptions (
  endpoint text primary key check (endpoint like 'https://%' and char_length(endpoint) <= 2000),
  user_id uuid not null references public.profiles (id) on delete cascade,
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_id_idx on public.push_subscriptions (user_id);

alter table public.member_state enable row level security;
alter table public.push_subscriptions enable row level security;
revoke all on public.member_state, public.push_subscriptions from anon, authenticated;

-- Ogni sganga si notifica una volta sola.
alter table public.sganghe add column notified_at timestamptz;

-- Alla prima visita parte da adesso, così chi si iscrive non riceve tutto l'arretrato.
create function public.last_seen() returns timestamptz
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.member_state (user_id) values (auth.uid()) on conflict do nothing;
  return (select last_seen_at from public.member_state where user_id = auth.uid());
end $$;

create function public.mark_seen(p_until timestamptz) returns void
language sql security definer set search_path = ''
as $$
  update public.member_state set last_seen_at = greatest(last_seen_at, least(p_until, now()))
  where user_id = auth.uid();
$$;

-- Un dispositivo appartiene all'ultimo account che lo ha registrato.
create function public.save_push(p_endpoint text, p_p256dh text, p_auth text) returns void
language sql security definer set search_path = ''
as $$
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
$$;

-- Usata per disattivare le notifiche e per togliere i dispositivi scaduti.
create function public.remove_push(p_endpoint text) returns void
language sql security definer set search_path = ''
as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and public.is_member();
$$;

-- Testo e destinatari della notifica: solo per una sganga propria, appena inserita e mai
-- notificata. Gli indirizzi dei dispositivi sono inutili senza la chiave privata del sito.
create function public.push_job(p_sganga uuid) returns json
language plpgsql security definer set search_path = ''
as $$
declare
  s public.sganghe;
begin
  update public.sganghe set notified_at = now()
  where id = p_sganga and user_id = auth.uid() and notified_at is null
    and created_at > now() - interval '10 minutes'
  returning * into s;
  if not found then
    return null;
  end if;
  return json_build_object(
    'author', (select username from public.profiles where id = s.user_id),
    'place', s.place,
    'rating', s.rating,
    'targets', (
      select coalesce(json_agg(json_build_object(
        'endpoint', endpoint, 'keys', json_build_object('p256dh', p256dh, 'auth', auth))), '[]')
      from public.push_subscriptions where user_id <> s.user_id));
end $$;

revoke execute on function public.last_seen(), public.mark_seen(timestamptz),
  public.save_push(text, text, text), public.remove_push(text), public.push_job(uuid) from public, anon;
grant execute on function public.last_seen(), public.mark_seen(timestamptz),
  public.save_push(text, text, text), public.remove_push(text), public.push_job(uuid) to authenticated;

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

-- cron_secret serve solo per la sincronizzazione con Google Maps (vedi README): è un segreto.
select invite_code as codice_invito, sync_secret as cron_secret from public.settings;
