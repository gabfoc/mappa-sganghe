-- Notifiche e riepilogo delle novità, per i database creati prima di questa funzione.
-- Da eseguire UNA volta nel SQL Editor, dopo 001. Chi parte da zero usa solo schema.sql.

begin;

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

commit;

select 'Aggiornamento riuscito' as esito;
