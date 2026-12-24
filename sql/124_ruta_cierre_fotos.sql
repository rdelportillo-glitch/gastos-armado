-- ============================================================================
-- 124 · Mi ruta del día, cierre guiado: fotos de soporte
--
--  - Bucket privado "cierre-fotos" (solo JPG, máx. 5 MB por foto; la plataforma las reduce antes de subirlas).
--  - La carpeta de cada archivo es el id de la ficha del técnico: el técnico solo sube y ve las suyas; administrador, operador y consulta ven todas.
--  - Sin permisos de modificar ni borrar: la evidencia queda como se tomó.
--
-- No modifica datos existentes. Se puede correr más de una vez.
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cierre-fotos', 'cierre-fotos', false, 5242880, array['image/jpeg'])
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types, public = false;

drop policy if exists "cierre_fotos_select" on storage.objects;
drop policy if exists "cierre_fotos_insert" on storage.objects;
create policy "cierre_fotos_select" on storage.objects for select
  using (bucket_id = 'cierre-fotos' and (public.is_active_user() or (public.is_active_tecnico() and (storage.foldername(name))[1] = public.my_technician()::text)));
create policy "cierre_fotos_insert" on storage.objects for insert
  with check (bucket_id = 'cierre-fotos' and (public.current_role() in ('admin', 'operador') or (public.is_active_tecnico() and (storage.foldername(name))[1] = public.my_technician()::text)));

-- Comprobación: debe salir una fila (cierre-fotos, false).
select id, public from storage.buckets where id = 'cierre-fotos';
