-- Ranking tra amici: archivio dei risultati.
-- Si incolla una volta nell'editor SQL di Supabase, o di qualsiasi PostgreSQL 14+ con PostgREST.
-- Le tabelle stanno nello schema "ranking", che l'API non espone: dal sito si passa solo dalle funzioni qui sotto.
-- Si puo' rieseguire senza perdere dati.

create schema if not exists ranking;
revoke all on schema ranking from public;

create table if not exists ranking.voci (
  tipo text not null check (tipo in ('players','matches','tournaments','config')),
  id text not null,
  dati jsonb not null check (jsonb_typeof(dati) = 'object' and length(dati::text) < 20000),
  autore text,
  creato timestamptz not null default clock_timestamp(),
  primary key (tipo, id)
);
create table if not exists ranking.accessi (
  id text primary key default gen_random_uuid()::text,
  nome text not null unique check (length(nome) between 1 and 40),
  impronta text not null unique,          -- il codice non viene mai salvato, solo la sua impronta
  admin boolean not null default false,
  creato timestamptz not null default now()
);
create table if not exists ranking.storico ( -- cosa c'era prima di ogni modifica, per rimediare agli errori
  n bigint generated always as identity primary key,
  quando timestamptz not null default now(),
  autore text, azione text, tipo text, voce text, prima jsonb
);

create or replace function ranking.impronta(p_codice text) returns text language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(regexp_replace(lower(coalesce(p_codice,'')), '[^0-9a-f]', '', 'g'), 'UTF8')), 'hex')
$$;

create or replace function ranking.chi(p_codice text, p_admin boolean default false) returns ranking.accessi
language plpgsql stable set search_path = '' as $$
declare a ranking.accessi;
begin
  select * into a from ranking.accessi where impronta = ranking.impronta(p_codice);
  if not found then raise exception 'codice_non_valido'; end if;
  if p_admin and not a.admin then raise exception 'solo_organizzatore'; end if;
  return a;
end $$;

create or replace function ranking.nuovo_codice(p_nome text, p_admin boolean) returns text
language plpgsql set search_path = '' as $$
declare c text := substr(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 17, 16);
begin
  if length(trim(coalesce(p_nome,''))) not between 1 and 40 then raise exception 'nome_non_valido'; end if;
  c := substr(md5(c || gen_random_uuid()::text), 1, 16);
  insert into ranking.accessi (nome, impronta, admin) values (trim(p_nome), ranking.impronta(c), p_admin)
    on conflict (nome) do update set impronta = excluded.impronta;   -- stesso nome: il codice vecchio smette di valere
  return regexp_replace(c, '(.{4})(.{4})(.{4})(.{4})', '\1-\2-\3-\4');
end $$;

-- ---------- funzioni chiamate dal sito ----------
create or replace function public.leggi() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'players', coalesce(jsonb_agg(v order by at, id) filter (where tipo = 'players'), '[]'),
    'matches', coalesce(jsonb_agg(v order by at, id) filter (where tipo = 'matches'), '[]'),
    'tournaments', coalesce(jsonb_agg(v order by at, id) filter (where tipo = 'tournaments'), '[]'),
    'config', coalesce((select dati from ranking.voci where tipo = 'config' and id = 'rules'), '{}'))
  from (select tipo, id, a.at, dati || jsonb_build_object('id', id, 'by', autore, 'at', a.at) v
        from ranking.voci, lateral (select floor(extract(epoch from creato) * 1000)::bigint at) a) x
$$;

create or replace function public.entra(p_codice text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare a ranking.accessi := ranking.chi(p_codice);
begin return jsonb_build_object('nome', a.nome, 'admin', a.admin); end $$;

create or replace function public.salva(p_codice text, p_tipo text, p_id text, p_dati jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare a ranking.accessi := ranking.chi(p_codice, p_tipo = 'config'); v_id text := p_id; k text; val jsonb; vecchio jsonb;
begin
  perform pg_advisory_xact_lock(7301);
  if p_dati is null or jsonb_typeof(p_dati) <> 'object' then raise exception 'dati_non_validi'; end if;
  if p_tipo = 'players' then
    if length(trim(coalesce(p_dati->>'name',''))) not between 1 and 40 then raise exception 'dati_non_validi'; end if;
    if exists (select 1 from ranking.voci where tipo='players' and id is distinct from p_id and lower(dati->>'name') = lower(trim(p_dati->>'name'))) then raise exception 'nome_gia_usato'; end if;
    p_dati := jsonb_build_object('name', trim(p_dati->>'name'), 'seed', (p_dati->>'seed')::int);
  elsif p_tipo = 'matches' then
    if (p_dati->>'date')::date > current_date + 1 or p_dati->>'date' !~ '^\d{4}-\d\d-\d\d$' or p_dati->>'date' is null
       or p_dati->>'win' = p_dati->>'lose' or jsonb_typeof(p_dati->'sets') is distinct from 'array' or jsonb_array_length(p_dati->'sets') > 3
       or (select count(*) from ranking.voci where tipo='players' and id in (p_dati->>'win', p_dati->>'lose')) <> 2
    then raise exception 'dati_non_validi'; end if;
    p_dati := jsonb_build_object('date', p_dati->>'date', 'win', p_dati->>'win', 'lose', p_dati->>'lose', 'sets',
      coalesce((select jsonb_agg(jsonb_build_array((s->>0)::int, (s->>1)::int) order by n) from jsonb_array_elements(p_dati->'sets') with ordinality t(s,n)), '[]'));
  elsif p_tipo = 'tournaments' then
    if length(trim(coalesce(p_dati->>'name',''))) not between 1 and 60 or p_dati->>'date' is null or p_dati->>'date' !~ '^\d{4}-\d\d-\d\d$'
       or (p_dati->>'date')::date > current_date + 1 or jsonb_typeof(p_dati->'results') is distinct from 'object' then raise exception 'dati_non_validi'; end if;
    for k, val in select * from jsonb_each(p_dati->'results') loop
      if jsonb_typeof(val) <> 'number' or val::text !~ '^[1-9]\d?$' or not exists (select 1 from ranking.voci where tipo='players' and id = k) then raise exception 'dati_non_validi'; end if;
    end loop;
    p_dati := jsonb_build_object('name', trim(p_dati->>'name'), 'date', p_dati->>'date', 'cat', least(greatest(coalesce((p_dati->>'cat')::int, -1), -1), 2), 'results', p_dati->'results');
  elsif p_tipo = 'config' then v_id := 'rules';
  else raise exception 'dati_non_validi'; end if;
  if v_id is null then v_id := gen_random_uuid()::text;
  elsif p_tipo <> 'config' and not exists (select 1 from ranking.voci where tipo = p_tipo and id = v_id) then raise exception 'non_trovato'; end if;
  select dati into vecchio from ranking.voci where tipo = p_tipo and id = v_id;
  insert into ranking.storico (autore, azione, tipo, voce, prima) values (a.nome, case when vecchio is null then 'nuovo' else 'modifica' end, p_tipo, v_id, vecchio);
  insert into ranking.voci (tipo, id, dati, autore) values (p_tipo, v_id, p_dati, a.nome)
    on conflict (tipo, id) do update set dati = excluded.dati, autore = excluded.autore;
  return v_id;
end $$;

create or replace function public.elimina(p_codice text, p_tipo text, p_id text) returns void
language plpgsql security definer set search_path = '' as $$
declare a ranking.accessi := ranking.chi(p_codice, p_tipo = 'config'); vecchio jsonb;
begin
  perform pg_advisory_xact_lock(7301);
  if p_tipo = 'players' and exists (select 1 from ranking.voci where (tipo='matches' and p_id in (dati->>'win', dati->>'lose')) or (tipo='tournaments' and dati->'results' ? p_id))
    then raise exception 'giocatore_con_risultati'; end if;
  delete from ranking.voci where tipo = p_tipo and id = p_id returning dati into vecchio;
  if vecchio is not null then insert into ranking.storico (autore, azione, tipo, voce, prima) values (a.nome, 'elimina', p_tipo, p_id, vecchio); end if;
end $$;

create or replace function public.ricomincia(p_codice text, p_nomi text[], p_alla_pari boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare a ranking.accessi := ranking.chi(p_codice, true); i int;
begin
  perform pg_advisory_xact_lock(7301);
  if coalesce(array_length(p_nomi, 1), 0) not between 2 and 60 then raise exception 'dati_non_validi'; end if;
  insert into ranking.storico (autore, azione, tipo, voce, prima) select a.nome, 'ricomincia', tipo, id, dati from ranking.voci where tipo <> 'config';
  delete from ranking.voci where tipo <> 'config';
  for i in 1 .. array_length(p_nomi, 1) loop
    perform public.salva(p_codice, 'players', null, jsonb_build_object('name', p_nomi[i], 'seed', case when p_alla_pari then null else i end));
  end loop;
end $$;

create or replace function public.accessi(p_codice text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform ranking.chi(p_codice, true);
  return (select jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'admin', admin) order by admin desc, nome) from ranking.accessi);
end $$;

create or replace function public.crea_accesso(p_codice text, p_nome text) returns text language plpgsql security definer set search_path = '' as $$
begin
  perform ranking.chi(p_codice, true);
  if exists (select 1 from ranking.accessi where nome = trim(p_nome) and admin) then raise exception 'nome_gia_usato'; end if;
  return ranking.nuovo_codice(p_nome, false);
end $$;

create or replace function public.togli_accesso(p_codice text, p_id text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform ranking.chi(p_codice, true);
  delete from ranking.accessi where id = p_id and not admin;
end $$;

-- ---------- permessi ----------
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
end $$;
revoke all on all tables in schema ranking from public;
revoke execute on all functions in schema ranking from public;
revoke execute on function public.leggi(), public.entra(text), public.salva(text,text,text,jsonb), public.elimina(text,text,text),
  public.ricomincia(text,text[],boolean), public.accessi(text), public.crea_accesso(text,text), public.togli_accesso(text,text) from public;
grant usage on schema public to anon;
grant execute on function public.leggi(), public.entra(text), public.salva(text,text,text,jsonb), public.elimina(text,text,text),
  public.ricomincia(text,text[],boolean), public.accessi(text), public.crea_accesso(text,text), public.togli_accesso(text,text) to anon;
notify pgrst, 'reload schema';

-- Il tuo codice da organizzatore: compare qui sotto UNA SOLA VOLTA, copialo subito.
select case when exists (select 1 from ranking.accessi where admin) then 'Esiste gia'' un organizzatore: nessun nuovo codice.'
  else ranking.nuovo_codice('Organizzatore', true) end as "codice organizzatore";
