-- ============================================================================
-- Histórico de asignación: llenar la columna valor_tv (valor de la instalación de TV) en las filas ya guardadas.
-- Al finalizar el día el valor quedaba en la fila del CSV (fila_csv) pero no en la columna valor_tv. Desde ahora se guarda en los dos;
-- este script copia el valor del CSV a la columna en lo que ya estaba guardado.
--
-- Solo toca filas que tienen valor_tv vacío y un número mayor que cero en la columna "VALOR INSTALACION DE TV" de su CSV (posición 28).
-- No cambia el CSV ni otras columnas, ni otras tablas. Incluye las filas anuladas (siguen sin contar en los reportes). Se puede correr más de una vez.
--
-- Al terminar muestra cuántas filas llenó y la suma de esos valores (0 filas si no había nada por llenar).
-- ============================================================================

with llenadas as (
  update public.assignment_history h
  set valor_tv = btrim(h.fila_csv ->> 28)::numeric
  where h.valor_tv is null
    and h.fila_csv is not null and jsonb_typeof(h.fila_csv) = 'array'
    and case when btrim(coalesce(h.fila_csv ->> 28, '')) ~ '^[0-9]+(\.[0-9]+)?$' then btrim(h.fila_csv ->> 28)::numeric > 0 else false end
  returning h.valor_tv
)
select count(*) as filas_llenadas, coalesce(sum(valor_tv), 0) as suma_valores
from llenadas;
