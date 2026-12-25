# Oferta Create

Ferramenta web que gera artes de ofertas para supermercado em segundos. Envie o template de fundo, escolha a imagem do produto no banco, digite nome e preço e baixe a arte pronta em 1080×1920 (Story). Sem editar, posicionar ou escrever no Canva: automatize as ofertas do dia.

## Usar online

O app está publicado em **https://focusprodutora.github.io/oferta-create/** (só entra quem tem usuário criado no Supabase). Como publicar e configurar: [`docs/GITHUB-PAGES.md`](docs/GITHUB-PAGES.md).

## Como rodar no computador

O app é HTML, CSS e JavaScript puros: não precisa instalar nada.

1. Configure o Supabase seguindo [`docs/SUPABASE.md`](docs/SUPABASE.md) (só na primeira vez).
2. Copie `config.example.js` para `config.local.js` e preencha `SUPABASE_URL` e `SUPABASE_ANON_KEY`.
3. Abra o `index.html` no Chrome ou Edge.

> 🔒 **Segurança:** `config.local.js` e `.env` estão no `.gitignore` e nunca devem ir para o repositório. Use apenas a chave pública (anon/publishable) do Supabase, nunca a `service_role`.

## Estrutura

```
index.html            Página única do app
sw.js                 Cache local das imagens do Supabase (economiza tráfego)
config.example.js     Modelo de configuração (sem chaves)
css/styles.css        Tema dark (paleta Focus)
js/config.js          Lê e valida o config.local.js
js/auth.js            Cliente Supabase e login da equipe
js/data.js            Produtos, categorias e templates (tabelas + Storage)
js/render.js          Desenho da arte 1080×1920 no canvas (prévia e exportação)
js/lista.js           "Colar lista": lê nome + preço por linha e acha o produto no banco
js/recorte.js         Tira o fundo branco das fotos de produto no envio (no navegador)
js/picker.js          Janela "Escolher produto" (busca no banco, envio, Ctrl+V de imagem ou link)
js/observacao.js      Campo Observação: texto personalizado ou datas de validade
js/juntar.js          Junta dois produtos num item só (duas fotos, um nome e um preço)
js/duvidas.js         Janela "Qual é o produto?": a lista não diz a marca e a pessoa escolhe
js/cadastro-lista.js  "Cadastrar por lista": acha o que falta no banco e cadastra foto por foto
js/pdf.js             PDF para imprimir: A4 (1 oferta por folha) e A5 (2 por folha)
js/app.js             Inicialização e rotas (#/, #/template/:id, #/criar, #/arte, #/lote, #/artes)
js/views/             Telas
supabase/setup.sql    Tabelas, buckets e permissões
docs/SUPABASE.md      Guia passo a passo do Supabase
docs/GITHUB-PAGES.md  Publicação no GitHub Pages
.github/workflows/    Deploy automático (gera o config a partir dos Secrets)
```

## Etapas

- [x] 1. Estrutura, configuração local, login e tema
- [x] 2. Script e guia do Supabase
- [x] 3. Tela principal: templates (com marcação de áreas) e banco de produtos
- [x] 4. Criar oferta: até 6 produtos, título, observação e pré-visualização
- [x] 5. Arte pronta: PNG/JPG 1080×1920 e "copiar imagem + abrir WhatsApp Web"
- [x] 6. Várias ofertas: cola a lista uma vez, escolhe os produtos de cada arte e gera todas de uma vez

## Economia de tráfego (limite do Supabase)

O plano gratuito do Supabase tem limite de tráfego por mês. Para gastar pouco:

- **Cache local (`sw.js`):** cada imagem de produto e de template é baixada do Supabase **uma vez só por navegador**. Depois disso, vem do cache do próprio computador. Funciona no site publicado (https) e em `localhost`, mas não abrindo o `index.html` direto pelo arquivo.
- **Imagens leves no envio:** o PNG do produto é reduzido para no máximo 1000 px, e o template é salvo em 1080×1920 em JPG de alta qualidade (quando isso deixa o arquivo menor).
- **Cache de 1 ano** nos arquivos novos, já que cada arquivo tem nome único e nunca muda.
