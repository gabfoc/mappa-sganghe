-- Mappa Sganghe: schema del database.
-- Da incollare ed eseguire UNA volta nel SQL Editor di Supabase.
-- L'ultima riga mostra il codice invito da dare agli amici.

begin;

-- Chi ha un profilo fa parte del gruppo. Il profilo si crea solo con join_group().
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null check (username = btrim(username) and char_length(username) between 2 and 24),
  created_at timestamptz not null default now()
);
create unique index profiles_username_key on public.profiles (lower(username));

create table public.sganghe (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  place text not null check (char_length(btrim(place)) between 1 and 120),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  rating smallint not null check (rating between 1 and 5),
  notes text not null default '' check (char_length(notes) <= 2000),
  visited_on date not null default current_date,
  created_at timestamptz not null default now()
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
grant select, insert, update, delete on public.sganghe to authenticated;

revoke execute on function public.is_member() from public, anon;
revoke execute on function public.join_group(text, text) from public, anon;
grant execute on function public.is_member() to authenticated;
grant execute on function public.join_group(text, text) to authenticated;

commit;

select invite_code as codice_invito from public.settings;
