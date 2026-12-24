/*
 * Tela principal: Templates (fundos) e Banco de produtos.
 */
(function () {
  const OC = (window.OC = window.OC || {});
  const { escapeHtml: esc, toast } = OC.ui;

  const state = { categorias: [], produtos: [], templates: [], busca: "", categoriaId: "" };
  let viewEl = null;
  // a pessoa pode trocar de tela enquanto algo ainda carrega ou salva
  const naTela = () => Boolean(viewEl && viewEl.querySelector("#products-list"));

  /* ---------- Render ---------- */

  function render() {
    viewEl = OC.ui.setView(`
      <section class="page">
        <div class="section">
          <div class="section-head">
            <div>
              <h2>1. Templates <span class="muted">(fundo da arte)</span></h2>
              <p class="muted small">Envie o fundo pronto (1080×1920) e marque onde entram os produtos, o título e a observação.</p>
            </div>
            <span class="pill" id="templates-count">…</span>
          </div>
          <div class="template-row" id="templates-list">
            <button class="dropzone dropzone-tall" type="button" id="btn-upload-template">
              <span class="dropzone-icon" aria-hidden="true">⇪</span>
              <strong>Enviar template</strong>
              <span class="muted small">PNG/JPG 1080×1920</span>
            </button>
            <div class="empty-hint muted small">Carregando…</div>
          </div>
          <input type="file" id="template-file" accept="image/png,image/jpeg,image/webp" hidden />
        </div>

        <div class="section">
          <div class="section-head">
            <div>
              <h2>2. Banco de produtos</h2>
              <p class="muted small">Imagens para reutilizar nas ofertas. Fundo branco é tirado automaticamente no envio.</p>
            </div>
            <div class="section-tools">
              <input class="input" type="search" id="product-search" placeholder="Buscar produto…" />
              <select class="input" id="product-filter"><option value="">Todas as categorias</option></select>
              <button class="btn btn-outline" type="button" id="btn-cadastro-lista">📋 Cadastrar por lista</button>
              <button class="btn btn-outline" type="button" id="btn-upload-products">⇪ Enviar imagens</button>
            </div>
          </div>
          <div class="product-grid" id="products-list">
            <div class="empty-hint muted small">Carregando…</div>
          </div>
        </div>
      </section>`);

    const fileInput = viewEl.querySelector("#template-file");
    viewEl.querySelector("#btn-upload-template").addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", () => onTemplateFile(fileInput));

    const search = viewEl.querySelector("#product-search");
    search.value = state.busca;
    search.addEventListener("input", () => {
      state.busca = search.value;
      renderProdutos();
    });
    const filter = viewEl.querySelector("#product-filter");
    filter.addEventListener("change", () => {
      state.categoriaId = filter.value;
      renderProdutos();
    });
    viewEl.querySelector("#btn-upload-products").addEventListener("click", openUploadModal);
    const btnLista = viewEl.querySelector("#btn-cadastro-lista");
    btnLista.disabled = true; // só depois de carregar o banco: senão tudo pareceria "faltando"
    btnLista.addEventListener("click", () =>
      OC.cadastroLista.open({
        produtos: state.produtos,
        categorias: state.categorias,
        onSalvo(produto) {
          state.produtos.push(produto);
          state.produtos.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
          renderProdutos();
        },
      })
    );

    viewEl.querySelector("#products-list").addEventListener("click", (event) => {
      const card = event.target.closest(".product-card");
      if (card) openEditModal(state.produtos.find((p) => p.id === card.dataset.id));
    });

    loadAll();
  }

  async function loadAll() {
    try {
      const [categorias, produtos, templates] = await Promise.all([
        OC.data.listCategorias(),
        OC.data.listProdutos(),
        OC.data.listTemplates(),
      ]);
      Object.assign(state, { categorias, produtos, templates });
      const btnLista = document.getElementById("btn-cadastro-lista");
      if (btnLista) btnLista.disabled = false;
    } catch (error) {
      if (!naTela()) return;
      viewEl.querySelector("#templates-count").textContent = "…";
      viewEl.querySelectorAll("#templates-list .template-card, #templates-list .empty-hint").forEach((el) => el.remove());
      OC.ui.falhaAoCarregar(viewEl.querySelector("#products-list"), error.message, render);
      return;
    }
    if (!naTela()) return;
    renderTemplates();
    renderFilter();
    renderProdutos();
  }

  function categoriaNome(id) {
    const c = state.categorias.find((cat) => cat.id === id);
    return c ? c.nome : "Sem categoria";
  }

  function categoriaOptions(selectedId, { includeEmpty = true } = {}) {
    return (
      (includeEmpty ? `<option value="">Sem categoria</option>` : "") +
      state.categorias
        .map((c) => `<option value="${c.id}" ${String(c.id) === String(selectedId) ? "selected" : ""}>${esc(c.nome)}</option>`)
        .join("")
    );
  }

  function renderTemplates() {
    const list = viewEl.querySelector("#templates-list");
    const n = state.templates.length;
    viewEl.querySelector("#templates-count").textContent = `${n} template${n === 1 ? "" : "s"}`;
    list.querySelectorAll(".template-card, .empty-hint").forEach((el) => el.remove());
    if (!n) {
      list.insertAdjacentHTML("beforeend", `<div class="empty-hint muted small">Nenhum template ainda.</div>`);
      return;
    }
    list.insertAdjacentHTML(
      "beforeend",
      state.templates
        .map((t) => {
          const pronto = t.layout && t.layout.produtos;
          return `
          <a class="template-card" href="#/template/${t.id}" title="Editar áreas de ${esc(t.nome)}">
            <img src="${esc(t.imagem_url)}" alt="" loading="lazy" crossorigin="anonymous" />
            <span class="template-name">${esc(t.nome)}</span>
            ${pronto ? "" : `<span class="tag tag-warn">Marcar áreas</span>`}
          </a>`;
        })
        .join("")
    );
  }

  function renderFilter() {
    if (!naTela()) return;
    const filter = viewEl.querySelector("#product-filter");
    filter.innerHTML =
      `<option value="">Todas as categorias</option>` +
      state.categorias
        .map((c) => `<option value="${c.id}" ${String(c.id) === state.categoriaId ? "selected" : ""}>${esc(c.nome)}</option>`)
        .join("");
  }

  function filteredProdutos() {
    return state.produtos.filter((p) => {
      if (state.categoriaId && String(p.categoria_id) !== state.categoriaId) return false;
      return OC.ui.contem(p.nome, state.busca);
    });
  }

  function renderProdutos() {
    if (!naTela()) return;
    const grid = viewEl.querySelector("#products-list");
    if (!state.produtos.length) {
      grid.innerHTML = `<div class="empty-hint muted small">Nenhum produto cadastrado ainda. Clique em <strong>Enviar imagens</strong>.</div>`;
      return;
    }
    const items = filteredProdutos();
    if (!items.length) {
      grid.innerHTML = `<div class="empty-hint muted small">Nenhum produto encontrado com esse filtro.</div>`;
      return;
    }
    grid.innerHTML = items
      .map(
        (p) => `
        <button class="product-card" type="button" data-id="${p.id}" title="Editar ${esc(p.nome)}">
          <span class="product-thumb checker"><img src="${esc(p.imagem_url)}" alt="" loading="lazy" crossorigin="anonymous" /></span>
          <span class="product-name">${esc(p.nome)}</span>
          <span class="tag">${esc(categoriaNome(p.categoria_id))}</span>
        </button>`
      )
      .join("");
  }

  /* ---------- Templates: envio ---------- */

  async function onTemplateFile(input) {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    try {
      await OC.data.checkTemplateImage(file);
      OC.state.pendingTemplateFile = file;
      location.hash = "#/template/novo";
    } catch (error) {
      toast(error.message, "error");
    }
  }

  /* ---------- Produtos: envio em lote ---------- */

  function openUploadModal() {
    const rows = []; // { file, url }
    let enviando = false;
    const modal = OC.ui.openModal({
      title: "Enviar imagens de produtos",
      wide: true,
      segura: () => rows.length > 0, // um clique fora não joga fora as fotos já escolhidas
      body: `
        <div class="upload-top">
          <button class="dropzone dropzone-wide" type="button" data-pick>
            <span class="dropzone-icon" aria-hidden="true">⇪</span>
            <strong>Escolher imagens</strong>
            <span class="muted small">PNG, JPG ou WebP. Vários de uma vez ou arraste para cá</span>
          </button>
          <input type="file" accept="image/png,image/jpeg,image/webp" multiple hidden data-file />
          <div class="upload-defaults">
            <label class="field">
              <span>Categoria para todos</span>
              <select data-all-cat>${categoriaOptions("")}</select>
            </label>
            <div class="new-cat">
              <input class="input" type="text" placeholder="Nova categoria" data-new-cat-name />
              <button class="btn btn-outline btn-sm" type="button" data-new-cat>+ Criar</button>
            </div>
            <label class="check-line">
              <input type="checkbox" data-auto-fundo ${OC.recorte.autoLigado() ? "checked" : ""} />
              Tirar fundo branco automaticamente
            </label>
          </div>
        </div>
        <div class="link-row">
          <input class="input" type="url" data-url placeholder="Ou cole o link da imagem (ex.: “Copiar endereço da imagem” no Google)" />
          <button class="btn btn-outline" type="button" data-add-url>Adicionar link</button>
        </div>
        <p class="muted small link-hint">Também dá para copiar a imagem (botão direito → “Copiar imagem”) e colar aqui com <strong>Ctrl+V</strong>.</p>
        <div class="upload-list" data-list></div>
        <p class="muted small">O nome é sugerido a partir do arquivo. Ajuste como deve aparecer na arte (ex.: <em>FILÉ DE PANGA PUL 600G</em>).</p>
        <div class="modal-actions">
          <button class="btn btn-ghost" type="button" data-close>Cancelar</button>
          <button class="btn btn-primary" type="button" data-save disabled>Salvar produtos</button>
        </div>`,
      onClose: () => {
        rows.forEach((r) => URL.revokeObjectURL(r.url));
        document.removeEventListener("paste", onPaste);
      },
    });
    const el = modal.el;
    const fileInput = el.querySelector("[data-file]");
    const list = el.querySelector("[data-list]");
    const saveBtn = el.querySelector("[data-save]");
    const allCat = el.querySelector("[data-all-cat]");
    const autoFundo = el.querySelector("[data-auto-fundo]");
    autoFundo.addEventListener("change", () => {
      OC.recorte.setAuto(autoFundo.checked);
      rows.forEach((r) => r.aplicarFundo && (r.pronto = r.aplicarFundo()));
    });

    async function addFiles(files) {
      for (let file of files) {
        if (!file.type.startsWith("image/")) {
          toast(`"${file.name}" não é uma imagem e foi ignorado.`, "error");
          continue;
        }
        if (file.type !== "image/png") {
          try {
            file = await OC.data.toPngFile(file, file.name);
          } catch (error) {
            toast(error.message, "error");
            continue;
          }
        }
        if (!modal.el.isConnected) return;
        const row = { original: file, file, url: URL.createObjectURL(file), recorte: null };
        rows.push(row);
        const div = document.createElement("div");
        div.className = "upload-row";
        div.innerHTML = `
          <span class="upload-thumb checker"><img src="${row.url}" alt="" /></span>
          <input class="input" type="text" data-name value="${esc(OC.ui.nameFromFile(file.name))}" />
          <select class="input" data-cat>${categoriaOptions(allCat.value)}</select>
          <label class="upload-fundo" data-fundo hidden title="Desmarque para manter a foto como veio">
            <input type="checkbox" checked /> Sem fundo
          </label>
          <span class="upload-status" data-status></span>
          <button class="icon-btn" type="button" data-remove aria-label="Remover">✕</button>`;
        div.querySelector("[data-remove]").addEventListener("click", () => {
          rows.splice(rows.indexOf(row), 1);
          URL.revokeObjectURL(row.url);
          div.remove();
          saveBtn.disabled = enviando || !rows.length;
        });
        const fundoBox = div.querySelector("[data-fundo]");
        const thumb = div.querySelector(".upload-thumb img");
        function usar(f) {
          URL.revokeObjectURL(row.url);
          row.file = f;
          row.url = URL.createObjectURL(f);
          thumb.src = row.url;
        }
        fundoBox.querySelector("input").addEventListener("change", (e) => {
          usar(e.target.checked && row.recorte ? row.recorte : row.original);
        });
        row.aplicarFundo = async () => {
          const status = div.querySelector("[data-status]");
          if (!row.recorte) {
            status.textContent = "Tirando fundo…";
            try {
              const r = await OC.recorte.removerFundoBranco(row.original);
              row.recorte = r.removido ? r.file : false;
            } catch (_) {
              row.recorte = false;
            }
            status.textContent = "";
            if (!div.isConnected) return;
          }
          fundoBox.hidden = !row.recorte;
          const ligado = autoFundo.checked && !!row.recorte;
          fundoBox.querySelector("input").checked = ligado;
          usar(ligado ? row.recorte : row.original);
        };
        if (autoFundo.checked) row.pronto = row.aplicarFundo();
        row.el = div;
        list.appendChild(div);
      }
      saveBtn.disabled = enviando || !rows.length;
    }

    /* Link da imagem */
    const urlInput = el.querySelector("[data-url]");
    const urlBtn = el.querySelector("[data-add-url]");
    async function addFromUrl(link) {
      if (!link.trim()) {
        urlInput.focus();
        return;
      }
      urlBtn.disabled = true;
      urlBtn.textContent = "Baixando…";
      try {
        const file = await OC.data.fetchImageFromUrl(link);
        await addFiles([file]);
        urlInput.value = "";
      } catch (error) {
        toast(error.message, "error");
      } finally {
        urlBtn.disabled = false;
        urlBtn.textContent = "Adicionar link";
      }
    }
    urlBtn.addEventListener("click", () => addFromUrl(urlInput.value));
    urlInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        addFromUrl(urlInput.value);
      }
    });

    /* Ctrl+V: imagem copiada ou link colado fora do campo */
    function onPaste(event) {
      if (!el.isConnected) {
        document.removeEventListener("paste", onPaste);
        return;
      }
      const images = [...(event.clipboardData?.files || [])].filter((f) => f.type.startsWith("image/"));
      if (images.length) {
        event.preventDefault();
        addFiles(images.map((f, i) => (f.name && f.name !== "image.png" ? f : new File([f], `produto-colado-${i + 1}.png`, { type: f.type }))));
        return;
      }
      const text = event.clipboardData?.getData("text") || "";
      const typingInField = event.target.closest && event.target.closest("input, textarea, select");
      if (!typingInField && /^https?:\/\//i.test(text.trim())) {
        event.preventDefault();
        addFromUrl(text.trim());
      }
    }
    document.addEventListener("paste", onPaste);

    el.querySelector("[data-pick]").addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", () => {
      addFiles([...fileInput.files]);
      fileInput.value = "";
    });
    const drop = el.querySelector("[data-pick]");
    drop.addEventListener("dragover", (e) => {
      e.preventDefault();
      drop.classList.add("is-over");
    });
    drop.addEventListener("dragleave", () => drop.classList.remove("is-over"));
    drop.addEventListener("drop", (e) => {
      e.preventDefault();
      drop.classList.remove("is-over");
      addFiles([...e.dataTransfer.files]);
    });

    allCat.addEventListener("change", () => {
      list.querySelectorAll("[data-cat]").forEach((s) => (s.value = allCat.value));
    });

    el.querySelector("[data-new-cat]").addEventListener("click", async () => {
      const input = el.querySelector("[data-new-cat-name]");
      try {
        const cat = await OC.data.createCategoria(input.value);
        state.categorias.push(cat);
        state.categorias.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
        input.value = "";
        allCat.innerHTML = categoriaOptions(cat.id);
        list.querySelectorAll("[data-cat]").forEach((s) => {
          const keep = s.value;
          s.innerHTML = categoriaOptions(keep);
        });
        renderFilter();
        toast(`Categoria "${cat.nome}" criada.`, "success");
      } catch (error) {
        toast(error.message, "error");
      }
    });

    saveBtn.addEventListener("click", async () => {
      enviando = true;
      saveBtn.disabled = true;
      saveBtn.textContent = "Enviando…";
      let ok = 0;
      let falhas = 0;
      for (const row of [...rows]) {
        if (!el.isConnected) break; // fechou a janela: não envia o resto
        if (!rows.includes(row)) continue; // tirada da lista durante o envio
        const status = row.el.querySelector("[data-status]");
        const tirar = row.el.querySelector("[data-remove]");
        tirar.disabled = true;
        status.textContent = "Enviando…";
        status.className = "upload-status";
        try {
          await row.pronto;
          status.textContent = "Enviando…";
          const produto = await OC.data.createProduto({
            nome: row.el.querySelector("[data-name]").value,
            categoriaId: row.el.querySelector("[data-cat]").value,
            file: row.file,
          });
          state.produtos.push(produto);
          ok++;
          rows.splice(rows.indexOf(row), 1);
          URL.revokeObjectURL(row.url);
          row.el.remove();
        } catch (error) {
          falhas++;
          tirar.disabled = false;
          status.textContent = error.message;
          status.className = "upload-status is-error";
        }
      }
      enviando = false;
      state.produtos.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      renderProdutos();
      if (ok) toast(`${ok} produto${ok === 1 ? "" : "s"} salvo${ok === 1 ? "" : "s"}.`, "success");
      if (!rows.length) {
        modal.close();
      } else {
        saveBtn.disabled = false;
        saveBtn.textContent = falhas ? "Tentar novamente" : "Salvar produtos";
      }
    });
  }

  /* ---------- Produtos: editar / excluir ---------- */

  function openEditModal(produto) {
    if (!produto) return;
    const modal = OC.ui.openModal({
      title: "Editar produto",
      body: `
        <div class="edit-product">
          <span class="product-thumb checker"><img src="${esc(produto.imagem_url)}" alt="" /></span>
          <div class="edit-fields">
            <label class="field"><span>Nome</span><input class="input" type="text" data-name value="${esc(produto.nome)}" /></label>
            <label class="field"><span>Categoria</span><select data-cat>${categoriaOptions(produto.categoria_id)}</select></label>
          </div>
        </div>
        <div class="modal-actions">
          <button class="btn btn-danger-ghost" type="button" data-delete>Excluir</button>
          <span class="spacer"></span>
          <button class="btn btn-ghost" type="button" data-close>Cancelar</button>
          <button class="btn btn-primary" type="button" data-save>Salvar</button>
        </div>`,
    });
    const el = modal.el;
    el.querySelector("[data-save]").addEventListener("click", async (event) => {
      const botao = event.currentTarget;
      const nome = el.querySelector("[data-name]").value;
      const categoriaId = el.querySelector("[data-cat]").value;
      botao.disabled = true;
      try {
        await OC.data.updateProduto(produto.id, { nome, categoriaId });
        produto.nome = nome.trim();
        produto.categoria_id = categoriaId ? Number(categoriaId) : null;
        state.produtos.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
        renderProdutos();
        modal.close();
        toast("Produto atualizado.", "success");
      } catch (error) {
        botao.disabled = false;
        toast(error.message, "error");
      }
    });
    el.querySelector("[data-delete]").addEventListener("click", async () => {
      modal.close();
      const ok = await OC.ui.confirmDialog(`Excluir "${produto.nome}" do banco? A imagem também será apagada.`, {
        confirmText: "Excluir",
        danger: true,
      });
      if (!ok) return;
      try {
        await OC.data.deleteProduto(produto);
        state.produtos = state.produtos.filter((p) => p.id !== produto.id);
        renderProdutos();
        toast("Produto excluído.", "success");
      } catch (error) {
        toast(error.message, "error");
      }
    });
  }

  OC.views = OC.views || {};
  OC.views.home = { render };
})();
