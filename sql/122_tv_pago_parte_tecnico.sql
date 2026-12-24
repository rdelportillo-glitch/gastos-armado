-- Pago al técnico de su parte de la instalación de TV (Gastos → Pagos): guarda con qué gasto se pagó cada instalación.
-- Solo agrega un campo: no cambia datos existentes ni permisos. Se puede correr más de una vez.

alter table public.tv_offers add column if not exists parte_gasto_id uuid;

notify pgrst, 'reload schema';

-- Comprobación: debe salir una fila (parte_gasto_id).
select column_name, data_type
  from information_schema.columns
 where table_schema = 'public' and table_name = 'tv_offers' and column_name = 'parte_gasto_id';
