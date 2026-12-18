-- ============================================================================
-- 114 · Comercial → Leads y cotizaciones (clientes particulares que escriben por WhatsApp y redes)
--
--  Crea la tabla comercial_leads: un registro por cliente que pregunta, con por dónde escribió, desde dónde,
--  qué productos pide (línea, sublínea, tamaño y valor cotizado), qué objetó, el resultado, las notas de cada
--  gestión y, si se programó, la orden de servicio y su control de cobro.
--
--  Permisos: ven administrador, operador y consulta; crean y editan administrador y operador.
--  No hay permiso de borrado: un registro equivocado se anula (queda marcado, no desaparece).
--
--  No modifica nada existente. Todo o nada, y se puede correr más de una vez.
--  Ejecutar ANTES de publicar la versión de la app que lo usa.
-- ============================================================================

begin;

set local lock_timeout = '10s';

create table if not exists public.comercial_leads (
  id uuid primary key default gen_random_uuid(),
  numero bigint generated always as identity,
  fecha date not null default current_date,
  canal text not null,
  nombre text,
  telefono text not null,
  departamento text,
  ciudad text,
  barrio text,
  direccion text,
  productos jsonb not null default '[]'::jsonb,
  valor_cotizado numeric not null default 0,
  resultado text not null default 'En seguimiento',
  motivo text,
  gestiones jsonb not null default '[]'::jsonb,
  orden_id uuid references public.service_orders(id) on delete set null,
  orden_no text,
  objeciones jsonb not null default '[]'::jsonb,   -- lo que objetó durante la conversación
  valor_cobrar numeric,                           -- valor acordado; vacío = el cotizado
  pagos jsonb not null default '[]'::jsonb,        -- control de cobro: cada pago recibido (se anula, no se borra)
  anulado boolean not null default false,
  anulado_motivo text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);

alter table public.comercial_leads drop constraint if exists comercial_leads_resultado_check;
alter table public.comercial_leads add constraint comercial_leads_resultado_check
  check (resultado in ('En seguimiento', 'Efectiva', 'No efectiva', 'Sin cobertura', 'No prestamos el servicio'));

create index if not exists comercial_leads_fecha_idx on public.comercial_leads (fecha);
create index if not exists comercial_leads_telefono_idx on public.comercial_leads (telefono);

alter table public.comercial_leads enable row level security;

drop policy if exists "comercial_leads_select" on public.comercial_leads;
drop policy if exists "comercial_leads_insert" on public.comercial_leads;
drop policy if exists "comercial_leads_update" on public.comercial_leads;
create policy "comercial_leads_select" on public.comercial_leads for select
  using ((select public."current_role"()) in ('admin', 'operador', 'consulta'));
create policy "comercial_leads_insert" on public.comercial_leads for insert
  with check ((select public."current_role"()) in ('admin', 'operador'));
create policy "comercial_leads_update" on public.comercial_leads for update
  using ((select public."current_role"()) in ('admin', 'operador'))
  with check ((select public."current_role"()) in ('admin', 'operador'));

revoke all on public.comercial_leads from anon;
revoke delete on public.comercial_leads from authenticated;
grant select, insert, update on public.comercial_leads to authenticated;

commit;

-- Comprobación: debe devolver 3 políticas.
select count(*) as politicas from pg_policies where schemaname = 'public' and tablename = 'comercial_leads';
