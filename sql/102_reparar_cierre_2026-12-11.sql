-- ============================================================================
-- Reparación del cierre del 11/12/2026 (se ejecutó con datos atrasados a las 6:28 a. m. del 12/12).
-- Devuelve a Carga, con su técnico, los registros del 11/12 que quedaron como PENDIENTE en el Histórico. La causal auditada no se toca: sigue guardada.
-- Después se vuelve a pulsar "Finalizar día" del 11/12, que reescribe el Histórico con los datos correctos (no duplica).
--   · No borra nada. Guarda antes una copia de los registros en public.respaldo_cierre_2026_12_11.
--   · No toca los que ya se hayan reasignado a otra fecha.
--   · Se corre UNA sola vez: una segunda corrida se detiene sola ("already exists") sin cambiar nada.
-- ============================================================================
begin;

create table public.respaldo_cierre_2026_12_11 (like public.services);
alter table public.respaldo_cierre_2026_12_11 enable row level security;
revoke all on public.respaldo_cierre_2026_12_11 from anon, authenticated;

insert into public.respaldo_cierre_2026_12_11
select s.* from public.services s
join public.assignment_history h on h.service_id = s.id and h.day = s.date
where h.day = date '2026-12-11' and not coalesce(h.anulado, false) and h.causal_auditada = 'PENDIENTE'
  and ((s.finalized_at is null and s.estado_gestion = 'Pendiente')
    or (s.finalized_at is not null and upper(trim(coalesce(s.causal_auditada, ''))) not in ('', 'PENDIENTE')));

-- El que alcanzó a archivarse se desmarca primero como Pendiente (única forma que permite la protección de lo finalizado).
update public.services s set estado_gestion = 'Pendiente', finalized_at = null, finalized_by = null
where s.finalized_at is not null and s.id in (select id from public.respaldo_cierre_2026_12_11);

with base as (
  select s.id,
         upper(translate(trim(coalesce(s.causal_auditada, '')), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) as causal,
         coalesce(nullif(s.estado_extreme, ''), h.estado_extreme) as estado_extreme,
         coalesce((s.asig ->> 'estadoManual')::boolean, false) as manual,
         h.technician_id, h.technician_name, h.helper_name, h.ruta_orden, h.causal_extreme, h.diagnostico
  from public.services s
  join public.assignment_history h on h.service_id = s.id and h.day = date '2026-12-11'
  where s.id in (select id from public.respaldo_cierre_2026_12_11)
), conGestion as (
  -- La misma regla de la app: la gestión de la causal (Maestros → Causales); sin configurar, PENDIENTE por su nombre.
  select b.*, case
           when c.gestion = 'Normal' then ''
           when coalesce(c.gestion, '') <> '' then c.gestion
           when b.causal like '%PENDIENTE%' then 'Pendiente'
           else '' end as gestion
  from base b
  left join lateral (
    select gestion from public.causales
    where upper(translate(trim(name), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) = b.causal limit 1
  ) c on true
)
update public.services s set
  technician_id = coalesce(s.technician_id, g.technician_id),
  tecnico2_nombre = coalesce(nullif(s.tecnico2_nombre, ''), g.technician_name),
  tecnico3_nombre = coalesce(nullif(s.tecnico3_nombre, ''), g.helper_name),
  ruta_orden = coalesce(s.ruta_orden, g.ruta_orden),
  estado_extreme = g.estado_extreme,
  causal_extreme = coalesce(nullif(s.causal_extreme, ''), g.causal_extreme),
  diagnostico = coalesce(nullif(s.diagnostico, ''), g.diagnostico),
  estado_gestion = case
    when g.estado_extreme = 'Realizado' and not g.manual then 'Realizado'
    when g.causal not in ('', 'PENDIENTE') and g.gestion = '' then 'Realizado'
    else 'En gestión' end,
  asig = case
    when g.gestion in ('Cancelado', 'Devuelto') and g.estado_extreme is distinct from 'Realizado' and not coalesce((s.asig ->> 'cancelada')::boolean, false)
      then coalesce(s.asig, '{}'::jsonb) || jsonb_build_object('cancelada', true, 'canceladaFecha', '2026-12-11', 'canceladaPor', 'Auditoría')
    else s.asig end
from conGestion g
where s.id = g.id;

commit;

select detalle, registros from (
  select 1 as orden, 'Devueltos a Carga (día 11/12)' as detalle, count(*) as registros
  from public.respaldo_cierre_2026_12_11 r join public.services s on s.id = r.id where s.finalized_at is null and s.estado_gestion <> 'Pendiente'
  union all
  select 2, 'Con causal auditada · ' || s.estado_gestion, count(*)
  from public.respaldo_cierre_2026_12_11 r join public.services s on s.id = r.id
  where upper(trim(coalesce(s.causal_auditada, ''))) not in ('', 'PENDIENTE') group by s.estado_gestion
  union all
  select 3, 'Sin auditar (auditarlos antes de finalizar)', count(*)
  from public.respaldo_cierre_2026_12_11 r join public.services s on s.id = r.id
  where upper(trim(coalesce(s.causal_auditada, ''))) in ('', 'PENDIENTE')
  union all
  select 4, 'PENDIENTE en Histórico que NO se tocaron (ya reasignados u otro caso)', count(*)
  from public.assignment_history h
  where h.day = date '2026-12-11' and not coalesce(h.anulado, false) and h.causal_auditada = 'PENDIENTE'
    and not exists (select 1 from public.respaldo_cierre_2026_12_11 r where r.id = h.service_id)
) x order by orden, detalle;
