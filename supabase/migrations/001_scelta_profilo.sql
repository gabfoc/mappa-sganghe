-- Per i database creati prima della scelta del profilo Google Maps.
-- Da eseguire UNA volta nel SQL Editor. Chi parte da zero usa solo schema.sql.

begin;

alter table public.profiles
  add column claimed_author text unique,
  add column import_answered boolean not null default false;

-- Chi ha già ricevuto i propri posti con assign_imported non deve scegliere di nuovo.
update public.profiles p set claimed_author = s.author_name, import_answered = true
from (
  select distinct on (user_id) user_id, author_name from public.sganghe
  where user_id is not null and author_name is not null
    and author_name in (
      select author_name from public.sganghe where user_id is not null
      group by author_name having count(distinct user_id) = 1)
  order by user_id, author_name
) s
where s.user_id = p.id;

drop function public.assign_imported(text, text);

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

revoke execute on function public.claim_imported(text) from public, anon;
grant execute on function public.claim_imported(text) to authenticated;
revoke execute on function public.release_imported(text) from public, anon, authenticated;

commit;

select username, claimed_author as profilo_maps from public.profiles order by created_at;
