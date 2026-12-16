-- ============================================================================
-- 111 · Seguridad: un usuario desactivado deja de tener acceso también en la base de datos
--
--  Hasta ahora, desactivar a alguien en Usuarios lo sacaba de la app, pero current_role() seguía devolviendo su rol,
--  y muchos permisos solo preguntan por el rol: con su contraseña podía leer y modificar información por fuera de la app.
--
--  Cambia dos cosas, nada más:
--   1. current_role() devuelve 'inactivo' cuando el usuario está desactivado. Ningún permiso acepta ese valor.
--   2. La lista de usuarios de la empresa la ven los usuarios activos; uno desactivado solo ve su propia ficha
--      (la app la necesita para decirle que está inactivo).
--
--  No toca datos. Los usuarios activos quedan exactamente igual. Si se vuelve a activar a alguien, recupera su acceso solo.
--  Todo o nada, y se puede correr más de una vez. Para devolverlo, ver al final.
-- ============================================================================

begin;

set local lock_timeout = '10s';

create or replace function public."current_role"()
returns text
language sql stable security definer set search_path = public as $$
  select case when active then role else 'inactivo' end from public.profiles where id = auth.uid();
$$;

drop policy if exists "profiles_select_authenticated" on public.profiles;
create policy "profiles_select_authenticated" on public.profiles for select
  using (
    (select auth.role()) = 'authenticated'
    and (id = (select auth.uid()) or coalesce((select public."current_role"()), '') not in ('cliente', 'inactivo'))
  );

commit;

notify pgrst, 'reload schema';

-- Comprobación, y de paso para que revises: estas son TODAS las cuentas con permisos de administrador u operador.
-- Si ves alguna que no conozcas, avísame.
select name as nombre, username as usuario, role as rol,
       case when active then 'Activo: con acceso' else 'Desactivado: sin acceso' end as estado,
       created_at::date as creada
from public.profiles
where role in ('admin', 'operador')
order by active desc, role, created_at;

-- ----------------------------------------------------------------------------
-- Solo si hay que devolverlo a como estaba, correr esto (sin los guiones):
--
--   begin;
--   create or replace function public."current_role"()
--   returns text language sql stable security definer as
--     'select role from public.profiles where id = auth.uid()';
--   drop policy if exists "profiles_select_authenticated" on public.profiles;
--   create policy "profiles_select_authenticated" on public.profiles for select
--     using ((select auth.role()) = 'authenticated' and (id = (select auth.uid()) or coalesce((select public."current_role"()), '') <> 'cliente'));
--   commit;
-- ----------------------------------------------------------------------------
