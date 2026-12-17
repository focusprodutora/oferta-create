# Publicando o Oferta Create no GitHub Pages

O site fica em **https://focusprodutora.github.io/oferta-create/** e é atualizado sozinho a cada merge na `main` (workflow `.github/workflows/pages.yml`).

## Como a segurança funciona

- O endereço é aberto, mas quem entra só vê a tela de login. Produtos, categorias e templates só aparecem para quem tem usuário criado no Supabase (RLS).
- A `SUPABASE_URL` e a `SUPABASE_ANON_KEY` **não ficam no repositório**. Elas ficam nos *Secrets* do GitHub, e o `config.local.js` é gerado só no pacote publicado.
- A chave anon/publishable aparece para quem abre o código da página no navegador. Isso é normal e esperado: ela não dá acesso a nada sem login.
- O deploy **falha de propósito** se alguém colocar a chave `service_role`/`secret` no lugar da anon.

## Configuração (uma vez só)

### 1. Secrets do repositório

No GitHub: **Settings → Secrets and variables → Actions → New repository secret**. Crie os dois:

| Nome | Valor |
|---|---|
| `SUPABASE_URL` | a mesma URL do seu `config.local.js` |
| `SUPABASE_ANON_KEY` | a mesma chave anon/publishable do seu `config.local.js` |

### 2. Ativar o Pages

**Settings → Pages → Build and deployment → Source: GitHub Actions.**

Depois, em **Actions → Deploy GitHub Pages → Run workflow** para publicar a primeira vez (ou faça um merge na `main`).

### 3. Supabase: só usuários liberados

1. **Authentication → Sign In / Providers**: desligue **Allow new users to sign up** (veja o passo 3 do [`SUPABASE.md`](SUPABASE.md)). Sem isso, qualquer pessoa poderia criar conta direto pela API.
2. **Authentication → Users → Add user**: crie o usuário de cada pessoa da equipe.
3. **Authentication → URL Configuration**:
   - *Site URL*: `https://focusprodutora.github.io/oferta-create/`
   - *Redirect URLs*: adicione o mesmo endereço.

Para tirar o acesso de alguém, apague o usuário em **Authentication → Users**.

## Problemas comuns

- **O deploy falhou em "Montar o site"**: abra o log. A mensagem diz se falta um secret ou se a chave errada (secret/service_role) foi usada.
- **O site mostra o aviso de configuração**: os secrets estão vazios ou o deploy ainda não rodou depois de criá-los. Rode o workflow de novo.
- **A tela não mudou depois do merge**: espere o workflow terminar (aba Actions) e aperte **Ctrl+F5**.
