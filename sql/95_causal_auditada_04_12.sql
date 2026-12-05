-- ============================================================================
-- Histórico de asignación del 04/12/2026: 24 registros quedaron como Realizado con la causal auditada vacía (se finalizó el día sin auditarlos).
-- Se copia la causal de Extreme a la causal auditada. Desde ahora el cierre del día ya no archiva nada con causal de Extreme sin auditar.
--
-- Solo toca filas del histórico de ese día que: no están anuladas, tienen resultado "Realizado", NO tienen causal auditada, SÍ tienen causal de Extreme
-- y son de los 8 servicios revisados. Pone causal_auditada = causal_extreme y, si la fila trae su CSV guardado (fila_csv), también la columna
-- "Causal auditada" (posición 29). No cambia el resultado ni otras columnas, ni otras tablas. Se puede correr más de una vez.
--
-- Al terminar muestra lo que cambió por servicio: deben ser 8 filas que suman 24 registros.
-- (Si se corre otra vez no muestra filas, porque ya no queda nada por corregir.)
-- ============================================================================

with corregidas as (
  update public.assignment_history h
  set causal_auditada = h.causal_extreme,
      fila_csv = case
        when h.fila_csv is not null and jsonb_typeof(h.fila_csv) = 'array' and jsonb_array_length(h.fila_csv) > 29
          then jsonb_set(h.fila_csv, '{29}', to_jsonb(h.causal_extreme))   -- posición 29 = columna "Causal auditada" del CSV de Carga
        else h.fila_csv
      end
  where h.day = date '2026-12-04'
    and not h.anulado
    and h.resultado = 'Realizado'
    and btrim(coalesce(h.causal_auditada, '')) = ''
    and btrim(coalesce(h.causal_extreme, '')) <> ''
    and h.servicio in ('5286678', '5286801', '5286880', '5288096', '5289279', '5290108', '5290699', '5298996')
  returning h.servicio, h.causal_auditada
)
select servicio, causal_auditada, count(*) as registros
from corregidas
group by servicio, causal_auditada
order by servicio;
