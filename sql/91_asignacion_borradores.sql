-- ============================================================================
-- Asignación (paso 3): borradores para no perder los cambios si la página se cae o se actualiza.
-- Una sola fila por fecha y alcance (servicios o almacén + coordinador + departamentos): cada autoguardado REEMPLAZA el anterior,
-- no se acumula historial. En la misma fila va una única "versión guardada". Solo se guardan las decisiones (técnico, apoyo, orden...).
-- La app borra el borrador al enviar a Carga y elimina los de más de 7 días.
-- Permisos: administrador y operador. Se puede correr más de una vez. No modifica datos existentes.
-- ============================================================================

create table if not exists public.assignment_drafts (
  fecha date not null,
  alcance text not null,
  plan_auto jsonb,
  plan_guardado jsonb,
  guardado_at timestamptz,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null default auth.uid(),
  updated_by_name text,
  primary key (fecha, alcance)
);

alter table public.assignment_drafts enable row level security;

drop policy if exists "assignment_drafts_gestion" on public.assignment_drafts;
create policy "assignment_drafts_gestion" on public.assignment_drafts for all
  using (public.is_active_user() and public.current_role() in ('admin', 'operador'))
  with check (public.is_active_user() and public.current_role() in ('admin', 'operador'));
