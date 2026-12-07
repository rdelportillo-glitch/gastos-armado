-- ============================================================================
-- 98 · Comercial → Hoja de ruta: carga la del plan de implementación del área comercial (diciembre 2026 a noviembre 2027).
-- Se guarda en assignment_settings (clave "comercial_hoja_ruta"), que ya existe: la ven administrador, operador y consulta, y la cambia el administrador.
-- Si ya hay una hoja de ruta guardada NO la toca (se puede correr más de una vez sin perder lo editado). No modifica ni borra otros datos.
-- ============================================================================

insert into public.assignment_settings (key, value)
values ('comercial_hoja_ruta', $hoja$
{
  "titulo": "En 90 días se prueba; desde el mes 4 se escala",
  "subtitulo": "Hoja de ruta por frente de trabajo, diciembre 2026 a noviembre 2027",
  "fases": [
    { "id": "f1", "nombre": "Días 1-30", "etapa": "Arranque" },
    { "id": "f2", "nombre": "Días 31-60", "etapa": "Pilotos" },
    { "id": "f3", "nombre": "Días 61-90", "etapa": "Ajuste" },
    { "id": "f4", "nombre": "Meses 4-6", "etapa": "Escalar" },
    { "id": "f5", "nombre": "Meses 7-12", "etapa": "Expandir" }
  ],
  "frentes": [
    { "id": "r1", "nombre": "Instalación TV" },
    { "id": "r2", "nombre": "Técnicos/Home" },
    { "id": "r3", "nombre": "WhatsApp" },
    { "id": "r4", "nombre": "Empresas B2B" },
    { "id": "r5", "nombre": "Nuevas líneas" }
  ],
  "celdas": {
    "r1|f1": "Sondeo precios y paquetes", "r1|f2": "Oferta WhatsApp en 1 ciudad", "r1|f3": "Ajuste de precios y guion", "r1|f4": "Todas las ciudades", "r1|f5": "Instalaciones menores",
    "r2|f1": "Medir piloto FullFresh", "r2|f2": "Piloto con 6 a 8 técnicos", "r2|f3": "Catálogo de 20 a 30 ref.", "r2|f4": "Todos los técnicos", "r2|f5": "Biver Home ≥ 20 % ingreso",
    "r3|f1": "Línea corp. + WhatsApp", "r3|f2": "PBX en la nube y guiones", "r3|f3": "Elegir proveedor API", "r3|f4": "API + bot de agenda", "r3|f5": "≥ 50 % ventas por WhatsApp",
    "r4|f1": "Lista de 30 empresas", "r4|f2": "Carta de presentación", "r4|f3": "Primeras reuniones", "r4|f4": "Ejecutivo B2B y 2 pilotos", "r4|f5": "3 a 5 contratos",
    "r5|f1": "Priorizar con el mapa", "r5|f2": "Diseñar lavado de muebles", "r5|f3": "Piloto lavado y retiro", "r5|f4": "Plan de cuidado en tienda", "r5|f5": "Reparación y otras marcas"
  },
  "corte": { "fase": "f3", "texto": "Día 90: revisión de pilotos y decisión de escalar" }
}
$hoja$::jsonb)
on conflict (key) do nothing;

-- Comprobación (solo lectura): debe salir una fila con 5 fases y 5 frentes.
select key, value ->> 'titulo' as titulo, jsonb_array_length(value -> 'fases') as fases, jsonb_array_length(value -> 'frentes') as frentes
from public.assignment_settings
where key = 'comercial_hoja_ruta';
