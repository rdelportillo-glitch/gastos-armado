-- Gastos: campo Presupuesto (Operaciones o Comercial). Los gastos anteriores y los automáticos (banco, viáticos, inventario) quedan sin presupuesto.
-- Se puede correr más de una vez. No borra ni cambia datos.
alter table public.expenses add column if not exists budget text;
alter table public.expenses drop constraint if exists expenses_budget_check;
alter table public.expenses add constraint expenses_budget_check check (budget is null or budget in ('Operaciones', 'Comercial'));

notify pgrst, 'reload schema';

-- Debe mostrar una fila: budget
select column_name from information_schema.columns where table_schema = 'public' and table_name = 'expenses' and column_name = 'budget';
