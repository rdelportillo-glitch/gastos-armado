-- 118: insumos para la venta (y cobro de domicilio) que se entregan con una orden de Programación.
-- Se cotizan en Comercial → Leads; al programar, viajan con el servicio para que el técnico asignado los vea en Ventas.
alter table public.service_orders add column if not exists insumos jsonb;
notify pgrst, 'reload schema';
