-- ============================================================================
-- 105 · Auditoría a la gestión de TV: historial de llamadas
--
--  tv_auditorias guarda UNA fila por servicio y se sobreescribe al volver a llamar, así que no se podían contar
--  los intentos ("no contestó el lunes, contestó el martes"). Se agrega tv_auditoria_llamadas: una fila por llamada.
--
--  · La app manda en tv_auditorias.ultima_llamada_id un id nuevo cuando lo que se guarda es una llamada; un disparador
--    la anota en el historial con quién y cuándo. Corregir datos o validar con el técnico no manda id y no cuenta.
--  · Si el historial llegara a fallar, la auditoría se guarda igual (queda un aviso en el log de la base de datos).
--  · Lo que ya está auditado entra al historial con su última llamada (la única que se conserva).
--  · Permisos: lo ve quien ya ve las auditorías; nadie escribe ni borra desde la app (solo el disparador).
--
--  No borra ni modifica auditorías. Se puede correr más de una vez (no duplica). Requiere sql/80, sql/81 y sql/103.
-- ============================================================================

begin;

alter table public.tv_auditorias add column if not exists ultima_llamada_id uuid;

create table if not exists public.tv_auditoria_llamadas (
  id uuid primary key default gen_random_uuid(),
  auditoria_id uuid not null references public.tv_auditorias(id) on delete cascade,
  servicio text not null,
  resultado text not null,
  comentarios text,
  created_by uuid references public.profiles(id),
  created_by_name text,
  created_at timestamptz not null default now()
);
create index if not exists idx_tv_auditoria_llamadas_fecha on public.tv_auditoria_llamadas(created_at);
create index if not exists idx_tv_auditoria_llamadas_auditoria on public.tv_auditoria_llamadas(auditoria_id, created_at);

alter table public.tv_auditoria_llamadas enable row level security;
drop policy if exists "tv_auditoria_llamadas_select" on public.tv_auditoria_llamadas;
create policy "tv_auditoria_llamadas_select" on public.tv_auditoria_llamadas for select using (public.is_active_user());
grant select on public.tv_auditoria_llamadas to authenticated;
revoke insert, update, delete on public.tv_auditoria_llamadas from authenticated;
revoke all on public.tv_auditoria_llamadas from anon;

create or replace function public.tv_auditorias_anotar_llamada() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.ultima_llamada_id is null or new.resultado is null or auth.uid() is null then
    return null;
  end if;
  if tg_op = 'UPDATE' then
    if new.ultima_llamada_id is not distinct from old.ultima_llamada_id then
      return null;
    end if;
  end if;
  begin
    insert into public.tv_auditoria_llamadas (id, auditoria_id, servicio, resultado, comentarios, created_by, created_by_name, created_at)
    values (new.ultima_llamada_id, new.id, new.servicio, new.resultado, new.comentarios, auth.uid(), (select name from public.profiles where id = auth.uid()), now())
    on conflict (id) do nothing;
  exception when others then
    raise warning 'No se pudo anotar la llamada de la auditoría %: %', new.id, sqlerrm;
  end;
  return null;
end $$;

drop trigger if exists trg_tv_auditorias_llamada on public.tv_auditorias;
create trigger trg_tv_auditorias_llamada after insert or update on public.tv_auditorias
  for each row execute function public.tv_auditorias_anotar_llamada();

-- Lo ya auditado. Sin resultado = descuento copiado de un monitoreo, sin llamada: no entra.
insert into public.tv_auditoria_llamadas (auditoria_id, servicio, resultado, comentarios, created_by, created_by_name, created_at)
select a.id, a.servicio, a.resultado, a.comentarios, a.auditado_por, a.auditado_por_nombre, a.auditado_at
from public.tv_auditorias a
where a.resultado is not null
  and not exists (select 1 from public.tv_auditoria_llamadas l where l.auditoria_id = a.id);

commit;

notify pgrst, 'reload schema';

-- Comprobación: 1 fila; las dos cifras deben ser iguales.
select
  (select count(*) from public.tv_auditorias where resultado is not null) as auditorias_con_llamada,
  (select count(*) from public.tv_auditoria_llamadas) as llamadas_en_el_historial;
