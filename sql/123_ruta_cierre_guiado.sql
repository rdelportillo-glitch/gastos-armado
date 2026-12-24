-- Mi ruta del día, cierre guiado: guarda con el reporte del técnico la causal que definió el sistema, el diagnóstico y la solución.
-- Solo agrega un campo: no cambia datos existentes ni permisos. Se puede correr más de una vez.

alter table public.route_reports add column if not exists cierre jsonb;

notify pgrst, 'reload schema';

-- Comprobación: debe salir una fila (cierre).
select column_name, data_type
  from information_schema.columns
 where table_schema = 'public' and table_name = 'route_reports' and column_name = 'cierre';
