-- ============================================================================
-- 110 · Carga más rápida de la plataforma: permisos de lectura (RLS) evaluados una vez por consulta
--
--  Los permisos de lectura llaman funciones como is_active_user(), current_role() o auth.uid(). Escritas así,
--  Postgres las ejecuta UNA VEZ POR CADA FILA de la tabla (con miles de servicios, miles de veces por consulta)
--  y la carga inicial termina en "canceling statement due to statement timeout".
--  Escritas como (select is_active_user()), las ejecuta UNA VEZ POR CONSULTA y devuelven exactamente lo mismo.
--
--  · Solo cambia esa forma de escribirlas, en las políticas de lectura (SELECT y ALL) del esquema public.
--  · No toca datos, ni columnas, ni quién puede ver o cambiar qué.
--  · Antes de cambiar cada política guarda cómo estaba en respaldos.politicas_110 (para devolverla, ver al final).
--  · Todo o nada: si algo falla no queda nada a medias. Se puede correr más de una vez.
--  · Si sale "lock timeout", la base estaba ocupada en ese momento: espera un minuto y vuelve a correrlo.
-- ============================================================================

begin;

set local lock_timeout = '10s';
set local search_path = '';

create schema if not exists respaldos;
revoke all on schema respaldos from public, anon, authenticated;

create table if not exists respaldos.politicas_110 (
  tabla    text        not null,
  politica text        not null,
  usando   text        not null,
  guardado timestamptz not null default pg_catalog.now(),
  primary key (tabla, politica)
);

do $$
declare
  p record;
  f record;
  nuevo text;
begin
  for p in
    select tablename, policyname, qual
    from pg_catalog.pg_policies
    where schemaname = 'public' and cmd in ('SELECT', 'ALL') and qual is not null
    order by tablename, policyname
  loop
    nuevo := p.qual;
    -- Funciones sin parámetros y estables: su resultado es el mismo para todas las filas de una consulta.
    for f in
      select pg_catalog.format('%I.%I()', ns.nspname, pr.proname) as llamada
      from pg_catalog.pg_proc pr
      join pg_catalog.pg_namespace ns on ns.oid = pr.pronamespace
      where ns.nspname in ('public', 'auth') and pr.pronargs = 0 and pr.provolatile = 's' and not pr.proretset and pr.prokind = 'f'
    loop
      if pg_catalog.strpos(nuevo, f.llamada) > 0 then
        nuevo := pg_catalog.regexp_replace(
          nuevo,
          '(?<!SELECT )(?<![\w."])' || pg_catalog.regexp_replace(f.llamada, '([.()"])', '\\\1', 'g'),
          '(select ' || f.llamada || ')',
          'g');
      end if;
    end loop;

    if nuevo is distinct from p.qual then
      insert into respaldos.politicas_110 (tabla, politica, usando)
      values (p.tablename, p.policyname, p.qual)
      on conflict (tabla, politica) do nothing;
      execute pg_catalog.format('alter policy %I on public.%I using (%s)', p.policyname, p.tablename, nuevo);
    end if;
  end loop;
end;
$$;

commit;

notify pgrst, 'reload schema';

-- Comprobación: cuántos permisos quedaron corregidos (debe ser un número mayor que 0).
select count(*) as permisos_corregidos, count(distinct tabla) as tablas from respaldos.politicas_110;

-- ----------------------------------------------------------------------------
-- Solo si algún día hay que devolverlos a como estaban, correr esto (sin los guiones):
--
--   begin;
--   set local search_path = '';
--   do $$
--   declare r record;
--   begin
--     for r in select * from respaldos.politicas_110 loop
--       execute format('alter policy %I on public.%I using (%s)', r.politica, r.tabla, r.usando);
--     end loop;
--   end $$;
--   commit;
-- ----------------------------------------------------------------------------
