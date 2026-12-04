-- ============================================================================
-- 94 · Instalación de TV → varios televisores del mismo cliente
--
--  1) Columna nueva tv_offers.televisores: solo se llena cuando son dos o más (pulgadas, tarifa y adicionales de cada uno).
--     Las columnas de siempre (valor_total, valor_base, valor_adicionales, tiempo_min) guardan la suma.
--  2) El descuento va por cada televisor: con descuento, cada uno se cobra $20.000 menos y a Biver se envían $10.000 menos
--     (el de $100.000 queda en $80.000). A Biver va la suma de lo de cada uno ($40.000 el de $100.000 y $60.000 el de $140.000).
--  3) Los controles de la base (valor cobrado y valor a Biver) usan esas reglas.
--
-- Requiere el sql 86. No borra ni modifica datos existentes. Se puede correr más de una vez.
-- Ejecutar ANTES de publicar la versión de la app que lo usa.
-- ============================================================================

alter table public.tv_offers add column if not exists televisores jsonb;
alter table public.tv_offers drop constraint if exists tv_offers_televisores_check;
alter table public.tv_offers add constraint tv_offers_televisores_check
  check (televisores is null or jsonb_typeof(televisores) = 'array');

-- Valor a Biver según el valor acordado y los televisores (null: sin tarifa fija, lo completa el operador).
create or replace function public.tv_valor_biver(p_total numeric, p_base numeric, p_adic numeric, p_desc boolean, p_tvs jsonb) returns numeric language sql immutable as $$
  select case
    when coalesce(jsonb_typeof(p_tvs), '') <> 'array' then public.tv_valor_biver(p_total, p_base, p_adic, p_desc)
    when jsonb_array_length(p_tvs) < 2 then public.tv_valor_biver(p_total, p_base, p_adic, p_desc)
    else (
      select case
        when count(*) = count(x.parte) and (p_total = coalesce(p_base, 0) or p_total = coalesce(p_base, 0) + coalesce(p_adic, 0))
          then sum(x.parte) - case when p_desc then 10000 * count(*) else 0 end
      end::numeric
      from (
        select case (t ->> 'base')::numeric when 100000 then 40000 when 140000 then 60000 end as parte
        from jsonb_array_elements(p_tvs) t
      ) x
    )
  end
$$;

-- Valor que se le cobra al cliente según los televisores (null: sin valor acordado).
create or replace function public.tv_valor_a_cobrar(p_total numeric, p_desc boolean, p_tvs jsonb) returns numeric language sql immutable as $$
  select case when p_total > 0 then greatest(p_total - case when p_desc then 20000 *
    case when coalesce(jsonb_typeof(p_tvs), '') = 'array' then greatest(jsonb_array_length(p_tvs), 1) else 1 end else 0 end, 0) end::numeric
$$;

-- Operador y técnico: el valor cobrado solo puede ser el que corresponde (igual que en el sql 86, contando los televisores).
create or replace function public.tv_offers_guard_cobro() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.current_role() in ('operador', 'tecnico')
     and new.valor_cobrado is distinct from old.valor_cobrado
     and new.valor_cobrado is not null
     and new.valor_cobrado is distinct from public.tv_valor_a_cobrar(new.valor_total, new.descuento_cliente, new.televisores) then
    raise exception 'Solo el administrador puede modificar el valor cobrado.';
  end if;
  return new;
end;
$$;
-- El disparador trg_tv_offers_guard_cobro (sql 86) ya apunta a esta función: no hay que recrearlo.

-- Técnico: igual que en el sql 86, con el valor a Biver que tiene en cuenta los televisores. televisores no está en las columnas permitidas.
create or replace function public.tv_offers_guard_tecnico() returns trigger language plpgsql security definer set search_path = public as $$
declare
  permitidas text[] := array['ejecucion', 'tecnico_id', 'convertido_en_casa', 'valor_cobrado', 'valor_facturado', 'cobro_metodo', 'comprobante_ref', 'reclamo',
    'ejecucion_at', 'ejecucion_by', 'ejecucion_nota', 'soporte_pago_path', 'soporte_pago_nombre', 'soporte_pago_at', 'soporte_pago_by', 'updated_at'];
  soporte text[] := array['soporte_pago_path', 'soporte_pago_nombre', 'soporte_pago_at', 'soporte_pago_by', 'updated_at'];
begin
  if not public.is_active_tecnico() then return new; end if; -- administrador y operador: sin restricción en esta función
  if (to_jsonb(new) - permitidas) is distinct from (to_jsonb(old) - permitidas) then
    raise exception 'El técnico solo puede registrar el resultado, el cobro y el soporte de pago de la instalación.';
  end if;
  if new.tecnico_id is distinct from old.tecnico_id and new.tecnico_id is distinct from public.my_technician() then
    raise exception 'El técnico solo puede registrarse a sí mismo en la instalación.';
  end if;
  if new.valor_facturado is distinct from old.valor_facturado
     and new.valor_facturado is not null
     and new.valor_facturado is distinct from public.tv_valor_biver(new.valor_total, new.valor_base, new.valor_adicionales, new.descuento_cliente, new.televisores) then
    raise exception 'El técnico no puede editar el valor enviado a Biver: es un valor fijo.';
  end if;
  -- Ya registrada: solo se puede adjuntar el soporte (no cambiar lo reportado)
  if coalesce(old.ejecucion, 'Pendiente') <> 'Pendiente' and (to_jsonb(new) - soporte) is distinct from (to_jsonb(old) - soporte) then
    raise exception 'La instalación ya tiene resultado registrado: solo el operador puede corregirlo.';
  end if;
  return new;
end;
$$;

notify pgrst, 'reload schema';

-- Comprobación (opcional): dos televisores de $100.000 con descuento → debe salir 160000 y 60000
-- select public.tv_valor_a_cobrar(200000, true, '[{"base":100000},{"base":100000}]'::jsonb) as cobrar,
--        public.tv_valor_biver(200000, 200000, 0, true, '[{"base":100000},{"base":100000}]'::jsonb) as biver;
