-- ============================================================================
-- 90 · Personal: nombre y parentesco del contacto de emergencia
--  Agrega technicians.family_contact_name y technicians.family_contact_relationship (texto, opcionales).
--  El telefono del familiar ya existia (sql/34). No modifica datos existentes ni permisos (RLS).
--  Se puede correr mas de una vez. Ejecutar ANTES de publicar la version de la app que usa estos campos
--  (si no, guardar una persona falla porque las columnas no existen).
-- ============================================================================
alter table public.technicians add column if not exists family_contact_name text;
alter table public.technicians add column if not exists family_contact_relationship text;

notify pgrst, 'reload schema';

-- Comprobacion (opcional): deben salir las dos columnas
-- select column_name from information_schema.columns where table_name = 'technicians' and column_name like 'family_contact%';
