-- ============================================================================
-- 84 · Monitoreos → Auditorías: llamar a los clientes de los servicios que Extreme cerró como "CLIENTE CANCELA" para confirmar si canceló el cliente o el técnico.
--  1) cancel_audits: una fila por llamada (servicio, día del cierre en Extreme, resultado, comentario, técnico). Las filas no se editan ni se borran:
--     corregir es registrar otra. alerta = true cuando el resultado es "Técnico canceló" (lo pone la base de datos).
--  2) cancel_audit_alert_reads: qué usuario ya leyó cada alerta.
-- Es independiente de la gestión preventiva (otras tablas y otras alertas).
-- Permisos: administrador y operador registran; consulta solo ve; técnico y cliente no ven nada. Cada usuario marca como leídas sus propias alertas.
-- No modifica datos existentes. Se puede correr más de una vez. Requiere sql/27 (is_active_user excluye técnico y cliente) y sql/54 (cierre_extreme).
-- ============================================================================

create table if not exists public.cancel_audits (
  id uuid primary key default gen_random_uuid(),
  servicio text not null,
  fecha_cierre date not null,                 -- día del cierre en Extreme
  resultado text not null check (resultado in ('Cliente canceló', 'Técnico canceló', 'No contesta')),
  nota text,
  cliente text,
  telefono text,
  technician_id uuid references public.technicians(id),
  technician_name text,
  departamento text,
  ciudad text,
  productos text,
  alerta boolean not null default false,
  created_by uuid references public.profiles(id) default auth.uid(),
  created_by_name text,
  created_at timestamptz not null default now(),
  -- si fue el técnico quien canceló, hay que contar qué dijo el cliente
  check (resultado <> 'Técnico canceló' or coalesce(btrim(nota), '') <> '')
);
create index if not exists idx_cancel_audits_fecha on public.cancel_audits(fecha_cierre);
create index if not exists idx_cancel_audits_servicio on public.cancel_audits(servicio, fecha_cierre);
create index if not exists idx_cancel_audits_alerta on public.cancel_audits(alerta, created_at);

create table if not exists public.cancel_audit_alert_reads (
  audit_id uuid not null references public.cancel_audits(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id),
  read_at timestamptz not null default now(),
  primary key (audit_id, user_id)
);

-- Quién y cuándo los pone la base de datos (no lo que mande la pantalla), y la alerta sale del resultado.
create or replace function public.cancel_audits_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    new.created_by := auth.uid();
    new.created_by_name := (select name from public.profiles where id = auth.uid());
    new.created_at := now();
  end if;
  new.alerta := (new.resultado = 'Técnico canceló');
  return new;
end $$;
drop trigger if exists trg_cancel_audits_guard on public.cancel_audits;
create trigger trg_cancel_audits_guard before insert on public.cancel_audits for each row execute function public.cancel_audits_guard();

alter table public.cancel_audits enable row level security;
alter table public.cancel_audit_alert_reads enable row level security;

drop policy if exists "cancel_audits_select" on public.cancel_audits;
drop policy if exists "cancel_audits_insert" on public.cancel_audits;
create policy "cancel_audits_select" on public.cancel_audits for select
  using (public.is_active_user() and public.current_role() in ('admin', 'operador', 'consulta'));
create policy "cancel_audits_insert" on public.cancel_audits for insert
  with check (public.is_active_user() and public.current_role() in ('admin', 'operador'));
-- Sin políticas de UPDATE ni DELETE: las auditorías quedan como historial.

drop policy if exists "cancel_reads_select" on public.cancel_audit_alert_reads;
drop policy if exists "cancel_reads_insert" on public.cancel_audit_alert_reads;
create policy "cancel_reads_select" on public.cancel_audit_alert_reads for select
  using (public.is_active_user() and user_id = auth.uid());
create policy "cancel_reads_insert" on public.cancel_audit_alert_reads for insert
  with check (public.is_active_user() and public.current_role() in ('admin', 'operador') and user_id = auth.uid());

grant select, insert on public.cancel_audits to authenticated;
grant select, insert on public.cancel_audit_alert_reads to authenticated;
revoke all on public.cancel_audits from anon;
revoke all on public.cancel_audit_alert_reads from anon;

notify pgrst, 'reload schema';

-- Comprobación (opcional): debe devolver 2
-- select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('cancel_audits', 'cancel_audit_alert_reads');
