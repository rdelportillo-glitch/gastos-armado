-- ============================================================================
-- 116 · Instalación de TV: adicionales, rebajas y descuento se reparten por mitades entre Biver y el técnico
--
-- Lo de Biver = lo de la tarifa del estrato
--             + la mitad de lo que se cobre por encima de la tarifa (adicionales)
--             − la mitad de lo que se rebaje a mano por debajo de la tarifa
--             − $10.000 por televisor si hay descuento al cliente.
-- Ejemplo (estrato 4, TV de más de 55", desmonte, descuento, acordado $180.000): 74.000 + 13.000 − 10.000 = $77.000.
--
-- No modifica ninguna oferta ni ningún valor ya registrado. Se puede correr más de una vez.
-- Requiere el sql 113. Ejecutar ANTES de publicar la versión de la app que lo usa.
-- ============================================================================

begin;

set local lock_timeout = '10s';

create or replace function public.tv_valor_biver(p_total numeric, p_base numeric, p_adic numeric, p_desc boolean, p_tvs jsonb, p_estrato smallint) returns numeric language sql immutable as $$
  with p as (
    select case when (case when jsonb_typeof(p_tvs) = 'array' then jsonb_array_length(p_tvs) else 0 end) >= 2 then p_tvs end as tvs
  ), t as (
    select p.tvs,
      case when p.tvs is null then 1 else jsonb_array_length(p.tvs) end as cuantos,
      case when p.tvs is null then public.tv_biver_de_tarifa(p_base, p_estrato)
           else (select case when count(*) = count(x.parte) then sum(x.parte) end
                 from (select public.tv_biver_de_tarifa((e ->> 'base')::numeric, p_estrato) as parte from jsonb_array_elements(p.tvs) e) x)
      end as tarifa
    from p
  )
  select (nullif(greatest(
            case when p_total > 0 then coalesce(t.tarifa + ceil((p_total - p_base) / 2.0),
                                                case when t.tvs is null then public.tv_biver_de_tarifa(p_total, p_estrato) end) end,
          0), 0) - case when p_desc then 10000 * t.cuantos else 0 end)::numeric
  from t
$$;

commit;

notify pgrst, 'reload schema';

-- Comprobación: debe mostrar 77000, 74000, 89000 y 64000.
select public.tv_valor_biver(180000, 154000, 30000, true,  null, 4::smallint) as servicio_5314450_77000,
       public.tv_valor_biver(154000, 154000, 0,     false, null, 4::smallint) as solo_instalacion_74000,
       public.tv_valor_biver(184000, 154000, 30000, false, null, 4::smallint) as con_desmonte_89000,
       public.tv_valor_biver(154000, 154000, 0,     true,  null, 4::smallint) as con_descuento_64000;
