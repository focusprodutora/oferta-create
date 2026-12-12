/*
 * Tela "Criar oferta": template, até 6 produtos, título, observação e
 * pré-visualização ao vivo (com a grade de produtos arrastável).
 *
 * O rascunho fica em OC.state.oferta, assim "Voltar e editar" na tela
 * Arte pronta volta com tudo preenchido.
 */
(function () {
  const OC = (window.OC = window.OC || {});
  const { escapeHtml: esc, toast, normalize } = OC.ui;

  const W = 1080;
  const H = 1920;

  function emptyItem() {
    return { produtoId: null, imagemUrl: "", nome: "", preco: "" };
  }

  function newOferta(templateId = null) {
    return {
      templateId,
      itens: [emptyItem(), emptyItem(), emptyItem(), emptyItem()],
      titulo: "",
      observacao: "",
      offset: { x: 0, y: 0 },
    };
  }

  function getOferta() {
    if (!OC.state.oferta) OC.state.oferta = newOferta();
    return OC.state.oferta;
  }

  /* ---------- Render ---------- */

  function render() {
    const oferta = getOferta();
    const data = { templates: [], produtos: [], categorias: [] };

    const view = OC.ui.setView(`
      <section class="page page-criar">
        <div class="page-head">
          <a class="link-back" href="#/">← Voltar</a>
          <h1>Nova oferta</h1>
          <span class="spacer"></span>
          <button class="btn btn-ghost" type="button" data-reset>Limpar</button>
          <button class="btn btn-primary" type="button" data-generate>✓ Gerar arte</button>
        </div>
        <div class="criar" data-body>
          <div class="empty-hint muted">Carregando…</div>
        </div>
      </section>`);

    const body = view.querySelector("[data-body]");

    Promise.all([OC.data.listTemplates(), OC.data.listProdutos(), OC.data.listCategorias()])
      .then(([templates, produtos, categorias]) => {
        data.templates = templates.filter((t) => t.layout && t.layout.produtos);
        data.produtos = produtos;
        data.categorias = categorias;
        if (!body.isConnected) return;
        if (!data.templates.length) {
          body.innerHTML = `
            <div class="card placeholder">
              <p><strong>Nenhum template pronto ainda.</strong></p>
              <p>Na tela principal, envie um fundo e marque a área dos <strong>Produtos</strong>. Depois volte aqui.</p>
              <a class="btn btn-primary" href="#/">Ir para a tela principal</a>
            </div>`;
          view.querySelector("[data-generate]").disabled = true;
          return;
        }
        if (!data.templates.some((t) => t.id === oferta.templateId)) oferta.templateId = data.templates[0].id;
        mount(view, body, oferta, data);
      })
      .catch((error) => {
        body.innerHTML = `<div class="card placeholder"><p>${esc(error.message)}</p></div>`;
      });
  }

  function mount(view, body, oferta, data) {
    body.innerHTML = `
      <div class="criar-form">
        <div class="form-row">
          <label class="field grow"><span>Template</span>
            <select data-template>
              ${data.templates.map((t) => `<option value="${t.id}">${esc(t.nome)}</option>`).join("")}
            </select>
          </label>
          <label class="field qty"><span>Qtd. de produtos</span>
            <select data-qty>
              ${[1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}">${n} produto${n > 1 ? "s" : ""}</option>`).join("")}
            </select>
          </label>
        </div>

        <div class="field">
          <span>Disposição dos produtos</span>
          <div class="disp-list" data-disp role="radiogroup" aria-label="Disposição dos produtos"></div>
        </div>

        <label class="field" data-titulo-field><span>Título da campanha <span class="muted">(opcional)</span></span>
          <input class="input" type="text" data-titulo maxlength="60" placeholder="Ex.: Quinta do Peixe e Queijo" />
          <small class="muted" data-titulo-hint></small>
        </label>

        <div>
          <p class="panel-title">Produtos da oferta</p>
          <div class="item-list" data-items></div>
          <button class="btn btn-ghost btn-sm add-item" type="button" data-add>+ Adicionar produto</button>
          <p class="muted small">Clique na miniatura para escolher a imagem no banco de produtos ou enviar uma nova.</p>
        </div>

        <label class="field" data-obs-field><span>Observação <span class="muted">(opcional)</span></span>
          <input class="input" type="text" data-obs maxlength="90" placeholder="Ex.: Ofertas válidas do dia 05/12 a 07/12." />
          <small class="muted" data-obs-hint></small>
        </label>
      </div>

      <aside class="criar-preview">
        <div class="preview-head">
          <strong>Pré-visualização</strong>
          <span class="tag">${esc(OC.render.FORMATS.story.label)}</span>
        </div>
        <canvas class="preview-canvas" data-canvas width="${W}" height="${H}" tabindex="0"
          aria-label="Pré-visualização da arte. Arraste a grade de produtos para ajustar a posição."></canvas>
        <div class="preview-tools">
          <span class="muted small">Arraste os produtos na prévia para ajustar (ou use as setas do teclado).</span>
          <button class="btn btn-ghost btn-sm" type="button" data-center>Centralizar</button>
        </div>
      </aside>`;

    const el = {
      template: body.querySelector("[data-template]"),
      qty: body.querySelector("[data-qty]"),
      titulo: body.querySelector("[data-titulo]"),
      tituloHint: body.querySelector("[data-titulo-hint]"),
      obs: body.querySelector("[data-obs]"),
      obsHint: body.querySelector("[data-obs-hint]"),
      items: body.querySelector("[data-items]"),
      add: body.querySelector("[data-add]"),
      canvas: body.querySelector("[data-canvas]"),
      center: body.querySelector("[data-center]"),
      disp: body.querySelector("[data-disp]"),
    };

    const currentTemplate = () => data.templates.find((t) => t.id === oferta.templateId);

    /* ----- pré-visualização (desenha fora da tela e copia, sem piscar) ----- */

    const offscreen = document.createElement("canvas");
    let drawing = false;
    let pending = false;
    async function redraw() {
      el.center.disabled = !oferta.offset.x && !oferta.offset.y;
      if (drawing) {
        pending = true;
        return;
      }
      drawing = true;
      try {
        await OC.render.draw(offscreen, { ...oferta, template: currentTemplate() }, { preview: true });
        const ctx = el.canvas.getContext("2d");
        ctx.clearRect(0, 0, W, H);
        ctx.drawImage(offscreen, 0, 0);
      } catch (error) {
        console.error(error);
      } finally {
        drawing = false;
        if (pending) {
          pending = false;
          redraw();
        }
      }
    }

    /* ----- campos que dependem do template ----- */

    function syncTemplateFields() {
      const layout = (currentTemplate() || {}).layout || {};
      el.titulo.disabled = !layout.titulo;
      el.tituloHint.textContent = layout.titulo ? "" : "Este template não tem área de título marcada (o título já vem no fundo).";
      el.obs.disabled = !layout.observacao;
      el.obsHint.textContent = layout.observacao ? "" : "Este template não tem área de observação marcada.";
    }

    /* ----- lista de produtos ----- */

    /* ----- disposição ----- */

    function renderDisposicoes() {
      const lista = OC.render.disposicoes(oferta.itens.length);
      if (!lista.some((d) => d.id === oferta.disposicao)) oferta.disposicao = lista[0].id;
      el.disp.innerHTML = lista
        .map((d) => {
          const boxes = d.ordem
            ? [...d.ordem].map((parte) => `<i class="o-${parte}"></i>`).join("")
            : d.cells
            .map(([x, y, w, h, , , destaque]) =>
              `<i class="${destaque === "D" ? "is-destaque" : ""}" style="left:${x * 100}%;top:${y * 100}%;width:${w * 100}%;height:${h * 100}%"></i>`)
            .join("");
          const on = d.id === oferta.disposicao;
          return `<button type="button" class="disp-opt ${on ? "is-active" : ""}" role="radio" aria-checked="${on}" data-disp-id="${d.id}" title="${esc(d.nome)}">
              <span class="disp-mini ${d.ordem ? "is-ordem" : ""}">${boxes}</span><span class="disp-name">${esc(d.nome)}</span>
            </button>`;
        })
        .join("");
    }

    el.disp.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-disp-id]");
      if (!btn) return;
      oferta.disposicao = btn.dataset.dispId;
      oferta.offset = { x: 0, y: 0 };
      renderDisposicoes();
      redraw();
    });

    function renderItems() {
      renderDisposicoes();
      el.qty.value = String(oferta.itens.length);
      el.add.disabled = oferta.itens.length >= OC.render.MAX_ITENS;
      el.items.innerHTML = oferta.itens
        .map(
          (item, i) => `
          <div class="item-row" data-index="${i}">
            <button class="item-thumb checker ${item.imagemUrl ? "" : "is-empty"}" type="button" data-pick title="Escolher imagem">
              ${item.imagemUrl ? `<img src="${esc(item.imagemUrl)}" alt="" crossorigin="anonymous" />` : `<span>+ Imagem</span>`}
            </button>
            <input class="input" type="text" data-nome placeholder="Nome do produto" value="${esc(item.nome)}" />
            <input class="input preco" type="text" inputmode="decimal" data-preco placeholder="R$ 0,00" value="${esc(item.preco)}" />
            <button class="icon-btn" type="button" data-remove title="Remover" ${oferta.itens.length <= 1 ? "disabled" : ""}>🗑</button>
          </div>`
        )
        .join("");
    }

    el.items.addEventListener("input", (event) => {
      const row = event.target.closest(".item-row");
      if (!row) return;
      const item = oferta.itens[Number(row.dataset.index)];
      if (event.target.matches("[data-nome]")) item.nome = event.target.value;
      if (event.target.matches("[data-preco]")) item.preco = event.target.value;
      row.classList.remove("is-invalid");
      redraw();
    });
    el.items.addEventListener(
      "blur",
      (event) => {
        if (!event.target.matches("[data-preco]")) return;
        const row = event.target.closest(".item-row");
        const item = oferta.itens[Number(row.dataset.index)];
        item.preco = OC.render.formatPreco(item.preco);
        event.target.value = item.preco;
        redraw();
      },
      true
    );
    el.items.addEventListener("click", (event) => {
      const row = event.target.closest(".item-row");
      if (!row) return;
      const index = Number(row.dataset.index);
      if (event.target.closest("[data-pick]")) openPicker(index);
      if (event.target.closest("[data-remove]") && oferta.itens.length > 1) {
        oferta.itens.splice(index, 1);
        renderItems();
        redraw();
      }
    });

    el.add.addEventListener("click", () => {
      if (oferta.itens.length >= OC.render.MAX_ITENS) return;
      oferta.itens.push(emptyItem());
      renderItems();
      redraw();
      el.items.querySelector(".item-row:last-child [data-nome]").focus();
    });

    el.qty.addEventListener("change", () => {
      const n = Number(el.qty.value);
      while (oferta.itens.length < n) oferta.itens.push(emptyItem());
      // ao diminuir, tira primeiro os itens vazios do fim, depois os últimos
      while (oferta.itens.length > n) {
        const emptyIdx = oferta.itens.map((it, i) => (!it.imagemUrl && !it.nome && !it.preco ? i : -1)).filter((i) => i >= 0).pop();
        oferta.itens.splice(emptyIdx !== undefined ? emptyIdx : oferta.itens.length - 1, 1);
      }
      renderItems();
      redraw();
    });

    el.template.addEventListener("change", () => {
      oferta.templateId = el.template.value;
      oferta.offset = { x: 0, y: 0 };
      syncTemplateFields();
      redraw();
    });
    el.titulo.addEventListener("input", () => {
      oferta.titulo = el.titulo.value;
      redraw();
    });
    el.obs.addEventListener("input", () => {
      oferta.observacao = el.obs.value;
      redraw();
    });

    /* ----- arrastar a grade ----- */

    // ajuste fino: até MAX_SHIFT px em cada direção, sem sair da arte
    const MAX_SHIFT = 160;
    function clampOffset(off) {
      const area = currentTemplate().layout.produtos;
      const clamp = (v, lo, hi) => Math.round(Math.min(hi, Math.max(lo, v)));
      return {
        x: clamp(off.x, Math.max(-MAX_SHIFT, -area.x), Math.min(MAX_SHIFT, W - area.x - area.w)),
        y: clamp(off.y, Math.max(-MAX_SHIFT, -area.y), Math.min(MAX_SHIFT, H - area.y - area.h)),
      };
    }
    function toArt(event) {
      const r = el.canvas.getBoundingClientRect();
      return { x: ((event.clientX - r.left) / r.width) * W, y: ((event.clientY - r.top) / r.height) * H };
    }
    function insideArea(p) {
      const a = currentTemplate().layout.produtos;
      const x = a.x + oferta.offset.x;
      const y = a.y + oferta.offset.y;
      return p.x >= x && p.x <= x + a.w && p.y >= y && p.y <= y + a.h;
    }

    let drag = null;
    el.canvas.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || !insideArea(toArt(event))) return;
      drag = { start: toArt(event), orig: { ...oferta.offset } };
      el.canvas.setPointerCapture(event.pointerId);
      el.canvas.classList.add("is-dragging");
      event.preventDefault();
    });
    el.canvas.addEventListener("pointermove", (event) => {
      const p = toArt(event);
      if (!drag) {
        el.canvas.style.cursor = insideArea(p) ? "move" : "default";
        return;
      }
      oferta.offset = clampOffset({ x: drag.orig.x + p.x - drag.start.x, y: drag.orig.y + p.y - drag.start.y });
      redraw();
    });
    const endDrag = () => {
      drag = null;
      el.canvas.classList.remove("is-dragging");
    };
    el.canvas.addEventListener("pointerup", endDrag);
    el.canvas.addEventListener("pointercancel", endDrag);
    el.canvas.addEventListener("keydown", (event) => {
      const step = event.shiftKey ? 20 : 4;
      const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      const m = moves[event.key];
      if (!m) return;
      event.preventDefault();
      oferta.offset = clampOffset({ x: oferta.offset.x + m[0], y: oferta.offset.y + m[1] });
      redraw();
    });
    el.center.addEventListener("click", () => {
      oferta.offset = { x: 0, y: 0 };
      redraw();
    });

    /* ----- escolher imagem do produto ----- */

    function openPicker(index) {
      const item = oferta.itens[index];
      const local = { busca: "", categoriaId: "" };
      const modal = OC.ui.openModal({
        title: "Escolher produto",
        wide: true,
        body: `
          <div class="picker-tools">
            <input class="input" type="search" data-search placeholder="Buscar produto…" />
            <select class="input" data-cat>
              <option value="">Todas as categorias</option>
              ${data.categorias.map((c) => `<option value="${c.id}">${esc(c.nome)}</option>`).join("")}
            </select>
            <button class="btn btn-outline" type="button" data-upload>⇪ Enviar nova imagem</button>
            <input type="file" accept="image/png,image/jpeg,image/webp" hidden data-file />
          </div>
          <div class="product-grid picker-grid" data-grid></div>`,
      });
      const m = modal.el;
      const grid = m.querySelector("[data-grid]");

      function list() {
        const q = normalize(local.busca);
        const items = data.produtos.filter(
          (p) => (!local.categoriaId || String(p.categoria_id) === local.categoriaId) && (!q || normalize(p.nome).includes(q))
        );
        grid.innerHTML = items.length
          ? items
              .map(
                (p) => `
            <button class="product-card ${p.id === item.produtoId ? "is-selected" : ""}" type="button" data-id="${p.id}">
              <span class="product-thumb checker"><img src="${esc(p.imagem_url)}" alt="" loading="lazy" crossorigin="anonymous" /></span>
              <span class="product-name">${esc(p.nome)}</span>
            </button>`
              )
              .join("")
          : `<div class="empty-hint muted small">${data.produtos.length ? "Nenhum produto com esse filtro." : "O banco de produtos está vazio. Envie uma imagem nova."}</div>`;
      }

      function choose(produto) {
        const previousNome = item.produtoId && (data.produtos.find((p) => p.id === item.produtoId) || {}).nome;
        item.produtoId = produto.id;
        item.imagemUrl = produto.imagem_url;
        // preenche o nome se estava vazio ou ainda era o nome do produto anterior
        if (!item.nome.trim() || item.nome === previousNome) item.nome = produto.nome;
        modal.close();
        renderItems();
        redraw();
        const precoInput = el.items.querySelector(`.item-row[data-index="${index}"] [data-preco]`);
        if (precoInput && !item.preco) precoInput.focus();
      }

      grid.addEventListener("click", (event) => {
        const card = event.target.closest("[data-id]");
        if (card) choose(data.produtos.find((p) => p.id === card.dataset.id));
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

      const fileInput = m.querySelector("[data-file]");
      const uploadBtn = m.querySelector("[data-upload]");
      uploadBtn.addEventListener("click", () => fileInput.click());
      fileInput.addEventListener("change", async () => {
        let file = fileInput.files[0];
        fileInput.value = "";
        if (!file) return;
        uploadBtn.disabled = true;
        uploadBtn.textContent = "Enviando…";
        try {
          if (file.type !== "image/png") file = await OC.data.toPngFile(file, file.name);
          const produto = await OC.data.createProduto({
            nome: item.nome.trim() || OC.ui.nameFromFile(file.name),
            categoriaId: null,
            file,
          });
          data.produtos.push(produto);
          data.produtos.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
          toast(`"${produto.nome}" salvo no banco de produtos.`, "success");
          choose(produto);
        } catch (error) {
          toast(error.message, "error");
          uploadBtn.disabled = false;
          uploadBtn.textContent = "⇪ Enviar nova imagem";
        }
      });

      list();
      search.focus();
    }

    /* ----- gerar / limpar ----- */

    view.querySelector("[data-generate]").onclick = async (event) => {
      const missing = [];
      oferta.itens.forEach((it, i) => {
        if (!it.imagemUrl || !it.nome.trim() || !it.preco.trim()) missing.push(i);
      });
      el.items.querySelectorAll(".item-row").forEach((row) => row.classList.toggle("is-invalid", missing.includes(Number(row.dataset.index))));
      if (missing.length) {
        toast(`Complete imagem, nome e preço de ${missing.length === 1 ? "1 produto" : missing.length + " produtos"} (marcados em vermelho).`, "error");
        return;
      }
      oferta.itens.forEach((it) => (it.preco = OC.render.formatPreco(it.preco)));
      const button = event.currentTarget;
      button.disabled = true;
      button.textContent = "Gerando…";
      try {
        const template = currentTemplate();
        const blob = await OC.render.exportBlob({ ...oferta, template }, "image/png");
        if (!blob) throw new Error("O navegador não conseguiu gerar a imagem.");
        if (OC.state.arte && OC.state.arte.url) URL.revokeObjectURL(OC.state.arte.url);
        OC.state.arte = {
          blob,
          url: URL.createObjectURL(blob),
          oferta: JSON.parse(JSON.stringify(oferta)),
          template,
          criadaEm: new Date(),
        };
        location.hash = "#/arte";
      } catch (error) {
        console.error(error);
        toast(
          error && error.name === "SecurityError"
            ? "O navegador bloqueou a exportação por causa de uma imagem externa. Recarregue a página (F5) e tente de novo."
            : error.message,
          "error"
        );
        button.disabled = false;
        button.textContent = "✓ Gerar arte";
      }
    };

    view.querySelector("[data-reset]").onclick = async () => {
      const ok = await OC.ui.confirmDialog("Limpar todos os produtos, o título e a observação desta oferta?", { confirmText: "Limpar" });
      if (!ok) return;
      OC.state.oferta = newOferta(oferta.templateId);
      render();
    };

    /* ----- estado inicial ----- */

    el.template.value = oferta.templateId;
    el.titulo.value = oferta.titulo;
    el.obs.value = oferta.observacao;
    syncTemplateFields();
    renderItems();
    redraw();
  }

  OC.views = OC.views || {};
  OC.views.criar = { render, newOferta };
})();
