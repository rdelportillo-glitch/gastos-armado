-- ============================================================================
-- 107 · Maestros → Causales: columna "Aplica para auditoría"
--
--  · causales.aplica_auditoria: si está marcada, los servicios que Extreme cierre con esa causal salen en Monitoreos → Auditorías para llamar al cliente.
--    Arranca marcada en las tres que ya se auditan (CLIENTE CANCELA, NO ARMADO POR NOVEDAD, ARMADO CON NOVEDAD) y desmarcada en las demás.
--  · cancel_audits solo aceptaba esas tres causales (sql/104). Las demás se auditan con: Causal confirmada · Causal no confirmada · No contesta.
--    "Causal no confirmada" exige comentario, igual que "Técnico canceló" y "Novedad no confirmada".
--
--  Requiere sql/84 y sql/104. No borra ni modifica auditorías. Se puede correr más de una vez (no pisa lo que se haya marcado después en Maestros).
-- ============================================================================

begin;

alter table public.causales add column if not exists aplica_auditoria boolean;
update public.causales
set aplica_auditoria = (translate(upper(btrim(name)), 'ÁÉÍÓÚáéíóú', 'AEIOUAEIOU') in ('CLIENTE CANCELA', 'NO ARMADO POR NOVEDAD', 'ARMADO CON NOVEDAD'))
where aplica_auditoria is null;
alter table public.causales alter column aplica_auditoria set default false;
alter table public.causales alter column aplica_auditoria set not null;

alter table public.cancel_audits drop constraint if exists cancel_audits_causal_resultado;
alter table public.cancel_audits add constraint cancel_audits_causal_resultado check (
  (causal = 'CLIENTE CANCELA' and resultado in ('Cliente canceló', 'Técnico canceló', 'No contesta'))
  or (causal in ('NO ARMADO POR NOVEDAD', 'ARMADO CON NOVEDAD') and resultado in ('Novedad confirmada', 'Novedad no confirmada', 'No contesta'))
  or (causal not in ('CLIENTE CANCELA', 'NO ARMADO POR NOVEDAD', 'ARMADO CON NOVEDAD') and btrim(causal) <> '' and resultado in ('Causal confirmada', 'Causal no confirmada', 'No contesta'))
);
alter table public.cancel_audits drop constraint if exists cancel_audits_resultado_nota;
alter table public.cancel_audits add constraint cancel_audits_resultado_nota check (
  resultado not in ('Técnico canceló', 'Novedad no confirmada', 'Causal no confirmada') or coalesce(btrim(nota), '') <> ''
);

commit;

notify pgrst, 'reload schema';

-- Comprobación: las causales que quedan marcadas para auditoría.
select name as causal_que_se_audita from public.causales where aplica_auditoria order by name;
