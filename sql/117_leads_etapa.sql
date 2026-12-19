-- ============================================================================
-- 117 · Leads y cotizaciones: guardar en qué etapa de la conversación quedó cada cliente
-- Al volver a abrir el registro se sigue donde se dejó (saludo, ubicación, cotización...).
-- No modifica registros existentes. Se puede correr más de una vez. Requiere el sql 114.
-- Ejecutar ANTES de publicar la versión de la app que lo usa.
-- ============================================================================

alter table public.comercial_leads add column if not exists etapa text;

notify pgrst, 'reload schema';

-- Comprobación: debe devolver una fila.
select column_name from information_schema.columns where table_schema = 'public' and table_name = 'comercial_leads' and column_name = 'etapa';
