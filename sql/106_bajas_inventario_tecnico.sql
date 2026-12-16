-- ============================================================================
-- 106 · Inventario → Bajas de técnicos: unidades dañadas, derramadas, perdidas o vencidas en poder de un técnico
--
--  - public.tecnico_bajas: cada baja con su consecutivo (BAJ-000001), técnico, producto, cantidad, motivo, comentario y, opcionalmente, la foto de soporte.
--  - El stock del técnico pasa a ser: lo ENTREGADO menos lo VENDIDO menos lo dado de BAJA. Se cambia en ventas_stock(), que es la función con la que
--    registrar_venta() valida cada venta, así una unidad dada de baja ya no se puede vender.
--  - ventas_inventario() devuelve además la columna "baja". El stock del almacén no cambia (esa unidad ya había salido con la entrega).
--  - Solo el administrador y el operador registran y anulan bajas, con registrar_baja_tecnico() y anular_baja_tecnico(). Una baja no se borra: se anula con su motivo.
--  - El soporte se guarda en el bucket privado "ventas-soportes" (sql/59), en la carpeta del técnico.
--
--  Requiere sql/58 y sql/59. No modifica ni borra datos existentes. Se puede correr más de una vez.
--  Si algún día se vuelve a correr sql/58, hay que volver a correr este.
-- ============================================================================

begin;

create sequence if not exists public.tecnico_bajas_seq;

create table if not exists public.tecnico_bajas (
  id uuid primary key default gen_random_uuid(),
  consecutive text not null unique,
  baja_date date not null,
  technician_id uuid not null references public.technicians(id),
  product_id uuid not null references public.products(id),
  product_name text not null,
  quantity int not null check (quantity > 0),
  reason text not null check (reason in ('Dañado', 'Derramado', 'Perdido', 'Vencido', 'Otro')),
  notes text not null,
  proof_path text,
  proof_name text,
  status text not null default 'Activa' check (status in ('Activa', 'Anulada')),
  void_reason text,
  voided_by uuid references public.profiles(id),
  voided_at timestamptz,
  created_by uuid references public.profiles(id),
  created_by_name text,
  created_at timestamptz not null default now()
);
create index if not exists idx_tecnico_bajas_tecnico on public.tecnico_bajas(technician_id, product_id);
create index if not exists idx_tecnico_bajas_fecha on public.tecnico_bajas(baja_date);

alter table public.tecnico_bajas enable row level security;
drop policy if exists "tecnico_bajas_select" on public.tecnico_bajas;
create policy "tecnico_bajas_select" on public.tecnico_bajas for select
  using (public.is_active_user() or (public.is_active_tecnico() and technician_id = public.my_technician()));
-- Sin políticas de INSERT / UPDATE / DELETE: solo se escribe con las dos funciones de abajo.
grant select on public.tecnico_bajas to authenticated;
revoke insert, update, delete on public.tecnico_bajas from authenticated;
revoke all on public.tecnico_bajas from anon;

-- ------------------------------ Stock del técnico ------------------------------
create or replace function public.ventas_stock(p_tecnico uuid, p_producto uuid) returns numeric language sql stable security definer set search_path = public as $$
  select coalesce((select sum(m.quantity) from public.stock_movements m
                    where m.type = 'Entrega' and m.technician_id = p_tecnico and m.product_id = p_producto and m.status <> 'Anulado'), 0)
       - coalesce((select sum(i.quantity) from public.sale_items i join public.sales s on s.id = i.sale_id
                    where s.technician_id = p_tecnico and i.product_id = p_producto and s.status = 'Activa'), 0)
       - coalesce((select sum(b.quantity) from public.tecnico_bajas b
                    where b.technician_id = p_tecnico and b.product_id = p_producto and b.status = 'Activa'), 0);
$$;

-- Cambia lo que devuelve (se agrega la columna "baja"), así que hay que volver a crearla. Va dentro de la misma transacción: no hay un momento sin la función.
drop function if exists public.ventas_inventario(uuid);
create function public.ventas_inventario(p_tecnico uuid default null)
returns table (technician_id uuid, product_id uuid, product_name text, unit_price numeric, commission numeric, price_active boolean, entregado numeric, vendido numeric, stock numeric, baja numeric)
language plpgsql stable security definer set search_path = public as $$
declare v_tec uuid;
begin
  if public.is_active_tecnico() then
    v_tec := public.my_technician();
    if v_tec is null then return; end if;
  elsif public.is_active_user() then
    v_tec := p_tecnico;
  else
    raise exception 'Sin permiso para ver el inventario de ventas.';
  end if;
  return query
    with ent as (
      select m.technician_id as t, m.product_id as p, sum(m.quantity) as q
      from public.stock_movements m
      where m.type = 'Entrega' and m.status <> 'Anulado' and m.technician_id is not null and m.product_id is not null
        and (v_tec is null or m.technician_id = v_tec)
        and m.product_id in (select sp.product_id from public.sales_products sp)
      group by m.technician_id, m.product_id
    ), ven as (
      select s.technician_id as t, i.product_id as p, sum(i.quantity) as q
      from public.sale_items i join public.sales s on s.id = i.sale_id
      where s.status = 'Activa' and (v_tec is null or s.technician_id = v_tec)
      group by s.technician_id, i.product_id
    ), baj as (
      select b.technician_id as t, b.product_id as p, sum(b.quantity) as q
      from public.tecnico_bajas b
      where b.status = 'Activa' and (v_tec is null or b.technician_id = v_tec)
      group by b.technician_id, b.product_id
    ), claves as (
      select t, p from ent union select t, p from ven union select t, p from baj
    )
    select c.t, c.p, pr.name, sp.unit_price, sp.commission, sp.active, coalesce(e.q, 0)::numeric, coalesce(v.q, 0)::numeric,
           (coalesce(e.q, 0) - coalesce(v.q, 0) - coalesce(b.q, 0))::numeric, coalesce(b.q, 0)::numeric
    from claves c
    join public.products pr on pr.id = c.p
    join public.sales_products sp on sp.product_id = c.p
    left join ent e on e.t = c.t and e.p = c.p
    left join ven v on v.t = c.t and v.p = c.p
    left join baj b on b.t = c.t and b.p = c.p
    order by pr.name;
end;
$$;

-- ------------------------------- Registrar una baja -------------------------------
-- p: { id (lo pone la pantalla: si se reintenta el guardado no se duplica), technician_id, product_id, quantity, reason, notes, baja_date, proof_path, proof_name }
create or replace function public.registrar_baja_tecnico(p jsonb) returns public.tecnico_bajas language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := coalesce(nullif(p->>'id', '')::uuid, gen_random_uuid());
  v_tec uuid := nullif(p->>'technician_id', '')::uuid;
  v_prod uuid := nullif(p->>'product_id', '')::uuid;
  v_cant int := nullif(p->>'quantity', '')::int;
  v_motivo text := p->>'reason';
  v_nota text := nullif(btrim(coalesce(p->>'notes', '')), '');
  v_hoy date := (now() at time zone 'America/Bogota')::date;
  v_fecha date;
  v_ruta text := nullif(btrim(coalesce(p->>'proof_path', '')), '');
  v_nom text;
  v_stock numeric;
  v_baja public.tecnico_bajas;
begin
  if public.current_role() is null or public.current_role() not in ('admin', 'operador') then
    raise exception 'Solo el administrador o el operador pueden dar de baja inventario.';
  end if;
  if v_tec is null then raise exception 'Elige el técnico.'; end if;
  if v_prod is null then raise exception 'Elige el producto.'; end if;
  if v_cant is null or v_cant <= 0 then raise exception 'La cantidad debe ser mayor que cero.'; end if;
  if v_motivo is null or v_motivo not in ('Dañado', 'Derramado', 'Perdido', 'Vencido', 'Otro') then raise exception 'Elige el motivo de la baja.'; end if;
  if v_nota is null then raise exception 'Escribe qué pasó con el producto.'; end if;
  v_fecha := coalesce(nullif(p->>'baja_date', '')::date, v_hoy);
  if v_fecha > v_hoy then raise exception 'La fecha de la baja no puede ser futura.'; end if;
  if v_ruta is not null and split_part(v_ruta, '/', 1) <> v_tec::text then raise exception 'El soporte no corresponde a este técnico.'; end if;

  -- El mismo candado que usa registrar_venta(): una venta y una baja al tiempo no pueden gastar la misma unidad.
  perform pg_advisory_xact_lock(hashtextextended('ventas:' || v_tec::text, 0));

  select * into v_baja from public.tecnico_bajas where id = v_id;
  if found then return v_baja; end if;

  select name into v_nom from public.products where id = v_prod;
  if v_nom is null then raise exception 'Ese producto no existe.'; end if;
  v_stock := public.ventas_stock(v_tec, v_prod);
  if v_cant > v_stock then raise exception 'El técnico no tiene esa cantidad de % (tiene: %, a dar de baja: %).', v_nom, v_stock, v_cant; end if;

  insert into public.tecnico_bajas (id, consecutive, baja_date, technician_id, product_id, product_name, quantity, reason, notes, proof_path, proof_name, created_by, created_by_name)
  values (v_id, 'BAJ-' || lpad(nextval('public.tecnico_bajas_seq')::text, 6, '0'), v_fecha, v_tec, v_prod, v_nom, v_cant, v_motivo, v_nota,
          v_ruta, case when v_ruta is null then null else nullif(btrim(coalesce(p->>'proof_name', '')), '') end,
          auth.uid(), (select name from public.profiles where id = auth.uid()))
  returning * into v_baja;
  return v_baja;
end;
$$;

-- ------------------------------- Anular una baja -------------------------------
create or replace function public.anular_baja_tecnico(p_baja uuid, p_motivo text) returns public.tecnico_bajas language plpgsql security definer set search_path = public as $$
declare v_baja public.tecnico_bajas;
begin
  if public.current_role() is null or public.current_role() not in ('admin', 'operador') then raise exception 'Solo el administrador o el operador pueden anular una baja.'; end if;
  if nullif(btrim(coalesce(p_motivo, '')), '') is null then raise exception 'Escribe el motivo de la anulación.'; end if;
  update public.tecnico_bajas set status = 'Anulada', void_reason = btrim(p_motivo), voided_by = auth.uid(), voided_at = now()
  where id = p_baja and status = 'Activa'
  returning * into v_baja;
  if not found then raise exception 'La baja no existe o ya estaba anulada.'; end if;
  return v_baja;
end;
$$;

revoke all on function public.ventas_stock(uuid, uuid) from public, anon;
revoke all on function public.ventas_inventario(uuid) from public, anon;
revoke all on function public.registrar_baja_tecnico(jsonb) from public, anon;
revoke all on function public.anular_baja_tecnico(uuid, text) from public, anon;
grant execute on function public.ventas_inventario(uuid) to authenticated;
grant execute on function public.registrar_baja_tecnico(jsonb) to authenticated;
grant execute on function public.anular_baja_tecnico(uuid, text) to authenticated;

commit;

notify pgrst, 'reload schema';

-- Comprobación: 1 fila que debe decir 2 en "funciones_nuevas".
select count(*) as funciones_nuevas from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname in ('registrar_baja_tecnico', 'anular_baja_tecnico');
