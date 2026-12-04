-- ============================================================================
-- 93 · Instalación de TV → clientes particulares (no vienen de Jamar)
--
--  1) Consecutivo propio: INSTV-0001, INSTV-0002... lo entrega la base de datos (tv_siguiente_particular).
--  2) Documento (cédula / NIT) opcional del cliente en la orden de servicio, para Consulta de cliente.
--  3) Estado «Cancelado» para una instalación que se anula (no se borra).
--  4) Dos sincronizaciones, SOLO para los servicios INSTV-:
--       · si Asignación o Carga cambian la fecha del servicio, la instalación pasa a esa fecha en Ejecución y cobro
--         (si estaba No realizada o Reprogramada, queda sin resultado para registrar la nueva visita; la anterior se anota en observaciones);
--       · al registrar la instalación como Realizada (operador o técnico), el servicio de Carga queda Realizado
--         (los particulares no salen en el reporte de Extreme: sin esto, el cierre del día los devolvería a pendientes).
--
-- Requiere los sql 19, 25, 29 y 51. No borra ni modifica datos existentes. Se puede correr más de una vez.
-- Ejecutar ANTES de publicar la versión de la app que lo usa.
-- ============================================================================

-- 1) Consecutivo
create sequence if not exists public.tv_particular_seq;

create or replace function public.tv_siguiente_particular() returns text
language plpgsql security definer set search_path = public as $$
declare n bigint;
begin
  if coalesce(public.current_role(), '') not in ('admin', 'operador') then
    raise exception 'No tienes permiso para crear instalaciones particulares.';
  end if;
  n := nextval('public.tv_particular_seq');
  return 'INSTV-' || lpad(n::text, greatest(4, length(n::text)), '0');
end $$;
revoke all on function public.tv_siguiente_particular() from public;
grant execute on function public.tv_siguiente_particular() to authenticated;

-- 2) Documento del cliente
alter table public.service_orders add column if not exists customer_document text;
create unique index if not exists service_orders_instv on public.service_orders (service_number) where service_number like 'INSTV-%';

-- 3) Estado «Cancelado»
alter table public.tv_offers drop constraint if exists tv_offers_estado_check;
alter table public.tv_offers add constraint tv_offers_estado_check
  check (estado in ('Por llamar', 'Rellamar', 'Aceptó', 'Indeciso', 'No aceptó', 'No contactado', 'Cancelado'));

-- 4a) La fecha del servicio manda sobre la fecha de la instalación (salvo que ya esté Realizada).
create or replace function public.tv_particular_sync_fecha() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.servicio_externo like 'INSTV-%' and new.date is not null and new.date is distinct from old.date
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
drop trigger if exists trg_tv_particular_sync_fecha on public.services;
create trigger trg_tv_particular_sync_fecha after update of date on public.services
  for each row execute function public.tv_particular_sync_fecha();

-- 4b) El resultado de la instalación se refleja en el servicio de Carga (solo en lo que no se ha cerrado).
create or replace function public.tv_particular_sync_resultado() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.servicio like 'INSTV-%' and new.ejecucion is distinct from old.ejecucion then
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
      -- Se corrigió el resultado: el servicio vuelve a estar en gestión.
      update public.services set estado_gestion = 'En gestión', estado_extreme = 'No realizado'
      where servicio_externo = new.servicio and finalized_at is null and estado_gestion = 'Realizado';
    end if;
  end if;
  return null;
end $$;
drop trigger if exists trg_tv_particular_sync_resultado on public.tv_offers;
create trigger trg_tv_particular_sync_resultado after update of ejecucion on public.tv_offers
  for each row execute function public.tv_particular_sync_resultado();

notify pgrst, 'reload schema';

-- Comprobación (opcional): deben salir los dos disparadores
-- select tgname from pg_trigger where tgname like 'trg_tv_particular%';
