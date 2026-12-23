-- Instalación de TV, control del cobro: quién transfirió y qué envió (la tarifa completa o solo la ganancia de Biver).
-- Solo agrega dos campos: no cambia datos existentes ni permisos. Se puede correr más de una vez.

alter table public.tv_offers add column if not exists envio_quien text check (envio_quien in ('Cliente', 'Técnico'));
alter table public.tv_offers add column if not exists envio_monto text check (envio_monto in ('Completa', 'Ganancia'));

-- Comprobación: deben salir dos filas (envio_monto y envio_quien).
select column_name, data_type
  from information_schema.columns
 where table_schema = 'public' and table_name = 'tv_offers' and column_name in ('envio_quien', 'envio_monto')
 order by column_name;
