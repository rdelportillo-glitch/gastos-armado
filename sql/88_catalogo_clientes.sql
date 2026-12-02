-- ============================================================================
-- 88 · Catálogo en PDF para compartir con los clientes (Instalación de TV → WhatsApp)
--
--  Crea el bucket PÚBLICO "catalogo" (máx. 10 MB; solo PDF). Público quiere decir que cualquier persona
--  que tenga el enlace puede ver el archivo sin iniciar sesión: es lo que se le envía al cliente.
--  Solo el administrador puede subir archivos. No se editan ni se borran: al cambiar el catálogo,
--  los enlaces que ya se enviaron siguen abriendo la versión anterior.
--
-- Solo agrega un bucket y políticas; no modifica ni borra datos. Se puede correr más de una vez.
-- Ejecutar ANTES de publicar la versión de la app que lo usa.
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('catalogo', 'catalogo', true, 10485760, array['application/pdf'])
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types, public = true;

drop policy if exists "catalogo_select" on storage.objects;
drop policy if exists "catalogo_insert" on storage.objects;
create policy "catalogo_select" on storage.objects for select
  using (bucket_id = 'catalogo' and public.current_role() = 'admin');
create policy "catalogo_insert" on storage.objects for insert
  with check (bucket_id = 'catalogo' and public.current_role() = 'admin');
-- Sin políticas de UPDATE ni DELETE.

notify pgrst, 'reload schema';

-- Comprobación (opcional): debe devolver una fila con public = true
-- select id, public from storage.buckets where id = 'catalogo';
