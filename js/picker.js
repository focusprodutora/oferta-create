/*
 * Janela "Escolher produto": busca no banco de produtos ou cadastra uma foto nova
 * (arquivo, Ctrl+V de imagem copiada ou link). Usada na tela Criar e em Várias ofertas.
 */
(function () {
  const OC = (window.OC = window.OC || {});
  const { escapeHtml: esc, toast } = OC.ui;

  /**
   * opts:
   *   produtos, categorias — listas já carregadas (produtos recebe o novo, se cadastrar)
   *   selecionadoId        — produto marcado
   *   nome                 — nome do item: ordena as sugestões e vira o nome do produto novo
   *   juntarCom            — escolhendo o segundo produto para juntar com este (nome); aí a foto nova
   *                          é cadastrada com o nome escrito na busca
   *   semId                — produto que não aparece (o que já está no item)
   *   onChoose(produto)
   */
  function open({ produtos, categorias = [], selecionadoId = null, nome = "", juntarCom = "", semId = null, onChoose }) {
    const local = { busca: "", categoriaId: "" };
    let ocupado = false;
    const modal = OC.ui.openModal({
      title: juntarCom ? `Juntar com “${juntarCom}”` : nome ? `Foto para “${nome}”` : "Escolher produto",
      wide: true,
      onClose: () => document.removeEventListener("paste", onPaste),
      body: `
        <div class="picker-tools">
          <input class="input" type="search" data-search placeholder="Buscar produto…" />
          <select class="input" data-cat>
            <option value="">Todas as categorias</option>
            ${categorias.map((c) => `<option value="${c.id}">${esc(c.nome)}</option>`).join("")}
          </select>
          <button class="btn btn-outline" type="button" data-upload>⇪ Enviar nova imagem</button>
          <input type="file" accept="image/png,image/jpeg,image/webp" hidden data-file />
        </div>
        <p class="muted small picker-hint">${juntarCom ? "Clique no segundo produto: as duas fotos ficam juntas, com um preço só. " : ""}Não está no banco? ${juntarCom ? "Escreva o nome dele na busca, copie" : "Copie"} a foto (no Google: botão direito → “Copiar imagem”) e aperte <strong>Ctrl+V</strong> aqui, ou cole o link da imagem. Ela é salva no banco${nome && !juntarCom ? ` como “${esc(nome)}”` : ""}${OC.recorte && OC.recorte.autoLigado() ? ", já sem o fundo branco" : ""}.</p>
        <p class="picker-status small" data-status hidden></p>
        <div class="product-grid picker-grid" data-grid></div>`,
    });
    const m = modal.el;
    const grid = m.querySelector("[data-grid]");
    const status = m.querySelector("[data-status]");
    const uploadBtn = m.querySelector("[data-upload]");
    const fileInput = m.querySelector("[data-file]");

    function list() {
      const q = local.busca.trim();
      let items = produtos.filter((p) => p.id !== semId && (!local.categoriaId || String(p.categoria_id) === local.categoriaId) && OC.ui.contem(p.nome, q));
      // sem busca: os mais parecidos com o nome do item primeiro
      if (!q && nome && OC.lista) {
        const score = new Map(items.map((p) => [p.id, OC.lista.similaridade(nome, p.nome)]));
        items = [...items].sort((a, b) => score.get(b.id) - score.get(a.id) || a.nome.localeCompare(b.nome, "pt-BR"));
      }
      grid.innerHTML = items.length
        ? items
            .map(
              (p) => `
          <button class="product-card ${p.id === selecionadoId ? "is-selected" : ""}" type="button" data-id="${p.id}">
            <span class="product-thumb checker"><img src="${esc(p.imagem_url)}" alt="" loading="lazy" crossorigin="anonymous" /></span>
            <span class="product-name">${esc(p.nome)}</span>
          </button>`
            )
            .join("")
        : `<div class="empty-hint muted small">${produtos.length ? "Nenhum produto com esse filtro." : "O banco de produtos está vazio. Envie uma imagem nova."}</div>`;
    }

    function choose(produto) {
      modal.close();
      onChoose(produto);
    }

    function setStatus(text, erro = false) {
      status.hidden = !text;
      status.textContent = text || "";
      status.classList.toggle("is-error", erro);
    }

    /** Cadastra a imagem como produto novo e já escolhe. */
    async function cadastrar(file) {
      if (ocupado) return;
      const nomeNovo = juntarCom ? local.busca.trim() : nome.trim() || OC.ui.nameFromFile(file.name);
      if (!nomeNovo) {
        setStatus("Escreva na busca o nome do produto novo e mande a foto de novo.", true);
        return search.focus();
      }
      ocupado = true;
      uploadBtn.disabled = true;
      try {
        if (file.type !== "image/png") file = await OC.data.toPngFile(file, file.name);
        if (OC.recorte && OC.recorte.autoLigado()) {
          setStatus("Tirando o fundo branco…");
          const r = await OC.recorte.removerFundoBranco(file).catch(() => null);
          if (r && r.removido) file = r.file;
        }
        if (!m.isConnected) return; // fechou a janela (ou escolheu outro produto): não cadastra
        setStatus("Salvando no banco de produtos…");
        const produto = await OC.data.createProduto({
          nome: nomeNovo,
          categoriaId: null,
          file,
        });
        produtos.push(produto);
        produtos.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
        toast(`"${produto.nome}" salvo no banco de produtos.`, "success");
        if (m.isConnected) choose(produto);
      } catch (error) {
        setStatus(error.message, true);
      } finally {
        ocupado = false;
        uploadBtn.disabled = false;
      }
    }

    async function cadastrarLink(link) {
      setStatus("Baixando a imagem do link…");
      try {
        const file = await OC.data.fetchImageFromUrl(link);
        if (m.isConnected) await cadastrar(file);
      } catch (error) {
        setStatus(error.message, true);
      }
    }

    function onPaste(event) {
      if (!m.isConnected) return document.removeEventListener("paste", onPaste);
      const imagens = [...(event.clipboardData?.files || [])].filter((f) => f.type.startsWith("image/"));
      if (imagens.length) {
        event.preventDefault();
        const f = imagens[0];
        cadastrar(f.name && f.name !== "image.png" ? f : new File([f], "produto-colado.png", { type: f.type }));
        return;
      }
      const text = (event.clipboardData?.getData("text") || "").trim();
      if (/^https?:\/\//i.test(text)) {
        event.preventDefault();
        cadastrarLink(text);
      }
    }
    document.addEventListener("paste", onPaste);

    grid.addEventListener("click", (event) => {
      const card = event.target.closest("[data-id]");
      if (card) choose(produtos.find((p) => p.id === card.dataset.id));
    });
    const search = m.querySelector("[data-search]");
    search.addEventListener("input", () => {
      local.busca = search.value;
      list();
    });
    m.querySelector("[data-cat]").addEventListener("change", (event) => {
      local.categoriaId = event.target.value;
      list();
    });
    uploadBtn.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", () => {
      const file = fileInput.files[0];
      fileInput.value = "";
      if (file) cadastrar(file);
    });

    list();
    search.focus();
    return modal;
  }

  OC.picker = { open };
})();
