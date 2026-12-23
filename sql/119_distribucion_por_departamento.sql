-- Distribución de compras de insumos por departamento (Inventario → Compras → Distribuir).
-- Cada envío a un departamento es una salida de inventario sin técnico: guarda el departamento y queda ligado a su compra.
-- Solo agrega una columna: no cambia datos existentes ni permisos. Se puede correr más de una vez.

alter table public.stock_movements add column if not exists department text;

-- Comprobación: deben salir dos filas (department y related_movement_id).
select column_name, data_type
  from information_schema.columns
 where table_schema = 'public' and table_name = 'stock_movements'
   and column_name in ('department', 'related_movement_id')
 order by column_name;
