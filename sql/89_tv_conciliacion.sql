-- ============================================================================
-- 89 · Instalación de TV: conciliación de las transferencias recibidas
--
--  tv_transferencias   lo que se carga del archivo (fecha, valor, usuario y, si viene, referencia).
--  tv_conciliaciones   qué transferencia paga qué instalación (cruce automático o manual), y las instalaciones
--                      que se descontaron por nómina (sin transferencia).
--  tv_soporte_hashes   huella de cada soporte de pago, para detectar la misma foto cargada dos veces.
--
--  Solo el administrador las puede ver y modificar. No se borra nada: lo que se deshace queda marcado como anulado.
--  Solo crea tablas nuevas; no modifica datos existentes. Se puede correr más de una vez.
--  Ejecutar ANTES de publicar la versión de la app que lo usa.
-- ============================================================================

create table if not exists public.tv_transferencias (
  id uuid primary key default gen_random_uuid(),
  fecha date not null,
  valor numeric not null check (valor > 0),
  usuario text not null,
  referencia text,
  tecnico_id uuid references public.technicians(id),
  archivo text,
  otro_concepto text,                       -- no es de una instalación de TV (venta de insumos, etc.)
  anulada boolean not null default false,
  cargado_at timestamptz not null default now(),
  cargado_por uuid references public.profiles(id)
);
create index if not exists tv_transferencias_fecha on public.tv_transferencias (fecha);

create table if not exists public.tv_conciliaciones (
  id uuid primary key default gen_random_uuid(),
  transferencia_id uuid references public.tv_transferencias(id) on delete cascade,
  offer_id uuid not null references public.tv_offers(id) on delete cascade,
  medio text not null default 'transferencia' check (medio in ('transferencia', 'nomina')),
  tipo text not null default 'manual' check (tipo in ('auto', 'manual')),
  anulada boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  check ((medio = 'nomina') = (transferencia_id is null))
);
create unique index if not exists tv_conciliaciones_par on public.tv_conciliaciones (transferencia_id, offer_id) where not anulada;
create unique index if not exists tv_conciliaciones_nomina on public.tv_conciliaciones (offer_id) where not anulada and medio = 'nomina';

create table if not exists public.tv_soporte_hashes (
  path text primary key,
  hash text not null,
  created_at timestamptz not null default now()
);

alter table public.tv_transferencias enable row level security;
alter table public.tv_conciliaciones enable row level security;
alter table public.tv_soporte_hashes enable row level security;

do $$
declare t text;
begin
  foreach t in array array['tv_transferencias', 'tv_conciliaciones', 'tv_soporte_hashes'] loop
    execute format('drop policy if exists "%s_select" on public.%I', t, t);
    execute format('drop policy if exists "%s_insert" on public.%I', t, t);
    execute format('drop policy if exists "%s_update" on public.%I', t, t);
    execute format('create policy "%s_select" on public.%I for select using (public.current_role() = ''admin'')', t, t);
    execute format('create policy "%s_insert" on public.%I for insert with check (public.current_role() = ''admin'')', t, t);
    execute format('create policy "%s_update" on public.%I for update using (public.current_role() = ''admin'') with check (public.current_role() = ''admin'')', t, t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
  end loop;
end $$;
-- Sin políticas de DELETE.

notify pgrst, 'reload schema';

-- Comprobación (opcional): deben salir las tres tablas
-- select table_name from information_schema.tables where table_name in ('tv_transferencias','tv_conciliaciones','tv_soporte_hashes');
