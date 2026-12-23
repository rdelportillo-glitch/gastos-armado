-- Instalación de TV: gestiones que hace el técnico en casa del cliente (no son llamadas).
-- Solo agrega dos campos: no cambia datos existentes ni permisos. Se puede correr más de una vez.

alter table public.tv_offers add column if not exists gestion_en_casa boolean not null default false;
alter table public.tv_calls  add column if not exists en_casa boolean not null default false;

-- Comprobación: deben salir dos filas (tv_calls · en_casa y tv_offers · gestion_en_casa).
select table_name, column_name, data_type
  from information_schema.columns
 where table_schema = 'public' and (table_name, column_name) in (('tv_offers', 'gestion_en_casa'), ('tv_calls', 'en_casa'))
 order by table_name;
