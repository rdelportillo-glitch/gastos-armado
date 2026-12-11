-- ============================================================================
-- 100 · Instalación de TV: auditar también las instalaciones REALIZADAS
-- La auditoría solo aceptaba los resultados de una instalación no realizada; se agregan los de una realizada:
-- Conforme, Inconforme, Le cobraron un valor diferente y No se la instalaron ("No contesta" ya existía).
-- No modifica datos. Se puede correr más de una vez. Requiere sql/80.
-- ============================================================================

alter table public.tv_auditorias drop constraint if exists tv_auditorias_resultado_check;
alter table public.tv_auditorias add constraint tv_auditorias_resultado_check
  check (resultado in ('Lo realizó por aparte', 'No lo realizó', 'No contesta', 'Conforme', 'Inconforme', 'Le cobraron un valor diferente', 'No se la instalaron'));

-- Comprobación: debe devolver 1 fila que incluya 'Conforme'
select pg_get_constraintdef(oid) as resultados_permitidos from pg_constraint where conname = 'tv_auditorias_resultado_check';
