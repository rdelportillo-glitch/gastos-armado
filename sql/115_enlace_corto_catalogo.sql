-- ============================================================================
-- 115 · Enlace corto del catálogo (…/catalogo)
--
--  Crea la función catalogo_actual(): devuelve SOLO el nombre del PDF del catálogo vigente, para que el enlace corto
--  lo pueda abrir sin iniciar sesión. El PDF ya es público (sql/88); no se expone nada más de la configuración.
--
--  No modifica datos. Se puede correr más de una vez. Ejecutar ANTES de publicar la versión de la app que lo usa.
-- ============================================================================

create or replace function public.catalogo_actual() returns text
language sql stable security definer set search_path = public as $$
  select value #>> '{catalogo,path}' from public.assignment_settings where key = 'tv_config'
$$;

revoke all on function public.catalogo_actual() from public;
grant execute on function public.catalogo_actual() to anon, authenticated;

notify pgrst, 'reload schema';

-- Comprobación: debe devolver el nombre del PDF cargado (vacío si todavía no hay catálogo).
select public.catalogo_actual() as catalogo_vigente;
