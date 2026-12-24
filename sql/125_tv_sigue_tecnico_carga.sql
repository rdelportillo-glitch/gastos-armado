-- ============================================================================
-- 125 · Instalación de TV: al reasignar un servicio en Carga, la instalación pasa al nuevo técnico
--
--  El técnico queda guardado en la instalación (tv_offers) cuando se registra un resultado o una gestión en casa; después, la reasignación en Carga no lo cambiaba.
--  Desde ahora, al cambiar el técnico de un servicio, la instalación de TV que tenía el técnico anterior pasa al nuevo:
--   - Pendiente: siempre.
--   - No realizada o Reprogramada: solo si se reasigna el mismo día de la instalación (un intento de otro día sigue contando a quien fue).
--   - Realizada: nunca (quedó hecha, y el cobro y el pago al técnico son de quien la registró).
--  Además corrige las que ya quedaron así: las que todavía tienen al técnico al que se le entregó en Asignación y en Carga se reasignaron.
--
-- Solo cambia el técnico de esas instalaciones; no borra nada. Se puede correr más de una vez.
-- ============================================================================

create or replace function public.tv_offers_sigue_tecnico() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.technician_id is distinct from old.technician_id and new.servicio_externo is not null then
    update public.tv_offers o
       set tecnico_id = new.technician_id, updated_at = now()
     where o.servicio = new.servicio_externo
       and o.tecnico_id = old.technician_id
       and coalesce(o.ejecucion, 'Pendiente') <> 'Realizada'
       and (coalesce(o.ejecucion, 'Pendiente') = 'Pendiente' or o.fecha_prog = new.date);
  end if;
  return null;
end $$;

drop trigger if exists trg_tv_offers_sigue_tecnico on public.services;
create trigger trg_tv_offers_sigue_tecnico after update of technician_id on public.services
  for each row execute function public.tv_offers_sigue_tecnico();

-- Las que ya quedaron con el técnico anterior.
update public.tv_offers o
   set tecnico_id = s.technician_id, updated_at = now()
  from public.services s
 where s.servicio_externo = o.servicio
   and s.date = o.fecha_prog
   and s.technician_id is not null
   and s.technician_id is distinct from o.tecnico_id
   and s.asig -> 'tecnicoOriginal' ->> 'id' = o.tecnico_id::text
   and coalesce(o.ejecucion, 'Pendiente') <> 'Realizada';

notify pgrst, 'reload schema';

-- Comprobación: en el servicio 5312728 las dos columnas de técnico deben decir lo mismo.
select o.servicio, o.ejecucion, t.name as tecnico_en_instalacion_tv,
       (select string_agg(distinct tc.name, ', ') from public.services s join public.technicians tc on tc.id = s.technician_id
         where s.servicio_externo = o.servicio and s.date = o.fecha_prog) as tecnico_en_carga
  from public.tv_offers o
  left join public.technicians t on t.id = o.tecnico_id
 where o.servicio = '5312728';
