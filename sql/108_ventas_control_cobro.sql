-- ============================================================================
-- 108 · Ventas → Control del cobro (el mismo de Instalación de TV)
--
--  · Toda venta termina en una transferencia a Biver con su soporte. Si el cliente pagó por Transferencia, el soporte va al registrar (como hoy).
--    Si pagó en Efectivo, el técnico transfiere el valor: la venta queda "Por transferir" hasta que adjunte el soporte (al registrarla o después).
--  · registrar_transferencia_ventas(): adjunta un mismo soporte a una o varias ventas (un solo comprobante puede pagar varias).
--    El técnico: solo en sus ventas, mientras no estén verificadas, y cambiar un soporte ya puesto solo dentro de las 2 horas. Administrador y operador: siempre.
--    Cambiar el soporte de una venta verificada le quita la verificación.
--  · control_cobro_venta(): solo administrador y operador. Comprobante verificado, se descuenta por nómina, o pasar a "Por transferir" una venta anterior.
--  · Las ventas que ya existían sin soporte quedan como "Anterior al control": no le aparecen a nadie como deuda.
--
-- Requiere sql/58 y sql/59. No borra datos ni cambia totales, comisiones o inventario. Se puede correr más de una vez.
-- Reemplaza registrar_venta() y adjuntar_soporte_venta() de sql/59: si se vuelve a correr sql/58 o sql/59 después de este, hay que volver a correr este.
-- ============================================================================

begin;

-- Solo la primera vez: lo que ya está vendido sin soporte no entra como deuda.
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'sales' and column_name = 'cobro_anterior') then
    alter table public.sales add column cobro_anterior boolean not null default false;
    update public.sales set cobro_anterior = true where payment_proof_path is null;
  end if;
end $$;

alter table public.sales add column if not exists cobro_nomina boolean not null default false;
alter table public.sales add column if not exists cobro_verificado boolean not null default false;
alter table public.sales add column if not exists cobro_verificado_at timestamptz;
alter table public.sales add column if not exists cobro_verificado_by uuid references public.profiles(id);

-- ----------------------------------- Registrar venta -----------------------------------
-- Igual a la de sql/59, salvo que una venta en Efectivo puede traer ya el soporte de la transferencia del técnico.
create or replace function public.registrar_venta(p jsonb) returns public.sales language plpgsql security definer set search_path = public as $$
declare
  v_es_tecnico boolean := public.is_active_tecnico();
  v_tec uuid;
  v_fecha date;
  v_origen text := coalesce(p->>'origin', 'servicio');
  v_nombre text := nullif(btrim(coalesce(p->>'customer_name', '')), '');
  v_pago text := p->>'payment_method';
  v_ruta text := nullif(btrim(coalesce(p->>'payment_proof_path', '')), '');
  v_venta public.sales;
  v_sp public.sales_products;
  v_nom text;
  v_stock numeric;
  v_lineas jsonb := '[]'::jsonb;
  r record;
begin
  if not v_es_tecnico and public.current_role() not in ('admin', 'operador') then
    raise exception 'Sin permiso para registrar ventas.';
  end if;
  if v_es_tecnico then
    v_tec := public.my_technician();
    v_fecha := (now() at time zone 'America/Bogota')::date;
  else
    v_tec := nullif(p->>'technician_id', '')::uuid;
    v_fecha := coalesce(nullif(p->>'sale_date', '')::date, (now() at time zone 'America/Bogota')::date);
  end if;
  if v_tec is null then raise exception 'La venta debe tener un técnico (el usuario no tiene ficha de Personal enlazada).'; end if;
  if v_origen not in ('servicio', 'particular') then raise exception 'Origen de venta no válido.'; end if;
  if v_nombre is null then raise exception 'Falta el nombre del cliente.'; end if;
  if v_pago is null or v_pago not in ('Efectivo', 'Transferencia') then raise exception 'Elige la forma de pago (Efectivo o Transferencia).'; end if;
  if v_pago = 'Transferencia' and v_ruta is null then raise exception 'Adjunta el soporte de la transferencia.'; end if;
  if v_ruta is not null and split_part(v_ruta, '/', 1) <> v_tec::text then raise exception 'El soporte de la transferencia no corresponde a este técnico.'; end if;
  if jsonb_typeof(p->'items') is distinct from 'array' or jsonb_array_length(p->'items') = 0 then raise exception 'Agrega al menos un producto.'; end if;

  -- Un solo registro a la vez por técnico: evita que dos ventas simultáneas gasten el mismo stock.
  perform pg_advisory_xact_lock(hashtextextended('ventas:' || v_tec::text, 0));

  -- Primero se revisa todo (productos, precios y stock); recién después se toma el consecutivo, así un intento fallido no deja huecos en la numeración.
  -- Los productos repetidos se suman; el precio y la comisión salen siempre de la lista de precios (no de lo que mande la pantalla).
  for r in
    select (e->>'product_id')::uuid as pid, sum((e->>'quantity')::int) as qty
    from jsonb_array_elements(p->'items') e group by 1
  loop
    if r.qty is null or r.qty <= 0 then raise exception 'La cantidad debe ser mayor que cero.'; end if;
    select * into v_sp from public.sales_products where product_id = r.pid;
    if not found or not v_sp.active then raise exception 'Ese producto no está disponible para la venta.'; end if;
    select name into v_nom from public.products where id = r.pid;
    v_stock := public.ventas_stock(v_tec, r.pid);
    if r.qty > v_stock then raise exception 'No hay stock suficiente de % (disponible: %, pedido: %).', v_nom, v_stock, r.qty; end if;
    v_lineas := v_lineas || jsonb_build_object('pid', r.pid, 'nombre', v_nom, 'qty', r.qty, 'precio', v_sp.unit_price, 'comision', v_sp.commission);
  end loop;

  insert into public.sales (consecutive, sale_date, technician_id, origin, service_no, customer_name, doc_type, doc_number, payment_method, notes, created_by,
                            payment_ref, payment_proof_path, payment_proof_name, payment_proof_at, payment_proof_by)
  values ('VEN-' || lpad(nextval('public.sales_seq')::text, 6, '0'), v_fecha, v_tec, v_origen,
          case when v_origen = 'servicio' then nullif(btrim(coalesce(p->>'service_no', '')), '') else null end,
          v_nombre, nullif(btrim(coalesce(p->>'doc_type', '')), ''), nullif(btrim(coalesce(p->>'doc_number', '')), ''), v_pago,
          nullif(btrim(coalesce(p->>'notes', '')), ''), auth.uid(),
          case when v_ruta is null then null else nullif(btrim(coalesce(p->>'payment_ref', '')), '') end,
          v_ruta, case when v_ruta is null then null else nullif(btrim(coalesce(p->>'payment_proof_name', '')), '') end,
          case when v_ruta is null then null else now() end, case when v_ruta is null then null else auth.uid() end)
  returning * into v_venta;

  insert into public.sale_items (sale_id, product_id, product_name, quantity, unit_price, commission)
  select v_venta.id, (l->>'pid')::uuid, l->>'nombre', (l->>'qty')::int, (l->>'precio')::numeric, (l->>'comision')::numeric
  from jsonb_array_elements(v_lineas) l;

  update public.sales s set total = x.t, commission_total = x.c
  from (select coalesce(sum(line_total), 0) as t, coalesce(sum(commission_total), 0) as c from public.sale_items where sale_id = v_venta.id) x
  where s.id = v_venta.id
  returning s.* into v_venta;
  return v_venta;
end;
$$;

-- ------------------- Soporte de la transferencia, para una o varias ventas -------------------
create or replace function public.registrar_transferencia_ventas(p_ventas uuid[], p_path text, p_nombre text, p_ref text default null) returns int language plpgsql security definer set search_path = public as $$
declare
  v_venta public.sales;
  v_es_tecnico boolean := public.is_active_tecnico();
  v_pedidas int;
  v_n int := 0;
begin
  if not v_es_tecnico and coalesce(public.current_role(), '') not in ('admin', 'operador') then raise exception 'Sin permiso para adjuntar el soporte.'; end if;
  select count(distinct x) into v_pedidas from unnest(p_ventas) x;
  if coalesce(v_pedidas, 0) = 0 then raise exception 'Elige al menos una venta.'; end if;
  if nullif(btrim(coalesce(p_path, '')), '') is null then raise exception 'Adjunta el soporte de la transferencia.'; end if;

  -- Se revisan todas antes de cambiar ninguna: si una no se puede, no se guarda nada.
  for v_venta in select * from public.sales where id = any(p_ventas) order by id for update loop
    if v_es_tecnico and v_venta.technician_id is distinct from public.my_technician() then raise exception 'Esa venta no es tuya.'; end if;
    if v_venta.status <> 'Activa' then raise exception 'La venta % está anulada.', v_venta.consecutive; end if;
    if split_part(p_path, '/', 1) <> v_venta.technician_id::text then raise exception 'El soporte no corresponde a este técnico.'; end if;
    if v_es_tecnico then
      if v_venta.cobro_verificado then raise exception 'El pago de la venta % ya fue verificado.', v_venta.consecutive; end if;
      if v_venta.cobro_nomina then raise exception 'La venta % quedó para descontar por nómina: habla con el operador.', v_venta.consecutive; end if;
      if v_venta.payment_proof_path is not null and coalesce(v_venta.payment_proof_at, v_venta.created_at) < now() - interval '2 hours' then
        raise exception 'La venta % tiene soporte desde hace más de 2 horas: pídele al operador que lo cambie.', v_venta.consecutive;
      end if;
    end if;
    v_n := v_n + 1;
  end loop;
  if v_n <> v_pedidas then raise exception 'Alguna de las ventas no existe.'; end if;

  update public.sales set
    payment_proof_path = p_path, payment_proof_name = nullif(btrim(coalesce(p_nombre, '')), ''), payment_proof_at = now(), payment_proof_by = auth.uid(),
    payment_ref = coalesce(nullif(btrim(coalesce(p_ref, '')), ''), payment_ref),
    cobro_nomina = false, cobro_verificado = false, cobro_verificado_at = null, cobro_verificado_by = null
  where id = any(p_ventas);
  return v_n;
end;
$$;

-- La de sql/59 (una sola venta) queda con las mismas reglas.
create or replace function public.adjuntar_soporte_venta(p_venta uuid, p_path text, p_nombre text, p_ref text default null) returns public.sales language plpgsql security definer set search_path = public as $$
declare v_venta public.sales;
begin
  perform public.registrar_transferencia_ventas(array[p_venta], p_path, p_nombre, p_ref);
  select * into v_venta from public.sales where id = p_venta;
  return v_venta;
end;
$$;

-- ------------------------- Control del cobro (administrador y operador) -------------------------
-- p_accion: verificar · quitar_verificacion · nomina · quitar_nomina · por_transferir
create or replace function public.control_cobro_venta(p_venta uuid, p_accion text) returns public.sales language plpgsql security definer set search_path = public as $$
declare v_venta public.sales;
begin
  if coalesce(public.current_role(), '') not in ('admin', 'operador') then raise exception 'Solo el administrador o el operador pueden cambiar el control del cobro.'; end if;
  select * into v_venta from public.sales where id = p_venta for update;
  if not found then raise exception 'La venta no existe.'; end if;
  if v_venta.status <> 'Activa' then raise exception 'La venta está anulada.'; end if;

  if p_accion = 'verificar' then
    if v_venta.payment_proof_path is null then raise exception 'Esa venta no tiene soporte de la transferencia: no hay comprobante que verificar.'; end if;
    update public.sales set cobro_verificado = true, cobro_verificado_at = now(), cobro_verificado_by = auth.uid() where id = p_venta returning * into v_venta;
  elsif p_accion = 'quitar_verificacion' then
    update public.sales set cobro_verificado = false, cobro_verificado_at = null, cobro_verificado_by = null where id = p_venta returning * into v_venta;
  elsif p_accion = 'nomina' then
    if v_venta.payment_proof_path is not null then raise exception 'Esa venta ya tiene soporte de la transferencia: no se descuenta por nómina.'; end if;
    update public.sales set cobro_nomina = true where id = p_venta returning * into v_venta;
  elsif p_accion = 'quitar_nomina' then
    update public.sales set cobro_nomina = false where id = p_venta returning * into v_venta;
  elsif p_accion = 'por_transferir' then
    update public.sales set cobro_anterior = false where id = p_venta returning * into v_venta;
  else
    raise exception 'Acción no válida.';
  end if;
  return v_venta;
end;
$$;

revoke all on function public.registrar_venta(jsonb) from public, anon;
revoke all on function public.adjuntar_soporte_venta(uuid, text, text, text) from public, anon;
revoke all on function public.registrar_transferencia_ventas(uuid[], text, text, text) from public, anon;
revoke all on function public.control_cobro_venta(uuid, text) from public, anon;
grant execute on function public.registrar_venta(jsonb) to authenticated;
grant execute on function public.adjuntar_soporte_venta(uuid, text, text, text) to authenticated;
grant execute on function public.registrar_transferencia_ventas(uuid[], text, text, text) to authenticated;
grant execute on function public.control_cobro_venta(uuid, text) to authenticated;

commit;

notify pgrst, 'reload schema';

-- Comprobación: debe decir 2.
select count(*) as funciones_nuevas from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname in ('registrar_transferencia_ventas', 'control_cobro_venta');
