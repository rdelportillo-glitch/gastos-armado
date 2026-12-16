-- ============================================================================
-- 112 · Instalación de TV: tarifa por estrato
--
--  Los $100.000 y $140.000 pasan a ser la tarifa del estrato 3. Cada estrato suma o resta un 10 % de esa base,
--  y lo que se envía a Biver se mueve igual:
--     estrato 1:  $80.000 / $112.000   → a Biver $32.000 / $48.000
--     estrato 2:  $90.000 / $126.000   → a Biver $36.000 / $54.000
--     estrato 3: $100.000 / $140.000   → a Biver $40.000 / $60.000   (y los barrios sin estrato)
--     estrato 4: $110.000 / $154.000   → a Biver $44.000 / $66.000
--     estrato 5: $120.000 / $168.000   → a Biver $48.000 / $72.000
--     estrato 6: $130.000 / $182.000   → a Biver $52.000 / $78.000
--  El descuento al cliente no cambia ($20.000 menos; a Biver $10.000 menos, por televisor).
--
--  Qué hace:
--   1. Columna nueva tv_offers.estrato: con qué estrato se cotizó la instalación (vacío = tarifa base).
--   2. El control del valor a Biver que registra el técnico pasa a tener en cuenta ese estrato.
--      El técnico no puede cambiar el estrato.
--
-- No modifica ninguna oferta: las que ya tienen precio acordado siguen con el mismo. Todo o nada, y se puede correr más de una vez.
-- Requiere el sql 94. Ejecutar ANTES de publicar la versión de la app que lo usa.
-- ============================================================================

begin;

set local lock_timeout = '10s';

alter table public.tv_offers add column if not exists estrato smallint;
alter table public.tv_offers drop constraint if exists tv_offers_estrato_check;
alter table public.tv_offers add constraint tv_offers_estrato_check check (estrato between 1 and 6);

-- Lo de Biver para la tarifa de un televisor: la de su estrato o, si se acordó la base, la de la base. null = no es una tarifa fija.
create or replace function public.tv_biver_de_tarifa(p_valor numeric, p_estrato smallint) returns numeric language sql immutable as $$
  select (case p_valor
    when 10000 * (7 + coalesce(p_estrato, 3)) then 4000 * (7 + coalesce(p_estrato, 3))
    when 14000 * (7 + coalesce(p_estrato, 3)) then 6000 * (7 + coalesce(p_estrato, 3))
    when 100000 then 40000
    when 140000 then 60000
  end)::numeric
$$;

-- Valor a Biver según el valor acordado, los televisores y el estrato (null: sin tarifa fija, lo completa el operador).
create or replace function public.tv_valor_biver(p_total numeric, p_base numeric, p_adic numeric, p_desc boolean, p_tvs jsonb, p_estrato smallint) returns numeric language sql immutable as $$
  select case
    when (case when jsonb_typeof(p_tvs) = 'array' then jsonb_array_length(p_tvs) else 0 end) < 2 then
      (coalesce(public.tv_biver_de_tarifa(p_total, p_estrato),
                case when p_total = coalesce(p_base, 0) or p_total = coalesce(p_base, 0) + coalesce(p_adic, 0) then public.tv_biver_de_tarifa(p_base, p_estrato) end)
       - case when p_desc then 10000 else 0 end)::numeric
    else (
      select case
        when count(*) = count(x.parte) and (p_total = coalesce(p_base, 0) or p_total = coalesce(p_base, 0) + coalesce(p_adic, 0))
          then sum(x.parte) - case when p_desc then 10000 * count(*) else 0 end
      end::numeric
      from (
        select public.tv_biver_de_tarifa((t ->> 'base')::numeric, p_estrato) as parte
        from jsonb_array_elements(p_tvs) t
      ) x
    )
  end
$$;

-- Técnico: igual que en el sql 94, con el valor a Biver de su estrato. estrato no está en las columnas permitidas.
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
     and new.valor_facturado is distinct from public.tv_valor_biver(new.valor_total, new.valor_base, new.valor_adicionales, new.descuento_cliente, new.televisores, new.estrato) then
    raise exception 'El técnico no puede editar el valor enviado a Biver: es un valor fijo.';
  end if;
  -- Ya registrada: solo se puede adjuntar el soporte (no cambiar lo reportado)
  if coalesce(old.ejecucion, 'Pendiente') <> 'Pendiente' and (to_jsonb(new) - soporte) is distinct from (to_jsonb(old) - soporte) then
    raise exception 'La instalación ya tiene resultado registrado: solo el operador puede corregirlo.';
  end if;
  return new;
end;
$$;

commit;

notify pgrst, 'reload schema';

-- Comprobación: debe mostrar la tabla de tarifas de arriba.
select e as estrato,
       10000 * (7 + e) as tv_pequeno, public.tv_valor_biver(10000 * (7 + e), 10000 * (7 + e), 0, false, null, e::smallint) as biver_pequeno,
       14000 * (7 + e) as tv_grande,  public.tv_valor_biver(14000 * (7 + e), 14000 * (7 + e), 0, false, null, e::smallint) as biver_grande
from generate_series(1, 6) e;
