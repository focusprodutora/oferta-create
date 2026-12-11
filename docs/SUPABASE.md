# Configurando o Supabase para o Oferta Create

Faça isso **uma vez**. Depois, qualquer computador que tiver o projeto e um `config.local.js` preenchido usa os mesmos produtos e templates.

Tempo estimado: 10 minutos.

---

## 1. Criar a conta e o projeto

1. Acesse <https://supabase.com> e clique em **Start your project**. Dá para entrar com a conta do GitHub.
2. Clique em **New project** e preencha:
   - **Name:** `oferta-create`
   - **Database Password:** clique em *Generate a password* e guarde num lugar seguro (o app **não** usa essa senha, mas você pode precisar dela no futuro).
   - **Region:** `South America (São Paulo)`
   - **Plan:** Free
3. Clique em **Create new project** e espere 1–2 minutos até o projeto ficar pronto.

## 2. Criar as tabelas, os buckets e as permissões

1. No menu da esquerda, abra **SQL Editor**.
2. Clique em **New query** (ou no `+`).
3. Abra o arquivo [`supabase/setup.sql`](../supabase/setup.sql) deste projeto, copie **todo** o conteúdo e cole no editor.
4. Clique em **Run**. O resultado esperado é `Success. No rows returned`.

> Se aparecer o aviso **"Potential issue detected… destructive operations"**, clique em **Run query**. O aviso aparece por causa das linhas `drop policy if exists`: elas só removem as permissões criadas por este mesmo script (para recriá-las sem duplicar). Nenhuma tabela, imagem ou dado é apagado.

O que isso criou:

| Item | Para que serve |
|---|---|
| Tabela `categorias` | Filtros dos produtos (já vem com Açougue, Bebidas, Limpeza…) |
| Tabela `produtos` | Nome, categoria e imagem PNG de cada produto |
| Tabela `templates` | Fundos das artes e as áreas marcadas (produtos, título, observação) |
| Bucket `produtos` | Arquivos PNG dos produtos (até 5 MB cada) |
| Bucket `templates` | Imagens dos fundos (PNG/JPG/WebP, até 10 MB cada) |
| Políticas (RLS) | Só quem está logado consegue ler, cadastrar, editar ou apagar |

> As imagens dos buckets ficam acessíveis por link direto (isso é necessário para montar a arte). São fotos de produto e fundos de divulgação, então não há dado sensível ali. Os cadastros (tabelas) só aparecem para quem faz login.

## 3. Bloquear cadastro de novas contas

Assim ninguém consegue criar uma conta sozinho usando a chave pública.

1. Abra **Authentication → Sign In / Providers**.
2. Desligue **Allow new users to sign up**.
3. Clique em **Save changes**.

(O provedor **Email** continua ligado. É ele que permite o login.)

## 4. Criar o login da equipe

1. Abra **Authentication → Users**.
2. Clique em **Add user → Create new user**.
3. Preencha o **e-mail** e uma **senha** para a equipe.
4. Marque **Auto Confirm User**.
5. Clique em **Create user**.

Esse e-mail e senha são os usados na tela de login do Oferta Create.

## 5. Pegar a URL e a chave pública

1. Abra **Project Settings** (engrenagem) → **Data API** e copie a **Project URL** (algo como `https://abcd1234.supabase.co`).
2. Em **Project Settings → API Keys**, copie a chave **pública**:
   - `anon` `public` (começa com `eyJ…`), **ou**
   - `publishable` (começa com `sb_publishable_…`).

> ⚠️ **Nunca** use a chave `service_role` ou `secret`. Ela ignora todas as permissões e dá acesso total ao banco.

## 6. Criar o `config.local.js`

Na pasta do projeto, faça uma cópia do modelo:

```powershell
Copy-Item config.example.js config.local.js
```

Abra o `config.local.js` e cole os valores:

```js
window.OFERTA_CREATE_CONFIG = {
  SUPABASE_URL: "https://abcd1234.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOi...",
};
```

O `config.local.js` está no `.gitignore`: ele **não** vai para o GitHub.

## 7. Abrir o app

Dê dois cliques no `index.html` (Chrome ou Edge). Deve aparecer a tela de login. Entre com o usuário do passo 4.

---

### Problemas comuns

| Mensagem | O que fazer |
|---|---|
| "Configuração necessária" | O `config.local.js` não existe, está com outro nome ou com campos vazios. |
| "E-mail ou senha incorretos" | Confira o usuário em **Authentication → Users**. |
| "Este usuário ainda não foi confirmado" | Crie o usuário de novo marcando **Auto Confirm User**. |
| "Sem conexão com o Supabase" | Confira a internet e se o `SUPABASE_URL` está certo. Projetos Free ficam pausados após 7 dias sem uso: entre no painel do Supabase e clique em **Restore project**. |
