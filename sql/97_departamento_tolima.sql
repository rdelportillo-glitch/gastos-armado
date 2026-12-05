-- ============================================================================
-- 97 · Registros guardados con el código "TO" en lugar de TOLIMA
--
--  Jamar trae el departamento como código y "TO" no estaba en la lista de la plataforma, así que quedó escrito "TO".
--  Este script lo cambia por TOLIMA donde se guardó el departamento del servicio. No borra nada ni toca otros departamentos.
--  Se puede correr más de una vez.
-- ============================================================================

-- Carga y Asignación
update public.services set departamento_externo = 'TOLIMA' where upper(btrim(departamento_externo)) = 'TO';
update public.services set asig = jsonb_set(asig, '{depto}', '"TOLIMA"') where upper(btrim(asig->>'depto')) = 'TO';

-- Histórico de asignación: el registro y la fila guardada del CSV (la columna DPTO es la octava)
update public.assignment_history set departamento = 'TOLIMA' where upper(btrim(departamento)) = 'TO';
update public.assignment_history set fila_csv = jsonb_set(fila_csv, '{7}', '"TOLIMA"')
 where jsonb_typeof(fila_csv) = 'array' and upper(btrim(fila_csv->>7)) = 'TO';

-- Módulos que copian el departamento del servicio
update public.tv_offers set departamento = 'TOLIMA' where upper(btrim(departamento)) = 'TO';
update public.preventive_calls set departamento = 'TOLIMA' where upper(btrim(departamento)) = 'TO';
update public.cancel_audits set departamento = 'TOLIMA' where upper(btrim(departamento)) = 'TO';
update public.cierre_extreme set departamento = 'TOLIMA' where upper(btrim(departamento)) = 'TO';
update public.quejas_incumplimiento set departamento = 'TOLIMA' where upper(btrim(departamento)) = 'TO';

-- Revisión: deben salir ceros
select 'carga' as tabla, count(*) as quedan from public.services where upper(btrim(departamento_externo)) = 'TO' or upper(btrim(asig->>'depto')) = 'TO'
union all select 'histórico', count(*) from public.assignment_history where upper(btrim(departamento)) = 'TO' or upper(btrim(fila_csv->>7)) = 'TO'
union all select 'instalación de TV', count(*) from public.tv_offers where upper(btrim(departamento)) = 'TO';
