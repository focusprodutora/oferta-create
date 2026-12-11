-- =====================================================================
-- Correção 001 — "permission denied for table templates/produtos/categorias"
-- Só é necessária para quem rodou o setup.sql antes desta correção.
-- (O setup.sql atual já inclui estas linhas.)
-- Cole no SQL Editor do Supabase e clique em "Run".
-- =====================================================================

grant usage on schema public to authenticated;
grant select, insert, update, delete
  on public.categorias, public.produtos, public.templates
  to authenticated;
grant usage, select on all sequences in schema public to authenticated;
