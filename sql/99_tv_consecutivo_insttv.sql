-- ============================================================================
-- 99 · Instalación de TV: consecutivo INSTTV-0001 para cada instalación realizada
--
--  En el Histórico de asignación cada instalación de TV sale como un registro aparte (empresa PARTICULAR,
--  observación y código INSTTV), tanto las de clientes de Jamar como las de particulares.
--
--  1) Columna tv_offers.numero_insttv: el número del registro. Lo pone la base de datos cuando la instalación
--     queda «Realizada», y ya no cambia.
--  2) Es un solo consecutivo (el mismo de los particulares): los particulares nuevos se crean como INSTTV-000N.
--  3) A las instalaciones que ya estaban Realizadas se les asigna su número, en orden de fecha.
--     Un particular conserva el suyo (INSTV-0001 → INSTTV-0001).
--
-- Requiere el sql 93. No borra nada ni cambia números de servicio ya guardados. Se puede correr más de una vez.
-- ============================================================================

alter table public.tv_offers add column if not exists numero_insttv text;
create unique index if not exists tv_offers_numero_insttv on public.tv_offers (numero_insttv) where numero_insttv is not null;
create sequence if not exists public.tv_particular_seq;

-- Consecutivo para un particular nuevo
create or replace function public.tv_siguiente_particular() returns text
language plpgsql security definer set search_path = public as $$
declare n bigint;
begin
  if coalesce(public.current_role(), '') not in ('admin', 'operador') then
    raise exception 'No tienes permiso para crear instalaciones particulares.';
  end if;
  n := nextval('public.tv_particular_seq');
  return 'INSTTV-' || lpad(n::text, greatest(4, length(n::text)), '0');
end $$;
revoke all on function public.tv_siguiente_particular() from public;
grant execute on function public.tv_siguiente_particular() to authenticated;

-- Número de la instalación al quedar Realizada. El nombre empieza por "zz" para correr después de las validaciones de la tabla.
create or replace function public.tv_offers_numero_insttv() returns trigger
language plpgsql security definer set search_path = public as $$
declare n bigint;
begin
  if new.ejecucion = 'Realizada' and new.numero_insttv is null then
    if new.servicio ~ '^INSTT?V-[0-9]+$' then
      new.numero_insttv := regexp_replace(new.servicio, '^INSTT?V-', 'INSTTV-');
    else
      n := nextval('public.tv_particular_seq');
      new.numero_insttv := 'INSTTV-' || lpad(n::text, greatest(4, length(n::text)), '0');
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_tv_offers_zz_numero_insttv on public.tv_offers;
create trigger trg_tv_offers_zz_numero_insttv before insert or update on public.tv_offers
  for each row execute function public.tv_offers_numero_insttv();

-- Las sincronizaciones de los particulares (sql/93) también deben reconocer los números INSTTV-.
create unique index if not exists service_orders_insttv on public.service_orders (service_number) where service_number like 'INSTTV-%';

create or replace function public.tv_particular_sync_fecha() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.servicio_externo ~ '^INSTT?V-' and new.date is not null and new.date is distinct from old.date
     and coalesce(new.asig ->> 'cancelada', 'false') <> 'true' then
    update public.tv_offers set
      observacion = case when ejecucion in ('No realizada', 'Reprogramada')
        then concat_ws(' · ', observacion, 'Reprogramada del ' || to_char(fecha_prog, 'DD/MM/YYYY') || ' al ' || to_char(new.date, 'DD/MM/YYYY') || ' (antes: ' || ejecucion || coalesce(', ' || ejecucion_nota, '') || ')')
        else observacion end,
      ejecucion_at = case when ejecucion in ('No realizada', 'Reprogramada') then null else ejecucion_at end,
      ejecucion_by = case when ejecucion in ('No realizada', 'Reprogramada') then null else ejecucion_by end,
      ejecucion_nota = case when ejecucion in ('No realizada', 'Reprogramada') then null else ejecucion_nota end,
      ejecucion = case when ejecucion in ('No realizada', 'Reprogramada') then null else ejecucion end,
      fecha_prog = new.date,
      updated_at = now()
    where servicio = new.servicio_externo and estado = 'Aceptó'
      and coalesce(ejecucion, 'Pendiente') <> 'Realizada'
      and fecha_prog is distinct from new.date;
  end if;
  return null;
end $$;

create or replace function public.tv_particular_sync_resultado() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.servicio ~ '^INSTT?V-' and new.ejecucion is distinct from old.ejecucion then
    if new.ejecucion = 'Realizada' then
      update public.services s set
        estado_gestion = 'Realizado',
        estado_extreme = 'Realizado',
        technician_id = coalesce(new.tecnico_id, s.technician_id),
        tecnico2_nombre = coalesce((select t.name from public.technicians t where t.id = new.tecnico_id), s.tecnico2_nombre),
        asig = coalesce(s.asig, '{}'::jsonb) || '{"estadoManual": true}'::jsonb
      where s.servicio_externo = new.servicio and s.finalized_at is null
        and s.estado_gestion in ('Pendiente', 'En gestión')
        and coalesce(s.asig ->> 'cancelada', 'false') <> 'true';
    elsif old.ejecucion = 'Realizada' then
      update public.services set estado_gestion = 'En gestión', estado_extreme = 'No realizado'
      where servicio_externo = new.servicio and finalized_at is null and estado_gestion = 'Realizado';
    end if;
  end if;
  return null;
end $$;

-- Instalaciones que ya estaban Realizadas: los particulares conservan su número...
update public.tv_offers set numero_insttv = regexp_replace(servicio, '^INSTT?V-', 'INSTTV-')
where ejecucion = 'Realizada' and numero_insttv is null and servicio ~ '^INSTT?V-[0-9]+$';

-- ...y las demás reciben el siguiente, en orden de fecha.
do $$
declare r record; n bigint;
begin
  for r in select id from public.tv_offers where ejecucion = 'Realizada' and numero_insttv is null order by fecha_prog nulls last, ejecucion_at, servicio loop
    n := nextval('public.tv_particular_seq');
    update public.tv_offers set numero_insttv = 'INSTTV-' || lpad(n::text, greatest(4, length(n::text)), '0') where id = r.id;
  end loop;
end $$;

notify pgrst, 'reload schema';

-- Resultado: la lista de instalaciones realizadas con su número.
select numero_insttv, servicio, fecha_prog from public.tv_offers where numero_insttv is not null order by numero_insttv;
