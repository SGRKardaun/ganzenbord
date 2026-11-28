-- Ganzenbord: eigen schema dat NIET via de API zichtbaar is.
-- Alle toegang loopt via de gz_* functies hieronder, die de gezinscode controleren.

create schema if not exists ganzenbord;
revoke all on schema ganzenbord from public, anon, authenticated;

create table if not exists ganzenbord.gezin (
  id           int primary key default 1 check (id = 1),
  sleutel_hash text not null,
  gemaakt      timestamptz not null default now()
);

create table if not exists ganzenbord.profielen (
  id            uuid primary key default gen_random_uuid(),
  naam          text not null check (char_length(naam) between 1 and 24),
  foto          text check (foto is null or char_length(foto) < 300000),
  gespeeld      int not null default 0,
  gewonnen      int not null default 0,
  verloren      int not null default 0,
  worpen        int not null default 0,
  max_worpen    int not null default 0,
  stappen       int not null default 0,
  ganzen        int not null default 0,
  keer_dood     int not null default 0,
  keer_vast     int not null default 0,
  keer_herberg  int not null default 0,
  keer_geruild  int not null default 0,
  keer_nogmaals int not null default 0,
  snelste_winst int,
  gemaakt       timestamptz not null default now(),
  bijgewerkt    timestamptz not null default now()
);

create table if not exists ganzenbord.spellen (
  id        uuid primary key,
  bord      text not null,
  modus     text not null,
  gestart   timestamptz,
  geeindigd timestamptz not null default now(),
  winnaar   uuid references ganzenbord.profielen(id) on delete set null,
  resultaat jsonb not null
);

alter table ganzenbord.gezin     enable row level security;
alter table ganzenbord.profielen enable row level security;
alter table ganzenbord.spellen   enable row level security;

-- ---------- hulpfuncties ----------
create or replace function ganzenbord.hash(p text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to('ganzenbord:' || coalesce(p, ''), 'UTF8')), 'hex');
$$;

create or replace function ganzenbord.eis(p_sleutel text) returns void
language plpgsql stable set search_path = '' as $$
begin
  if not exists (select 1 from ganzenbord.gezin where sleutel_hash = ganzenbord.hash(p_sleutel)) then
    raise exception 'Geen toegang' using errcode = '28000';
  end if;
end $$;

-- ---------- publieke API ----------
create or replace function public.gz_status(p_sleutel text) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when not exists (select 1 from ganzenbord.gezin) then 'nieuw'
    when exists (select 1 from ganzenbord.gezin where sleutel_hash = ganzenbord.hash(p_sleutel)) then 'ok'
    else 'fout' end;
$$;

create or replace function public.gz_instellen(p_sleutel text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if char_length(coalesce(p_sleutel, '')) < 8 then
    raise exception 'De gezinscode moet minstens 8 tekens hebben';
  end if;
  insert into ganzenbord.gezin (id, sleutel_hash) values (1, ganzenbord.hash(p_sleutel))
  on conflict (id) do nothing;
  return found;
end $$;

create or replace function public.gz_profielen(p_sleutel text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ganzenbord.eis(p_sleutel);
  return coalesce((select jsonb_agg(to_jsonb(p) - 'gemaakt' - 'bijgewerkt' order by p.naam)
                   from ganzenbord.profielen p), '[]'::jsonb);
end $$;

create or replace function public.gz_bewaar_profiel(p_sleutel text, p_id uuid, p_naam text, p_foto text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r ganzenbord.profielen;
begin
  perform ganzenbord.eis(p_sleutel);
  if p_id is null then
    insert into ganzenbord.profielen (naam, foto) values (trim(p_naam), nullif(p_foto, ''))
    returning * into r;
  else
    update ganzenbord.profielen
       set naam = trim(p_naam),
           foto = case when p_foto is null then foto when p_foto = '' then null else p_foto end,
           bijgewerkt = now()
     where id = p_id
    returning * into r;
    if r.id is null then raise exception 'Profiel bestaat niet'; end if;
  end if;
  return to_jsonb(r) - 'gemaakt' - 'bijgewerkt';
end $$;

create or replace function public.gz_spel_klaar(p_sleutel text, p_spel jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare s jsonb; st jsonb; won boolean; winnaar uuid;
begin
  perform ganzenbord.eis(p_sleutel);
  winnaar := nullif(p_spel->>'winnaar', '')::uuid;
  insert into ganzenbord.spellen (id, bord, modus, gestart, winnaar, resultaat)
  values ((p_spel->>'id')::uuid, p_spel->>'bord', p_spel->>'modus',
          to_timestamp((p_spel->>'gestart')::bigint / 1000.0),
          (select id from ganzenbord.profielen where id = winnaar), p_spel)
  on conflict (id) do nothing;
  if not found then return false; end if;  -- al eerder verwerkt

  for s in select * from jsonb_array_elements(p_spel->'spelers') loop
    st := s->'stats';
    won := (s->>'id')::uuid = winnaar;
    update ganzenbord.profielen set
      gespeeld      = gespeeld + 1,
      gewonnen      = gewonnen + won::int,
      verloren      = verloren + (not won)::int,
      worpen        = worpen + (st->>'worpen')::int,
      max_worpen    = max_worpen + (st->>'maxWorpen')::int,
      stappen       = stappen + (st->>'stappen')::int,
      ganzen        = ganzen + (st->>'ganzen')::int,
      keer_dood     = keer_dood + (st->>'dood')::int,
      keer_vast     = keer_vast + (st->>'vast')::int,
      keer_herberg  = keer_herberg + (st->>'herberg')::int,
      keer_geruild  = keer_geruild + (st->>'geruild')::int,
      keer_nogmaals = keer_nogmaals + (st->>'nogmaals')::int,
      snelste_winst = case when won then least(coalesce(snelste_winst, 9999), (st->>'worpen')::int) else snelste_winst end,
      bijgewerkt    = now()
    where id = (s->>'id')::uuid;
  end loop;
  return true;
end $$;

revoke all on function public.gz_status(text), public.gz_instellen(text), public.gz_profielen(text),
  public.gz_bewaar_profiel(text, uuid, text, text), public.gz_spel_klaar(text, jsonb) from public;
grant execute on function public.gz_status(text), public.gz_instellen(text), public.gz_profielen(text),
  public.gz_bewaar_profiel(text, uuid, text, text), public.gz_spel_klaar(text, jsonb) to anon, authenticated;
