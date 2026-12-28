-- ============================================================================
-- 126 · Instalación de TV: al reasignar el producto se reasigna también la instalación, aunque ya esté registrada
--
--  Reemplaza la regla del sql/125:
--   - La instalación del mismo día pasa al nuevo técnico aunque ya esté Realizada (la hizo quien quedó con el servicio).
--   - También al cambiar el técnico desde el Histórico de asignación.
--   - Ya no se borra el técnico cuando el servicio se queda sin él (cerrar el día, devolver a Asignación): esa era una falla del sql/125.
--   - Una instalación de otro día, ya registrada, no se mueve.
--  Además corrige las que ya quedaron mal (entre ellas la 5312728) y muestra cuáles cambió y si ya tenían un pago registrado.
--
-- Solo cambia el técnico de esas instalaciones; no toca gastos ni pagos, y no borra nada. Se puede correr más de una vez.
-- ============================================================================

-- Desde Carga.
create or replace function public.tv_offers_sigue_tecnico() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.technician_id is not null and new.technician_id is distinct from old.technician_id and new.servicio_externo is not null then
    update public.tv_offers o
       set tecnico_id = new.technician_id, updated_at = now()
     where o.servicio = new.servicio_externo
       and o.tecnico_id is distinct from new.technician_id
       and not coalesce(o.sin_tecnico, false)
       and (
         (o.fecha_prog = new.date and old.date = new.date and (o.tecnico_id = old.technician_id or (old.technician_id is null and coalesce(o.ejecucion, 'Pendiente') = 'Pendiente')))
         or (coalesce(o.ejecucion, 'Pendiente') = 'Pendiente' and o.tecnico_id is not null and (o.tecnico_id = old.technician_id or old.technician_id is null))
       );
  end if;
  return null;
end $$;

drop trigger if exists trg_tv_offers_sigue_tecnico on public.services;
create trigger trg_tv_offers_sigue_tecnico after update of technician_id on public.services
  for each row execute function public.tv_offers_sigue_tecnico();

-- Desde el Histórico de asignación.
create or replace function public.tv_offers_sigue_tecnico_historico() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.technician_id is not null and old.technician_id is not null and new.technician_id is distinct from old.technician_id then
    update public.tv_offers o
       set tecnico_id = new.technician_id, updated_at = now()
     where o.servicio = new.servicio and o.fecha_prog = new.day and o.tecnico_id = old.technician_id;
  end if;
  return null;
end $$;

drop trigger if exists trg_tv_offers_sigue_tecnico_historico on public.assignment_history;
create trigger trg_tv_offers_sigue_tecnico_historico after update of technician_id on public.assignment_history
  for each row execute function public.tv_offers_sigue_tecnico_historico();

-- Las que el sql/125 pudo dejar sin técnico al cerrar el día: recuperan el del histórico de ese día.
update public.tv_offers o
   set tecnico_id = h.technician_id, updated_at = now()
  from public.assignment_history h
 where h.servicio = o.servicio and h.day = o.fecha_prog and h.technician_id is not null and not coalesce(h.anulado, false)
   and o.tecnico_id is null and not coalesce(o.sin_tecnico, false)
   and coalesce(o.ejecucion, 'Pendiente') <> 'Pendiente'
   and o.updated_at >= timestamptz '2026-12-24 00:00-05';

-- Las que ya quedaron con el técnico anterior (incluidas las realizadas), y la lista de lo que cambió.
with objetivo as (
  select distinct on (o.id) o.id, o.tecnico_id as anterior, s.technician_id as nuevo, o.parte_gasto_id
    from public.tv_offers o
    join public.services s on s.servicio_externo = o.servicio and s.date = o.fecha_prog
   where s.technician_id is not null
     and s.technician_id is distinct from o.tecnico_id
     and not coalesce(o.sin_tecnico, false)
     and (s.asig -> 'tecnicoOriginal' ->> 'id' = o.tecnico_id::text or o.servicio = '5312728')
     -- el técnico anterior ya no tiene ningún producto de ese servicio ese día
     and not exists (select 1 from public.services x where x.servicio_externo = o.servicio and x.date = o.fecha_prog and x.technician_id = o.tecnico_id)
   order by o.id, s.id
), cambiadas as (
  update public.tv_offers o set tecnico_id = b.nuevo, updated_at = now()
    from objetivo b where o.id = b.id
  returning o.id, o.servicio, o.fecha_prog, o.ejecucion
)
select c.servicio, c.fecha_prog, c.ejecucion, ta.name as tecnico_anterior, tn.name as tecnico_nuevo,
       case when e.id is null then 'Sin pago de parte registrado'
            else 'PAGADA a ' || coalesce(tp.name, '-') || ' el ' || to_char(e.date, 'DD/MM/YYYY') || ' (gasto de $' || e.total_value || ')' end as pago
  from cambiadas c
  join objetivo b on b.id = c.id
  left join public.technicians ta on ta.id = b.anterior
  left join public.technicians tn on tn.id = b.nuevo
  left join public.expenses e on e.id = b.parte_gasto_id and e.status = 'Activo'
  left join public.technicians tp on tp.id = e.technician_id
 order by c.fecha_prog desc, c.servicio;
