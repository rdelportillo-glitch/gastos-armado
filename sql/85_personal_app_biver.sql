-- ============================================================================
-- 85 · Personal: APP Biver
-- Dos datos en la ficha de la persona: si usa la APP Biver y su código o ID en la aplicación.
-- Solo agrega dos columnas (por defecto "no usa" y sin código). No modifica datos ni permisos. Se puede correr más de una vez.
-- ============================================================================

alter table public.technicians add column if not exists usa_app_biver boolean not null default false;
alter table public.technicians add column if not exists app_biver_id text;

notify pgrst, 'reload schema';

-- Comprobación (opcional): debe devolver 2 filas
-- select column_name from information_schema.columns where table_schema = 'public' and table_name = 'technicians' and column_name in ('usa_app_biver', 'app_biver_id');
