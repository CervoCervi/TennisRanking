-- Ranking tra amici: archivio dei risultati.
-- Si incolla una volta nell'editor SQL di Supabase, o di qualsiasi PostgreSQL 14+ con PostgREST.
-- Le tabelle stanno nello schema "ranking", che l'API non espone: dal sito si passa solo dalle funzioni qui sotto.
-- Si puo' rieseguire senza perdere dati: e' anche il modo di aggiornare un archivio gia' in uso.

create schema if not exists ranking;
revoke all on schema ranking from public;

create table if not exists ranking.voci (
  tipo text not null check (tipo in ('players','matches','tournaments','config')),
  id text not null,
  dati jsonb not null check (jsonb_typeof(dati) = 'object' and length(dati::text) < 100000),
  autore text,
  creato timestamptz not null default clock_timestamp(),
  primary key (tipo, id)
);
alter table ranking.voci drop constraint if exists voci_dati_check;  -- limite alzato con la versione 2
alter table ranking.voci add constraint voci_dati_check check (jsonb_typeof(dati) = 'object' and length(dati::text) < 100000);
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

-- controlla i set: coppie di numeri, quanti se ne vuole fino a 9
create or replace function ranking.set_puliti(p jsonb) returns jsonb language plpgsql immutable set search_path = '' as $$
begin
  if p is null or jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 9 then raise exception 'dati_non_validi'; end if;
  if exists (select 1 from jsonb_array_elements(p) s where s::text !~ '^\[\d{1,2}, \d{1,2}\]$') then raise exception 'dati_non_validi'; end if;
  return p;
end $$;

create or replace function ranking.giocatori_ok(p jsonb) returns boolean language sql stable set search_path = '' as $$
  select count(*) between 3 and 64 and count(*) = count(distinct x) and bool_and(exists (select 1 from ranking.voci where tipo = 'players' and id = x))
  from jsonb_array_elements_text(p) x where x is not null
$$;

-- ---------- funzioni chiamate dal sito ----------
create or replace function public.leggi() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('versione', 2,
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
declare a ranking.accessi := ranking.chi(p_codice, p_tipo = 'config'); v_id text := p_id; k text; val jsonb; vecchio jsonb; m jsonb;
begin
  perform pg_advisory_xact_lock(7301);
  if p_dati is null or jsonb_typeof(p_dati) <> 'object' then raise exception 'dati_non_validi'; end if;
  if p_tipo = 'players' then
    if length(trim(coalesce(p_dati->>'name',''))) not between 1 and 40 then raise exception 'dati_non_validi'; end if;
    if exists (select 1 from ranking.voci where tipo='players' and id is distinct from p_id and lower(dati->>'name') = lower(trim(p_dati->>'name'))) then raise exception 'nome_gia_usato'; end if;
    p_dati := jsonb_build_object('name', trim(p_dati->>'name'), 'seed', (p_dati->>'seed')::int);
  elsif p_tipo = 'matches' then
    if p_dati->>'date' is null or p_dati->>'date' !~ '^\d{4}-\d\d-\d\d$' then raise exception 'dati_non_validi'; end if;
    if (p_dati->>'date')::date > current_date + 1 or p_dati->>'win' = p_dati->>'lose'
       or (select count(*) from ranking.voci where tipo='players' and id in (p_dati->>'win', p_dati->>'lose')) <> 2
    then raise exception 'dati_non_validi'; end if;
    p_dati := jsonb_build_object('date', p_dati->>'date', 'win', p_dati->>'win', 'lose', p_dati->>'lose', 'sets', ranking.set_puliti(p_dati->'sets'));
  elsif p_tipo = 'tournaments' then
    if length(trim(coalesce(p_dati->>'name',''))) not between 1 and 60 or p_dati->>'date' is null or p_dati->>'date' !~ '^\d{4}-\d\d-\d\d$' then raise exception 'dati_non_validi'; end if;
    m := jsonb_build_object('name', trim(p_dati->>'name'), 'date', p_dati->>'date', 'cat', least(greatest(coalesce((p_dati->>'cat')::int, -1), -1), 2), 'note', left(trim(coalesce(p_dati->>'note','')), 120));
    if p_dati->>'mode' is null then                                     -- solo piazzamenti
      if (p_dati->>'date')::date > current_date + 1 or jsonb_typeof(p_dati->'results') is distinct from 'object' then raise exception 'dati_non_validi'; end if;
      for k, val in select * from jsonb_each(p_dati->'results') loop
        if jsonb_typeof(val) <> 'number' or val::text !~ '^[1-9]\d?$' or not exists (select 1 from ranking.voci where tipo='players' and id = k) then raise exception 'dati_non_validi'; end if;
      end loop;
      p_dati := m || jsonb_build_object('results', p_dati->'results');
    else                                                                -- partita per partita
      if (p_dati->>'date')::date > current_date + 366 then raise exception 'dati_non_validi'; end if;
      if p_dati->>'mode' = 'tabellone' then
        if jsonb_typeof(p_dati->'slots') is distinct from 'array' or jsonb_array_length(p_dati->'slots') not in (4,8,16,32,64) or not ranking.giocatori_ok(p_dati->'slots') then raise exception 'dati_non_validi'; end if;
        m := m || jsonb_build_object('slots', p_dati->'slots');
      elsif p_dati->>'mode' in ('girone','misto') then
        if jsonb_typeof(p_dati->'groups') is distinct from 'array' or jsonb_array_length(p_dati->'groups') not between 1 and 8
           or (p_dati->>'mode' = 'girone') <> (jsonb_array_length(p_dati->'groups') = 1)
           or exists (select 1 from jsonb_array_elements(p_dati->'groups') g where jsonb_typeof(g) <> 'array' or jsonb_array_length(g) < greatest(2, coalesce((p_dati->>'q')::int, 1)))
           or coalesce((p_dati->>'q')::int, 1) not between 1 and 4
           or not ranking.giocatori_ok((select jsonb_agg(x) from jsonb_array_elements(p_dati->'groups') g, jsonb_array_elements(g) x)) then raise exception 'dati_non_validi'; end if;
        m := m || jsonb_build_object('groups', p_dati->'groups', 'q', coalesce((p_dati->>'q')::int, 1));
      else raise exception 'dati_non_validi'; end if;
      p_dati := m || jsonb_build_object('mode', p_dati->>'mode', 'third', coalesce((p_dati->>'third')::boolean, false), 'closed', coalesce((p_dati->>'closed')::boolean, false),
        'm', coalesce((select dati->'m' from ranking.voci where tipo='tournaments' and id = p_id), '{}'));   -- le partite passano solo da salva_partita
    end if;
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

-- una partita di un torneo; p_dati null la cancella
create or replace function public.salva_partita(p_codice text, p_torneo text, p_chiave text, p_dati jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare a ranking.accessi := ranking.chi(p_codice); t jsonb; g jsonb;
begin
  perform pg_advisory_xact_lock(7301);
  select dati into t from ranking.voci where tipo = 'tournaments' and id = p_torneo and dati ? 'mode';
  if t is null then raise exception 'non_trovato'; end if;
  if p_chiave is null or p_chiave !~ '^(g\d{1,2}-\d{1,2}-\d{1,2}|k\d-\d{1,2}|k3)$' then raise exception 'dati_non_validi'; end if;
  insert into ranking.storico (autore, azione, tipo, voce, prima) values (a.nome, case when p_dati is null or jsonb_typeof(p_dati) = 'null' then 'elimina' else 'partita' end, 'partita', p_torneo || ' ' || p_chiave, t->'m'->p_chiave);
  if p_dati is null or jsonb_typeof(p_dati) = 'null' then t := t #- array['m', p_chiave];
  else
    g := coalesce(t->'slots', t->'groups');
    if p_dati->>'win' is null or p_dati->>'lose' is null or p_dati->>'win' = p_dati->>'lose'
       or strpos(g::text, to_jsonb(p_dati->>'win')::text) = 0 or strpos(g::text, to_jsonb(p_dati->>'lose')::text) = 0 then raise exception 'dati_non_validi'; end if;
    t := jsonb_set(t, array['m', p_chiave], jsonb_build_object('win', p_dati->>'win', 'lose', p_dati->>'lose', 'sets', ranking.set_puliti(p_dati->'sets'), 'by', a.nome));
  end if;
  update ranking.voci set dati = t where tipo = 'tournaments' and id = p_torneo;
end $$;

create or replace function public.elimina(p_codice text, p_tipo text, p_id text) returns void
language plpgsql security definer set search_path = '' as $$
declare a ranking.accessi := ranking.chi(p_codice, p_tipo = 'config'); vecchio jsonb;
begin
  perform pg_advisory_xact_lock(7301);
  if p_tipo = 'players' and exists (select 1 from ranking.voci where (tipo='matches' and p_id in (dati->>'win', dati->>'lose')) or (tipo='tournaments' and strpos(dati::text, to_jsonb(p_id)::text) > 0))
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
revoke execute on function public.leggi(), public.entra(text), public.salva(text,text,text,jsonb), public.salva_partita(text,text,text,jsonb), public.elimina(text,text,text),
  public.ricomincia(text,text[],boolean), public.accessi(text), public.crea_accesso(text,text), public.togli_accesso(text,text) from public;
grant usage on schema public to anon;
grant execute on function public.leggi(), public.entra(text), public.salva(text,text,text,jsonb), public.salva_partita(text,text,text,jsonb), public.elimina(text,text,text),
  public.ricomincia(text,text[],boolean), public.accessi(text), public.crea_accesso(text,text), public.togli_accesso(text,text) to anon;
notify pgrst, 'reload schema';

-- Il tuo codice da organizzatore: compare qui sotto UNA SOLA VOLTA, copialo subito.
select case when exists (select 1 from ranking.accessi where admin) then 'Esiste gia'' un organizzatore: nessun nuovo codice.'
  else ranking.nuovo_codice('Organizzatore', true) end as "codice organizzatore";
