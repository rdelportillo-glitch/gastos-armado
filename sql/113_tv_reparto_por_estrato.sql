-- ============================================================================
-- 113 · Instalación de TV: el técnico gana lo mismo en todos los estratos + cuánto pagaría quien lo hace por su cuenta
--
--  1) El técnico se queda con $60.000 (TV hasta 55") y $80.000 (TV de más de 55") sea cual sea el estrato.
--     Toda la diferencia de precio, hacia arriba o hacia abajo, es de Biver:
--        estrato 1:  cobra  $80.000 → a Biver $20.000   ·   cobra $112.000 → a Biver  $32.000
--        estrato 2:  cobra  $90.000 → a Biver $30.000   ·   cobra $126.000 → a Biver  $46.000
--        estrato 3:  cobra $100.000 → a Biver $40.000   ·   cobra $140.000 → a Biver  $60.000
--        estrato 4:  cobra $110.000 → a Biver $50.000   ·   cobra $154.000 → a Biver  $74.000
--        estrato 5:  cobra $120.000 → a Biver $60.000   ·   cobra $168.000 → a Biver  $88.000
--        estrato 6:  cobra $130.000 → a Biver $70.000   ·   cobra $182.000 → a Biver $102.000
--     El descuento al cliente no cambia ($20.000 menos; a Biver $10.000 menos, por televisor).
--  2) Columnas nuevas en tv_calls para guardar qué contestó quien dice "Lo hago yo mismo" a la pregunta
--     «¿Cuánto estaría dispuesto a pagar para que se lo dejemos instalado?».
--
-- No modifica ninguna oferta ni ningún valor ya registrado. Todo o nada, y se puede correr más de una vez.
-- Requiere el sql 112. Ejecutar ANTES de publicar la versión de la app que lo usa.
-- ============================================================================

begin;

set local lock_timeout = '10s';

-- Lo de Biver para la tarifa de un televisor: precio del estrato menos lo del técnico. null = no es una tarifa fija.
create or replace function public.tv_biver_de_tarifa(p_valor numeric, p_estrato smallint) returns numeric language sql immutable as $$
  select (case p_valor
    when 10000 * (7 + coalesce(p_estrato, 3)) then p_valor - 60000
    when 14000 * (7 + coalesce(p_estrato, 3)) then p_valor - 80000
    when 100000 then 40000
    when 140000 then 60000
  end)::numeric
$$;

alter table public.tv_calls add column if not exists dispuesto_respuesta text;
alter table public.tv_calls add column if not exists dispuesto_pagar numeric;
alter table public.tv_calls drop constraint if exists tv_calls_dispuesto_check;
alter table public.tv_calls add constraint tv_calls_dispuesto_check check (
  (dispuesto_respuesta is null and dispuesto_pagar is null)
  or (dispuesto_respuesta = 'Dio un valor' and dispuesto_pagar is not null and dispuesto_pagar > 0)
  or (dispuesto_respuesta in ('No pagaría nada', 'No quiso decir') and dispuesto_pagar is null)
);

commit;

notify pgrst, 'reload schema';

-- Comprobación: debe mostrar 60000 y 80000 en las dos columnas del técnico, en todos los estratos.
select e as estrato,
       10000 * (7 + e) as tv_pequeno, public.tv_valor_biver(10000 * (7 + e), 10000 * (7 + e), 0, false, null, e::smallint) as biver_pequeno,
       10000 * (7 + e) - public.tv_valor_biver(10000 * (7 + e), 10000 * (7 + e), 0, false, null, e::smallint) as tecnico_pequeno,
       14000 * (7 + e) as tv_grande,  public.tv_valor_biver(14000 * (7 + e), 14000 * (7 + e), 0, false, null, e::smallint) as biver_grande,
       14000 * (7 + e) - public.tv_valor_biver(14000 * (7 + e), 14000 * (7 + e), 0, false, null, e::smallint) as tecnico_grande
from generate_series(1, 6) e;
