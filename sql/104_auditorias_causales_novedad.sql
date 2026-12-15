-- ============================================================================
-- 104 · Monitoreos → Auditorías: además de "CLIENTE CANCELA", auditar los cierres de Extreme con causal
--       "NO ARMADO POR NOVEDAD" y "ARMADO CON NOVEDAD".
--  · cancel_audits.causal: qué causal se auditó. Las auditorías que ya existen quedan como CLIENTE CANCELA.
--  · Respuestas permitidas por causal:
--      CLIENTE CANCELA         → Cliente canceló · Técnico canceló · No contesta   (igual que hoy)
--      las dos de novedad      → Novedad confirmada · Novedad no confirmada · No contesta
--  · "Técnico canceló" y "Novedad no confirmada" exigen comentario (qué dijo el cliente).
--  · La alerta no cambia: solo la genera "Técnico canceló".
-- No borra ni modifica auditorías. Se puede correr más de una vez. Requiere sql/84.
-- ============================================================================

begin;

alter table public.cancel_audits add column if not exists causal text not null default 'CLIENTE CANCELA';

-- Las reglas de sql/84 sobre "resultado" no tienen nombre fijo: se quitan por su contenido y se vuelven a crear con nombre.
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.cancel_audits'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%resultado%'
  loop
    execute format('alter table public.cancel_audits drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.cancel_audits add constraint cancel_audits_causal_resultado check (
  (causal = 'CLIENTE CANCELA' and resultado in ('Cliente canceló', 'Técnico canceló', 'No contesta'))
  or (causal in ('NO ARMADO POR NOVEDAD', 'ARMADO CON NOVEDAD') and resultado in ('Novedad confirmada', 'Novedad no confirmada', 'No contesta'))
);
alter table public.cancel_audits add constraint cancel_audits_resultado_nota check (
  resultado not in ('Técnico canceló', 'Novedad no confirmada') or coalesce(btrim(nota), '') <> ''
);

commit;

notify pgrst, 'reload schema';

-- Comprobación: debe devolver las dos reglas nuevas.
select conname as regla from pg_constraint
where conrelid = 'public.cancel_audits'::regclass and conname in ('cancel_audits_causal_resultado', 'cancel_audits_resultado_nota')
order by conname;
