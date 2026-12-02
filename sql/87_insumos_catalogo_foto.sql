-- ============================================================================
-- 87 · Insumos: marca "Aplica para catálogo" y foto del insumo
--
--  1) products.in_catalog (por defecto ninguno aplica) y products.photo_path (ruta de la foto vigente).
--  2) Bucket privado "insumos-fotos" (máx. 5 MB; JPG, PNG o WEBP). Las ven los usuarios activos (administrador, operador, consulta);
--     solo el administrador sube fotos. No se editan ni se borran: al cambiar o quitar la foto, la anterior queda guardada.
--
-- Solo agrega columnas, un bucket y políticas; no modifica ni borra datos. Se puede correr más de una vez.
-- Ejecutar ANTES de publicar la versión de la app que lo usa.
-- ============================================================================

alter table public.products add column if not exists in_catalog boolean not null default false;
alter table public.products add column if not exists photo_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('insumos-fotos', 'insumos-fotos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types, public = false;

drop policy if exists "insumos_fotos_select" on storage.objects;
drop policy if exists "insumos_fotos_insert" on storage.objects;
create policy "insumos_fotos_select" on storage.objects for select
  using (bucket_id = 'insumos-fotos' and public.is_active_user());
create policy "insumos_fotos_insert" on storage.objects for insert
  with check (bucket_id = 'insumos-fotos' and public.current_role() = 'admin');
-- Sin políticas de UPDATE ni DELETE.

notify pgrst, 'reload schema';

-- Comprobación (opcional): debe devolver 2
-- select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'products' and column_name in ('in_catalog', 'photo_path');
