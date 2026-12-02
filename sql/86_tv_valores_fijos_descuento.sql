-- ============================================================================
-- 86 · Instalación de TV: valores fijos y descuento al cliente
--
--  1) Columna nueva tv_offers.descuento_cliente (el cliente paga $20.000 menos; a Biver se envían $10.000 menos).
--     La marca el operador o el administrador; el técnico no puede cambiarla.
--  2) Valor cobrado: solo el administrador lo puede modificar. Operador y técnico solo pueden dejar el valor acordado
--     (menos el descuento si aplica).
--  3) Valor enviado a Biver: para el técnico es fijo ($40.000 si el acordado es $100.000 y $60.000 si es $140.000;
--     $10.000 menos con descuento).
--  4) El precio de TV grande en la configuración pasa de $120.000 a $140.000.
--
-- Se puede correr más de una vez. No modifica las ofertas ya registradas.
-- ============================================================================

alter table public.tv_offers add column if not exists descuento_cliente boolean not null default false;

-- Valor a Biver según el valor acordado (null: no es de los dos precios).
create or replace function public.tv_valor_biver(p_total numeric, p_base numeric, p_adic numeric, p_desc boolean) returns numeric language sql immutable as $$
  select (case
    when p_total = 100000 then 40000
    when p_total = 140000 then 60000
    when p_total = coalesce(p_base, 0) + coalesce(p_adic, 0) and p_base = 100000 then 40000
    when p_total = coalesce(p_base, 0) + coalesce(p_adic, 0) and p_base = 140000 then 60000
  end - case when p_desc then 10000 else 0 end)::numeric
$$;

-- Valor que se le cobra al cliente (null: sin valor acordado).
create or replace function public.tv_valor_a_cobrar(p_total numeric, p_desc boolean) returns numeric language sql immutable as $$
  select case when p_total > 0 then greatest(p_total - case when p_desc then 20000 else 0 end, 0) end::numeric
$$;

-- Operador y técnico: el valor cobrado solo puede ser el que corresponde (el administrador no tiene esta restricción).
create or replace function public.tv_offers_guard_cobro() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.current_role() in ('operador', 'tecnico')
     and new.valor_cobrado is distinct from old.valor_cobrado
     and new.valor_cobrado is not null
     and new.valor_cobrado is distinct from public.tv_valor_a_cobrar(new.valor_total, new.descuento_cliente) then
    raise exception 'Solo el administrador puede modificar el valor cobrado.';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_tv_offers_guard_cobro on public.tv_offers;
create trigger trg_tv_offers_guard_cobro before update on public.tv_offers for each row execute function public.tv_offers_guard_cobro();

-- Técnico: igual que en el sql 46, más el valor a Biver fijo. descuento_cliente no está en las columnas permitidas.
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
     and new.valor_facturado is distinct from public.tv_valor_biver(new.valor_total, new.valor_base, new.valor_adicionales, new.descuento_cliente) then
    raise exception 'El técnico no puede editar el valor enviado a Biver: es un valor fijo.';
  end if;
  -- Ya registrada: solo se puede adjuntar el soporte (no cambiar lo reportado)
  if coalesce(old.ejecucion, 'Pendiente') <> 'Pendiente' and (to_jsonb(new) - soporte) is distinct from (to_jsonb(old) - soporte) then
    raise exception 'La instalación ya tiene resultado registrado: solo el operador puede corregirlo.';
  end if;
  return new;
end;
$$;
-- El disparador trg_tv_offers_guard_tecnico (sql 45) ya apunta a esta función: no hay que recrearlo.

-- Precio de TV grande: $140.000 (solo si la configuración guardada tiene $120.000).
update public.assignment_settings
   set value = jsonb_set(value, '{valorMayor}', '140000'::jsonb), updated_at = now()
 where key = 'tv_config' and value ->> 'valorMayor' = '120000';

-- Comprobación (opcional):
-- select column_name from information_schema.columns where table_schema = 'public' and table_name = 'tv_offers' and column_name = 'descuento_cliente';
-- select value ->> 'valorMenor' as menor, value ->> 'valorMayor' as mayor from public.assignment_settings where key = 'tv_config';
