-- ============================================================================
-- 127 · Instalación de TV en Atlántico: Biver recibe el 60 % del precio y el técnico el 40 %
--
--  Aplica a las instalaciones de Atlántico con fecha de servicio desde el 30/12/2026, en todos los estratos:
--        estrato 1:  cobra  $80.000 → a Biver $48.000   ·   cobra $112.000 → a Biver  $67.200
--        estrato 2:  cobra  $90.000 → a Biver $54.000   ·   cobra $126.000 → a Biver  $75.600
--        estrato 3:  cobra $100.000 → a Biver $60.000   ·   cobra $140.000 → a Biver  $84.000
--        estrato 4:  cobra $110.000 → a Biver $66.000   ·   cobra $154.000 → a Biver  $92.400
--        estrato 5:  cobra $120.000 → a Biver $72.000   ·   cobra $168.000 → a Biver $100.800
--        estrato 6:  cobra $130.000 → a Biver $78.000   ·   cobra $182.000 → a Biver $109.200
--  Los precios al cliente no cambian. Adicionales, rebajas y descuento se siguen repartiendo por mitades.
--  Los demás departamentos y las instalaciones de Atlántico hasta el 29/12/2026 quedan igual.
--
-- No modifica ninguna oferta ni ningún valor ya registrado. Todo o nada, y se puede correr más de una vez.
-- Requiere el sql 116. Ejecutar ANTES de publicar la versión de la app que lo usa.
-- ============================================================================

begin;

set local lock_timeout = '10s';

-- Porcentaje de la tarifa que recibe Biver en un departamento con reparto propio. null = el reparto de siempre.
create or replace function public.tv_pct_biver(p_departamento text, p_fecha date) returns numeric language sql immutable as $$
  select (case when translate(upper(btrim(coalesce(p_departamento, ''))), 'ÁÉÍÓÚáéíóú', 'AEIOUAEIOU') = 'ATLANTICO' and p_fecha >= date '2026-12-30' then 60 end)::numeric
$$;

-- Lo de Biver para la tarifa de un televisor, con porcentaje: solo cambia las tarifas fijas que ya se reconocían (sql/113).
create or replace function public.tv_biver_de_tarifa(p_valor numeric, p_estrato smallint, p_pct numeric) returns numeric language sql immutable as $$
  select case when p_pct is null or public.tv_biver_de_tarifa(p_valor, p_estrato) is null then public.tv_biver_de_tarifa(p_valor, p_estrato)
              else round(p_valor * p_pct / 100) end
$$;

-- Igual que el sql 116, con el porcentaje del departamento.
create or replace function public.tv_valor_biver(p_total numeric, p_base numeric, p_adic numeric, p_desc boolean, p_tvs jsonb, p_estrato smallint, p_pct numeric) returns numeric language sql immutable as $$
  with p as (
    select case when (case when jsonb_typeof(p_tvs) = 'array' then jsonb_array_length(p_tvs) else 0 end) >= 2 then p_tvs end as tvs
  ), t as (
    select p.tvs,
      case when p.tvs is null then 1 else jsonb_array_length(p.tvs) end as cuantos,
      case when p.tvs is null then public.tv_biver_de_tarifa(p_base, p_estrato, p_pct)
           else (select case when count(*) = count(x.parte) then sum(x.parte) end
                 from (select public.tv_biver_de_tarifa((e ->> 'base')::numeric, p_estrato, p_pct) as parte from jsonb_array_elements(p.tvs) e) x)
      end as tarifa
    from p
  )
  select (nullif(greatest(
            case when p_total > 0 then coalesce(t.tarifa + ceil((p_total - p_base) / 2.0),
                                                case when t.tvs is null then public.tv_biver_de_tarifa(p_total, p_estrato, p_pct) end) end,
          0), 0) - case when p_desc then 10000 * t.cuantos else 0 end)::numeric
  from t
$$;

-- Técnico: igual que en el sql 112, con el valor a Biver de su departamento y fecha.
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
     and new.valor_facturado is distinct from public.tv_valor_biver(new.valor_total, new.valor_base, new.valor_adicionales, new.descuento_cliente, new.televisores, new.estrato, public.tv_pct_biver(new.departamento, new.fecha_prog)) then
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

-- Comprobación (Atlántico desde el 30/12): en el estrato 3 debe mostrar 60000, 40000, 84000 y 56000.
select e as estrato,
       public.tv_valor_biver(10000 * (7 + e), 10000 * (7 + e), 0, false, null, e::smallint, public.tv_pct_biver('Atlántico', date '2026-12-30')) as biver_tv_pequeno,
       10000 * (7 + e) - public.tv_valor_biver(10000 * (7 + e), 10000 * (7 + e), 0, false, null, e::smallint, public.tv_pct_biver('Atlántico', date '2026-12-30')) as tecnico_tv_pequeno,
       public.tv_valor_biver(14000 * (7 + e), 14000 * (7 + e), 0, false, null, e::smallint, public.tv_pct_biver('Atlántico', date '2026-12-30')) as biver_tv_grande,
       14000 * (7 + e) - public.tv_valor_biver(14000 * (7 + e), 14000 * (7 + e), 0, false, null, e::smallint, public.tv_pct_biver('Atlántico', date '2026-12-30')) as tecnico_tv_grande
from generate_series(1, 6) e;
