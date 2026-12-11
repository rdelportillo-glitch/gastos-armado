-- ============================================================================
-- 101 · Viático Biver: valor del kilómetro propio de una zona equivalente
-- Viático Biver = Km × valor del kilómetro. El valor general (inicia en $ 2.000) se cambia en la plataforma; esta columna guarda el de las zonas
-- que se pagan distinto (vacío = usa el general). No modifica datos. Se puede correr más de una vez. Requiere sql/14.
-- ============================================================================

alter table public.geo_zones add column if not exists valor_km numeric;
alter table public.geo_zones drop constraint if exists geo_zones_valor_km_check;
alter table public.geo_zones add constraint geo_zones_valor_km_check check (valor_km is null or valor_km >= 0);

-- Comprobación: debe devolver 1 fila
select column_name, data_type from information_schema.columns where table_schema = 'public' and table_name = 'geo_zones' and column_name = 'valor_km';
