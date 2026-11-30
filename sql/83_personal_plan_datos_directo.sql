-- ============================================================================
-- 83 · Personal: plan de datos pagado directamente por la empresa
-- Marca en la ficha de la persona. Si está marcada, no aparece en "Planes de datos" (Pagos), para no pagarle el auxilio dos veces.
-- Solo agrega una columna (por defecto falso). No modifica datos ni permisos. Se puede correr más de una vez.
-- ============================================================================

alter table public.technicians add column if not exists plan_datos_directo boolean not null default false;

notify pgrst, 'reload schema';

-- Comprobación (opcional): debe devolver 1 fila
-- select column_name from information_schema.columns where table_schema = 'public' and table_name = 'technicians' and column_name = 'plan_datos_directo';
