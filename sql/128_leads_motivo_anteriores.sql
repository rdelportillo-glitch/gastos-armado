-- Leads: conversaciones anteriores que quedaron sin motivo porque el resultado se escogía en el paso «Cierre».
-- Con el motivo quedan bien clasificadas en «¿Por qué escribe?». No borra nada y se puede correr más de una vez:
-- solo toca los registros de la lista que sigan con ese resultado y sin motivo.

-- Sin cobertura (Cali, Pereira y Santa Marta)
update public.comercial_leads
   set motivo = 'No prestamos el servicio en el departamento', updated_at = now()
 where numero in (39, 40, 44, 49, 59) and resultado = 'Sin cobertura' and coalesce(motivo, '') = '';

-- No prestamos el servicio: no quedó anotado cuál pedían (se puede completar después desde la plataforma)
update public.comercial_leads
   set motivo = 'Servicio que no ofrecemos: sin especificar', updated_at = now()
 where numero in (19, 89) and resultado = 'No prestamos el servicio' and coalesce(motivo, '') = '';

-- Cómo quedaron
select 'LD-' || lpad(numero::text, 5, '0') as registro, fecha, departamento, ciudad, resultado, motivo
  from public.comercial_leads
 where numero in (19, 39, 40, 44, 49, 59, 89)
 order by numero;
