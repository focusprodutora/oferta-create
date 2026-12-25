/*
 * Tela "Criar oferta": template, até 6 produtos, título, observação e
 * pré-visualização ao vivo (com a grade de produtos arrastável).
 *
 * O rascunho fica em OC.state.oferta, assim "Voltar e editar" na tela
 * Arte pronta volta com tudo preenchido. Também vai para o sessionStorage: F5 não
 * perde nada, mas fechar a aba começa do zero (não reaparece a oferta de ontem).
 */
(function () {
  const OC = (window.OC = window.OC || {});
  const { escapeHtml: esc, toast } = OC.ui;

  const W = 1080;
  const H = 1920;
  const CHAVE = "oc-oferta";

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
    if (OC.state.oferta) return OC.state.oferta;
    try {
      const salva = JSON.parse(sessionStorage.getItem(CHAVE));
      if (salva && Array.isArray(salva.itens) && salva.itens.length) return (OC.state.oferta = { ...newOferta(), ...salva });
    } catch (_) {
      /* rascunho corrompido ou sem armazenamento: começa do zero */
    }
    return (OC.state.oferta = newOferta());
  }

  function salvar(oferta) {
    try {
      sessionStorage.setItem(CHAVE, JSON.stringify(oferta));
    } catch (_) {
      /* sem espaço: segue só na memória */
    }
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
          <button class="btn btn-ghost" type="button" data-reset disabled>Limpar</button>
          <button class="btn btn-primary" type="button" data-generate disabled>✓ Gerar arte</button>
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
          return;
        }
        if (!data.templates.some((t) => t.id === oferta.templateId)) oferta.templateId = data.templates[0].id;
        // o banco pode ter mudado desde o rascunho: foto apagada sai, foto trocada atualiza
        oferta.itens.forEach((it) => OC.juntar.conferir(it, produtos));
        mount(view, body, oferta, data);
      })
      .catch((error) => {
        console.error(error);
        if (body.isConnected) OC.ui.falhaAoCarregar(body, error.message, render);
      });
  }

  function mount(view, body, oferta, data) {
    body.innerHTML = `
      <div class="criar-form">
        <div class="paste-cta">
          <span class="paste-cta-icon" aria-hidden="true">📋</span>
          <div class="paste-cta-text">
            <strong>Tem a lista de ofertas?</strong>
            <span>Cole a lista e monte várias artes de uma vez, escolhendo os produtos de cada uma.</span>
          </div>
          <a class="btn btn-primary" href="#/lote">Várias ofertas</a>
          <button class="btn btn-outline" type="button" data-paste>Só nesta arte</button>
        </div>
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

        ${OC.observacao.HTML}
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
      items: body.querySelector("[data-items]"),
      add: body.querySelector("[data-add]"),
      paste: body.querySelector("[data-paste]"),
      canvas: body.querySelector("[data-canvas]"),
      center: body.querySelector("[data-center]"),
      disp: body.querySelector("[data-disp]"),
    };

    const currentTemplate = () => data.templates.find((t) => t.id === oferta.templateId);

    /* ----- pré-visualização (desenha fora da tela e copia, sem piscar) ----- */

    const offscreen = document.createElement("canvas");
    let drawing = false;
    let pending = false;
    let avisou = false;
    async function redraw() {
      salvar(oferta);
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
        avisou = false;
      } catch (error) {
        console.error(error);
        if (!avisou && body.isConnected) toast(error.message, "error");
        avisou = true;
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
      obs.setAtivo(layout.observacao);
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
              ${item.imagemUrl ? OC.juntar.miniatura(item.imagemUrl, item.par && item.par.imagemUrl) : `<span>+ Imagem</span>`}
            </button>
            <input class="input" type="text" data-nome placeholder="Nome do produto" value="${esc(item.nome)}" />
            <input class="input preco" type="text" inputmode="decimal" data-preco placeholder="R$ 0,00" value="${esc(item.preco)}" />
            <button class="icon-btn" type="button" data-remove title="Remover" ${oferta.itens.length <= 1 ? "disabled" : ""}>🗑</button>
            ${item.imagemUrl ? `<div class="item-par">${OC.juntar.botoes(item, "+ Juntar com outro produto")}</div>` : ""}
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
        if (!item) return; // a linha acabou de ser removida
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
      if (event.target.closest("[data-juntar]")) juntarCom(oferta.itens[index]);
      if (event.target.closest("[data-separar]")) {
        const voltou = OC.juntar.separar(oferta.itens[index]);
        renderItems();
        redraw();
        if (!voltou) toast("Separado. O nome foi digitado por você: confira se ainda está certo.");
      }
      if (event.target.closest("[data-remove]") && oferta.itens.length > 1) {
        oferta.itens.splice(index, 1);
        renderItems();
        redraw();
      }
    });

    /* ----- colar lista ----- */

    el.paste.addEventListener("click", () => {
      const MAX = OC.render.MAX_ITENS;
      const modal = OC.ui.openModal({
        title: "Colar lista de produtos",
        wide: true,
        body: `
          <p class="muted small">Cole um produto por linha, com o preço no fim (ex.: <em>Arroz beleza 1kg 4.39</em>).
            O app procura cada um no banco de produtos. Marque até ${MAX} para esta arte: eles substituem os produtos atuais.</p>
          <textarea class="input lista-text" data-text rows="7" placeholder="Inseticida sbp 300ml 13.99&#10;Bom ar aer 360ml 14.99&#10;…"></textarea>
          <div class="lista-head">
            <strong data-count></strong>
            <button class="btn btn-ghost btn-sm" type="button" data-next hidden>Marcar os próximos ${MAX}</button>
          </div>
          <div class="lista-result" data-result></div>
          <div class="modal-actions">
            <button class="btn btn-ghost" type="button" data-cancel>Cancelar</button>
            <button class="btn btn-primary" type="button" data-use disabled>Usar na oferta</button>
          </div>`,
      });
      const m = modal.el;
      const q = (s) => m.querySelector(s);
      const text = q("[data-text]");
      let linhas = [];
      let marcadas = new Set();
      let mexeu = false; // marcou/desmarcou à mão: corrigir o texto não pode desfazer a escolha
      const escolhas = new Map(); // nome da linha → { produto, par } escolhidos na dúvida (produto null = nenhum destes)
      const temDuvida = (l) => !l.produto && l.opcoes.length > 0;

      /** Uma chave por linha ("manga kg#2" = a segunda igual), para reconhecer a linha depois de editar o texto. */
      function chaves() {
        const vistos = {};
        return linhas.map((l) => {
          const k = OC.ui.normalize(l.nome);
          vistos[k] = (vistos[k] || 0) + 1;
          return `${k}#${vistos[k]}`;
        });
      }

      function ler() {
        const antes = chaves();
        const eram = new Set(antes.filter((_, i) => marcadas.has(i)));
        OC.state.listaTexto = text.value;
        linhas = OC.lista.parse(text.value).map((l) => {
          if (escolhas.has(l.nome)) return { ...l, ...escolhas.get(l.nome), opcoes: [] };
          return { ...l, ...OC.lista.achar(l.nome, data.produtos) };
        });
        const agora = chaves();
        // mesmo número de linhas = só corrigiu alguma: vale a posição. Senão, reconhece pelo nome
        if (mexeu && antes.length !== agora.length) marcadas = new Set(agora.map((k, i) => (eram.has(k) ? i : -1)).filter((i) => i >= 0));
        if (!mexeu || !marcadas.size) {
          mexeu = false;
          marcadas = new Set(linhas.slice(0, MAX).map((_, i) => i));
        }
        desenhar();
      }

      function perguntar(quais) {
        if (!quais.length || document.querySelectorAll(".modal-backdrop").length > 1) return;
        quais = quais.filter((l, i) => quais.findIndex((x) => x.nome === l.nome) === i);
        OC.duvidas.open({
          linhas: quais.map((l) => ({ ...l, preco: l.preco ? OC.render.formatPreco(l.preco) : "" })),
          onPronto(respostas, pares) {
            respostas.forEach((produto, i) => {
              if (produto === undefined) return;
              const escolha = { produto, par: pares[i] };
              escolhas.set(quais[i].nome, escolha);
              linhas.filter((l) => l.nome === quais[i].nome).forEach((l) => Object.assign(l, escolha, { opcoes: [] }));
            });
            desenhar();
          },
        });
      }

      function desenhar() {
        const res = q("[data-result]");
        res.innerHTML = linhas.length
          ? linhas
              .map((l, i) => {
                const on = marcadas.has(i);
                const bloqueada = !on && marcadas.size >= MAX;
                const p = l.produto;
                return `<label class="lista-row ${on ? "is-on" : ""} ${bloqueada ? "is-blocked" : ""}">
                  <input type="checkbox" data-i="${i}" ${on ? "checked" : ""} ${bloqueada ? "disabled" : ""} />
                  <span class="lista-thumb checker">${p ? OC.juntar.miniatura(p.imagem_url, l.par && l.par.imagem_url) : "?"}</span>
                  <span class="lista-nome">
                    <strong>${esc(p ? OC.juntar.nomes(p.nome, l.par && l.par.nome) : l.nome)}</strong>
                    ${
                      temDuvida(l)
                        ? `<button class="link-duvida" type="button" data-duvida="${i}">${l.opcoes.length > 1 ? `Qual destes ${l.opcoes.length}?` : "É o que está no banco?"} Clique para escolher</button>`
                        : `<small class="${p ? "muted" : "lista-warn"}">${p ? `de “${esc(l.nome)}”` : "Não achei no banco: entra sem imagem"}</small>`
                    }
                  </span>
                  <span class="lista-preco ${l.preco ? "" : "lista-warn"}">${l.preco ? esc(OC.render.formatPreco(l.preco)) : "sem preço"}</span>
                </label>`;
              })
              .join("")
          : `<p class="muted small">Nenhuma linha lida ainda.</p>`;
        const achados = linhas.filter((l) => l.produto).length;
        q("[data-count]").textContent = linhas.length
          ? `${marcadas.size} de ${MAX} marcados · ${linhas.length} linhas · ${achados} achados no banco`
          : "";
        const ultima = Math.max(-1, ...marcadas);
        q("[data-next]").hidden = ultima + 1 >= linhas.length;
        q("[data-use]").disabled = !marcadas.size;
      }

      let colou = false; // só pergunta sozinho ao colar
      text.addEventListener("paste", () => (colou = true));
      text.addEventListener("input", () => {
        ler();
        if (colou) perguntar(linhas.filter(temDuvida));
        colou = false;
      });
      q("[data-result]").addEventListener("click", (event) => {
        const b = event.target.closest("[data-duvida]");
        if (!b) return;
        event.preventDefault(); // não marca/desmarca a linha
        perguntar([linhas[Number(b.dataset.duvida)]]);
      });
      q("[data-result]").addEventListener("change", (event) => {
        const i = Number(event.target.dataset.i);
        if (event.target.checked) marcadas.add(i);
        else marcadas.delete(i);
        mexeu = true;
        desenhar();
      });
      q("[data-next]").addEventListener("click", () => {
        const inicio = Math.max(-1, ...marcadas) + 1;
        marcadas = new Set(linhas.map((_, i) => i).filter((i) => i >= inicio).slice(0, MAX));
        mexeu = true;
        desenhar();
      });
      q("[data-cancel]").addEventListener("click", () => modal.close());
      q("[data-use]").addEventListener("click", () => {
        const duvidas = [...marcadas].sort((a, b) => a - b).map((i) => linhas[i]).filter(temDuvida);
        if (duvidas.length) return perguntar(duvidas);
        oferta.itens = [...marcadas]
          .sort((a, b) => a - b)
          .map((i) => {
            const l = linhas[i];
            const p = l.produto;
            const item = {
              produtoId: p ? p.id : null,
              imagemUrl: p ? p.imagem_url : "",
              nome: p ? OC.lista.limparNome(p.nome) : l.nome,
              preco: l.preco ? OC.render.formatPreco(l.preco) : "",
            };
            if (p && l.par) OC.juntar.juntar(item, l.par);
            return item;
          });
        oferta.offset = { x: 0, y: 0 };
        modal.close();
        renderItems();
        redraw();
        const semFoto = oferta.itens.filter((it) => !it.imagemUrl).length;
        toast(semFoto ? `${oferta.itens.length} produtos adicionados. ${semFoto} sem imagem: clique na miniatura para escolher.` : `${oferta.itens.length} produtos adicionados.`);
      });

      text.value = OC.state.listaTexto || "";
      if (text.value) ler();
      else desenhar();
      text.focus();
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
    const obs = OC.observacao.ligar(body, oferta, redraw);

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
      OC.picker.open({
        produtos: data.produtos,
        categorias: data.categorias,
        selecionadoId: item.produtoId,
        semId: item.par ? item.par.produtoId : null,
        nome: item.nome.trim(),
        onChoose(produto) {
          const anterior = data.produtos.find((p) => p.id === item.produtoId);
          OC.juntar.trocarPrimeiro(item, () => {
            const eraDoBanco = anterior && item.nome.trim() === OC.lista.limparNome(anterior.nome);
            item.produtoId = produto.id;
            item.imagemUrl = produto.imagem_url;
            // preenche o nome se estava vazio ou ainda era o nome do produto anterior
            if (!item.nome.trim() || eraDoBanco) item.nome = OC.lista.limparNome(produto.nome);
          });
          renderItems();
          redraw();
          const precoInput = el.items.querySelector(`.item-row[data-index="${index}"] [data-preco]`);
          if (precoInput && !item.preco) precoInput.focus();
        },
      });
    }

    /** Escolhe o segundo produto do item: duas fotos, um nome e um preço só. */
    function juntarCom(item) {
      OC.juntar.escolher(item, data, async (produto) => {
        OC.juntar.juntar(item, produto, data.produtos.find((p) => p.id === item.produtoId));
        renderItems();
        redraw();
        const outro = oferta.itens.find((x) => x !== item && !x.par && x.produtoId === produto.id);
        if (!outro) return;
        const tirar = await OC.juntar.perguntarRepetido(item, outro, `no item ${oferta.itens.indexOf(outro) + 1} desta oferta`);
        if (!tirar || !oferta.itens.includes(outro)) return;
        if (!item.preco.trim()) item.preco = outro.preco;
        oferta.itens.splice(oferta.itens.indexOf(outro), 1);
        renderItems();
        redraw();
      });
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
      const faltaObs = obs.validar();
      if (faltaObs) return toast(faltaObs, "error");
      oferta.itens.forEach((it) => (it.preco = OC.render.formatPreco(it.preco)));
      const button = event.currentTarget;
      button.disabled = true;
      button.textContent = "Gerando…";
      try {
        const template = currentTemplate();
        const blob = await OC.render.exportBlob({ ...oferta, template }, "image/png");
        if (!blob) throw new Error("O navegador não conseguiu gerar a imagem.");
        if (!button.isConnected) return; // já foi para outra tela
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
    view.querySelector("[data-generate]").disabled = view.querySelector("[data-reset]").disabled = false;

    /* ----- estado inicial ----- */

    el.template.value = oferta.templateId;
    el.titulo.value = oferta.titulo;
    syncTemplateFields();
    renderItems();
    redraw();
  }

  OC.views = OC.views || {};
  OC.views.criar = { render, newOferta };
})();
