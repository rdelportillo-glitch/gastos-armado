-- ============================================================================
-- 103 · Auditorías de Instalación de TV: validación del descuento con el técnico
--
--  Después de que la auditoría propone un descuento (con su valor), se habla con el técnico y se decide si el descuento
--  APLICA o NO APLICA, siempre con un comentario que lo justifique.
--
--  Columnas nuevas en tv_auditorias:
--    validacion_tecnico      'Aplica' | 'No aplica' | null (null = por validar con el técnico)
--    validacion_comentario   justificación (obligatoria cuando hay validación)
--    validado_por / validado_por_nombre / validado_at   quién y cuándo (los pone la base de datos)
--
--  Reglas (las hace cumplir la base de datos):
--    · Solo se valida un descuento propuesto (aplica_descuento = true) y la justificación no puede ir vacía.
--    · Si después de validar se cambia el valor del descuento o se quita, la validación se borra sola (había sido sobre otro valor).
--    · Corregir solo la validación NO cambia quién hizo la auditoría ni su fecha.
--
--  El técnico no lee esta tabla (sql/80), así que la justificación es interna. Las auditorías que ya existen quedan «por validar».
--  No borra ni modifica datos existentes. Se puede correr más de una vez. Requiere sql/80 y sql/81.
-- ============================================================================

alter table public.tv_auditorias add column if not exists validacion_tecnico text;
alter table public.tv_auditorias add column if not exists validacion_comentario text;
alter table public.tv_auditorias add column if not exists validado_por uuid references public.profiles(id);
alter table public.tv_auditorias add column if not exists validado_por_nombre text;
alter table public.tv_auditorias add column if not exists validado_at timestamptz;

alter table public.tv_auditorias drop constraint if exists tv_auditorias_validacion;
alter table public.tv_auditorias add constraint tv_auditorias_validacion check (
  validacion_tecnico is null
  or (validacion_tecnico in ('Aplica', 'No aplica') and aplica_descuento and length(btrim(coalesce(validacion_comentario, ''))) > 0)
);

create or replace function public.tv_auditorias_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare
  solo_validacion boolean := false;
  cambio_validacion boolean := false;
begin
  if tg_op = 'UPDATE' then
    cambio_validacion := (new.validacion_tecnico is distinct from old.validacion_tecnico) or (new.validacion_comentario is distinct from old.validacion_comentario);
    solo_validacion := cambio_validacion and not ((new.resultado, new.aplica_descuento, new.valor, new.comentarios) is distinct from (old.resultado, old.aplica_descuento, old.valor, old.comentarios));
    -- Si cambió el descuento (o su valor) y la validación no se tocó en esta misma edición, la validación anterior ya no vale.
    if (new.aplica_descuento is distinct from old.aplica_descuento or new.valor is distinct from old.valor) and not cambio_validacion then
      new.validacion_tecnico := null;
      new.validacion_comentario := null;
      cambio_validacion := true;
    end if;
  else
    cambio_validacion := new.validacion_tecnico is not null;
  end if;

  -- Quién y cuándo auditó: solo cuando hay una persona con sesión (la copia de monitoreos conserva su auditor) y no se está corrigiendo únicamente la validación.
  if auth.uid() is not null and not solo_validacion then
    new.auditado_por := auth.uid();
    new.auditado_por_nombre := (select name from public.profiles where id = auth.uid());
    new.auditado_at := now();
  end if;

  -- Quién y cuándo validó con el técnico.
  if new.validacion_tecnico is null then
    new.validacion_comentario := null;
    new.validado_por := null; new.validado_por_nombre := null; new.validado_at := null;
  elsif cambio_validacion and auth.uid() is not null then
    new.validado_por := auth.uid();
    new.validado_por_nombre := (select name from public.profiles where id = auth.uid());
    new.validado_at := now();
  end if;
  return new;
end $$;

notify pgrst, 'reload schema';

-- Comprobación (opcional): debe devolver 5 filas
-- select column_name from information_schema.columns where table_schema = 'public' and table_name = 'tv_auditorias'
--   and column_name in ('validacion_tecnico', 'validacion_comentario', 'validado_por', 'validado_por_nombre', 'validado_at');
