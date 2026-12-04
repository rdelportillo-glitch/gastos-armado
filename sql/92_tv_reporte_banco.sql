-- ============================================================================
-- 92 · Instalación de TV → Conciliación: reporte del banco (pagos a la llave)
--
--  Agrega a tv_transferencias lo que trae el reporte del banco:
--    banco_documento  número de documento del movimiento
--    banco_pagador    identificación de quien pagó (para reconocer al técnico)
--    banco_fecha      fecha de sistema del banco
--    banco_archivo    de qué reporte salió
--  Los permisos siguen siendo los de la tabla (solo administrador).
--  Solo agrega columnas; no modifica ni borra datos existentes. Se puede correr más de una vez.
--  Requiere el sql 89. Ejecutar ANTES de publicar la versión de la app que lo usa.
-- ============================================================================

alter table public.tv_transferencias add column if not exists banco_documento text;
alter table public.tv_transferencias add column if not exists banco_pagador text;
alter table public.tv_transferencias add column if not exists banco_fecha date;
alter table public.tv_transferencias add column if not exists banco_archivo text;

-- El mismo movimiento del banco no puede quedar dos veces (los anulados no cuentan).
create unique index if not exists tv_transferencias_banco
  on public.tv_transferencias (banco_fecha, banco_documento, valor, coalesce(banco_pagador, ''))
  where banco_documento is not null and not anulada;

notify pgrst, 'reload schema';

-- Comprobación (opcional): deben salir cuatro columnas
-- select column_name from information_schema.columns where table_name = 'tv_transferencias' and column_name like 'banco_%';
