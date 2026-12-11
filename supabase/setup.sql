-- =====================================================================
-- Oferta Create — configuração do banco e do Storage no Supabase
-- Cole tudo no SQL Editor do Supabase e clique em "Run".
-- Pode rodar de novo sem problema: o script não duplica nada.
-- =====================================================================

-- ---------- Tabelas ---------------------------------------------------

create table if not exists public.categorias (
  id         bigint generated always as identity primary key,
  nome       text not null unique check (char_length(trim(nome)) > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.produtos (
  id           uuid primary key default gen_random_uuid(),
  nome         text not null check (char_length(trim(nome)) > 0),
  categoria_id bigint references public.categorias (id) on delete set null,
  imagem_path  text not null,               -- caminho do PNG no bucket "produtos"
  created_at   timestamptz not null default now()
);
create index if not exists produtos_nome_idx      on public.produtos (lower(nome));
create index if not exists produtos_categoria_idx on public.produtos (categoria_id);

create table if not exists public.templates (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null check (char_length(trim(nome)) > 0),
  imagem_path text not null,                -- caminho da imagem no bucket "templates"
  -- Áreas marcadas sobre o fundo (em pixels de 1080x1920) e cores do texto:
  -- { "produtos":   {"x":..,"y":..,"w":..,"h":..},
  --   "titulo":     {...} | null,
  --   "observacao": {...} | null,
  --   "cores": {"nome":"#..","preco":"#..","titulo":"#..","observacao":"#.."} }
  layout      jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

-- ---------- Categorias iniciais ---------------------------------------

insert into public.categorias (nome) values
  ('Açougue'), ('Bebidas'), ('Frios e Laticínios'), ('Higiene'), ('Hortifruti'),
  ('Limpeza'), ('Mercearia'), ('Padaria'), ('Peixaria')
on conflict (nome) do nothing;

-- ---------- Acesso pela API: só o papel "authenticated" (usuário logado) --
-- Projetos novos do Supabase não liberam tabelas novas para a API
-- automaticamente; sem estes GRANTs aparece "permission denied for table".
-- O papel "anon" (sem login) continua sem acesso nenhum.

grant usage on schema public to authenticated;
grant select, insert, update, delete
  on public.categorias, public.produtos, public.templates
  to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- ---------- Segurança (RLS): só usuários logados leem e escrevem -------

alter table public.categorias enable row level security;
alter table public.produtos   enable row level security;
alter table public.templates  enable row level security;

do $$
declare t text;
begin
  foreach t in array array['categorias', 'produtos', 'templates'] loop
    execute format('drop policy if exists "equipe_select" on public.%I', t);
    execute format('drop policy if exists "equipe_insert" on public.%I', t);
    execute format('drop policy if exists "equipe_update" on public.%I', t);
    execute format('drop policy if exists "equipe_delete" on public.%I', t);
    execute format('create policy "equipe_select" on public.%I for select to authenticated using (true)', t);
    execute format('create policy "equipe_insert" on public.%I for insert to authenticated with check (true)', t);
    execute format('create policy "equipe_update" on public.%I for update to authenticated using (true) with check (true)', t);
    execute format('create policy "equipe_delete" on public.%I for delete to authenticated using (true)', t);
  end loop;
end $$;

-- ---------- Storage: buckets de imagens --------------------------------
-- Buckets públicos para leitura (necessário para desenhar as imagens na arte).
-- Envio, troca e exclusão de arquivos: só usuários logados.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('produtos',  'produtos',  true, 5242880,  array['image/png']),
  ('templates', 'templates', true, 10485760, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set
  public             = excluded.public,
  file_size_limit    = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "oc_equipe_select" on storage.objects;
drop policy if exists "oc_equipe_insert" on storage.objects;
drop policy if exists "oc_equipe_update" on storage.objects;
drop policy if exists "oc_equipe_delete" on storage.objects;

create policy "oc_equipe_select" on storage.objects for select to authenticated
  using (bucket_id in ('produtos', 'templates'));
create policy "oc_equipe_insert" on storage.objects for insert to authenticated
  with check (bucket_id in ('produtos', 'templates'));
create policy "oc_equipe_update" on storage.objects for update to authenticated
  using (bucket_id in ('produtos', 'templates'))
  with check (bucket_id in ('produtos', 'templates'));
create policy "oc_equipe_delete" on storage.objects for delete to authenticated
  using (bucket_id in ('produtos', 'templates'));
