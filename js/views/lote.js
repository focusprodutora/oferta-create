/*
 * Tela "Várias ofertas": cola a lista de produtos uma vez e distribui os itens
 * em várias artes (ofertas) com o mesmo template. No fim gera todas de uma vez.
 *
 * O rascunho fica em OC.state.lote e no localStorage (não se perde com F5).
 */
(function () {
  const OC = (window.OC = window.OC || {});
  const { escapeHtml: esc, toast } = OC.ui;

  const CHAVE = "oc-lote";
  const MATIZES = [272, 150, 55, 330, 200, 100, 15, 240];
  const cor = (i) => `oklch(72% 0.15 ${MATIZES[i % MATIZES.length]})`;
  const PREV_W = 270;
  const PREV_H = 480;

  let seq = 0;
  const novoId = () => Date.now().toString(36) + (seq++).toString(36);

  function novoLote(templateId = null) {
    // ajustado: o usuário já mexeu nas ofertas (aí a lista não é mais redistribuída sozinha)
    return { texto: "", templateId, titulo: "", observacao: "", itens: [], ofertas: [], ativa: 0, porOferta: 3, exato: false, ajustado: false };
  }

  function carregar() {
    if (OC.state.lote) return OC.state.lote;
    try {
      const salvo = JSON.parse(localStorage.getItem(CHAVE));
      if (salvo && Array.isArray(salvo.itens) && Array.isArray(salvo.ofertas)) return (OC.state.lote = { ...novoLote(), ...salvo });
    } catch (_) {
      /* rascunho corrompido: começa do zero */
    }
    return (OC.state.lote = novoLote());
  }

  let timerSalvar;
  function salvar(lote) {
    clearTimeout(timerSalvar);
    timerSalvar = setTimeout(() => {
      try {
        localStorage.setItem(CHAVE, JSON.stringify(lote));
      } catch (_) {
        /* sem espaço: segue só na memória */
      }
    }, 300);
  }

  /* ---------- Regras (sem tela) ---------- */

  /** Relê o texto: mantém o que o usuário já ajustou em cada linha (foto, nome, preço e oferta). */
  function relerLista(lote, produtos) {
    const antigos = new Map(lote.itens.map((it) => [it.key, it]));
    const vistos = new Map();
    lote.itens = OC.lista.parse(lote.texto).map((l) => {
      const base = OC.ui.normalize(l.nome) || "linha";
      const n = (vistos.get(base) || 0) + 1;
      vistos.set(base, n);
      const key = `${base}#${n}`;
      const it = antigos.get(key)
        ? { ...antigos.get(key) }
        : { key, produtoId: null, imagemUrl: "", manual: false, nomeEditado: false, precoEditado: false, nome: "", preco: "" };
      it.nomeLista = l.nome;
      if (!it.precoEditado) it.preco = l.preco ? OC.render.formatPreco(l.preco) : "";
      if (it.manual) {
        // foto escolhida à mão (ou produtos juntos): só confere se ainda existem no banco
        OC.juntar.conferir(it, produtos);
        if (!it.produtoId) it.manual = false;
      }
      if (!it.manual) {
        const r = OC.lista.achar(l.nome, produtos);
        it.produtoId = r.produto ? r.produto.id : null;
        it.imagemUrl = r.produto ? r.produto.imagem_url : "";
        it.opcoes = it.nenhum ? [] : r.opcoes.map((p) => p.id); // mais de um serve: a pessoa escolhe
      } else it.opcoes = [];
      if (!it.nomeEditado) {
        const p = (!it.manual || it.nomeDoBanco) && it.produtoId && produtos.find((x) => x.id === it.produtoId);
        it.nome = p ? OC.lista.limparNome(p.nome) : l.nome;
        if (it.par) OC.juntar.renomear(it);
      }
      return it;
    });
    // linha que foi para dentro de outra: volta a ser comum se a outra saiu da lista ou se separou
    const juntas = new Set(lote.itens.filter((it) => it.par).map((it) => it.key));
    lote.itens.filter((it) => !juntas.has(it.juntoEm)).forEach((it) => delete it.juntoEm);
    const validas = new Set(lote.itens.map((it) => it.key));
    lote.ofertas.forEach((o) => (o.keys = o.keys.filter((k) => validas.has(k))));
    // Distribui sozinho quando: não há oferta com produto; a lista mudou e o usuário ainda não
    // mexeu nas ofertas; ou a maior parte da lista é nova (colou outra lista).
    const mudou = [...antigos.keys()].join("\n") !== lote.itens.map((it) => it.key).join("\n");
    const novos = lote.itens.filter((it) => !antigos.has(it.key)).length;
    const vazias = !lote.ofertas.some((o) => o.keys.length);
    if (lote.itens.length && (vazias || (mudou && (!lote.ajustado || novos > lote.itens.length / 2)))) {
      distribuir(lote, lote.porOferta);
    }
    if (lote.ativa >= lote.ofertas.length) lote.ativa = Math.max(0, lote.ofertas.length - 1);
  }

  /** As linhas da lista, menos as que foram juntadas em outra. */
  const soltos = (lote) => lote.itens.filter((it) => !it.juntoEm).map((it) => it.key);

  /**
   * Divide os itens, na ordem da lista, em ofertas de até `tamanho`. Sozinho, equilibra (7 de 3 → 3+2+2);
   * se o usuário clicou em "N em N" (lote.exato), enche cada oferta e a sobra fica na última (7 de 6 → 6+1).
   */
  function distribuir(lote, tamanho) {
    const keys = soltos(lote);
    const qtd = Math.max(1, Math.ceil(keys.length / tamanho));
    const base = Math.floor(keys.length / qtd);
    const extra = keys.length % qtd;
    const ofertas = [];
    let pos = 0;
    for (let i = 0; i < qtd; i++) {
      const n = lote.exato ? tamanho : base + (i < extra ? 1 : 0);
      ofertas.push({ id: (lote.ofertas[i] && lote.ofertas[i].id) || novoId(), keys: keys.slice(pos, pos + n), disposicao: null });
      pos += n;
    }
    lote.ofertas = ofertas;
    lote.ativa = 0;
    lote.porOferta = tamanho;
    lote.ajustado = false;
  }

  /** Itens que a oferta i pode usar: os dela, os das ofertas seguintes e os que estão fora. */
  function disponiveis(lote, i) {
    const usados = new Set(lote.ofertas.flatMap((o) => o.keys));
    return [...lote.ofertas.slice(i).flatMap((o) => o.keys), ...soltos(lote).filter((k) => !usados.has(k))];
  }

  /**
   * Muda só a quantidade da oferta i. As anteriores não mudam. Das seguintes, as que o usuário
   * ajustou (o.fixa) mantêm o tamanho; as outras voltam ao "N em N" (lote.porOferta).
   * Os produtos andam na ordem, e oferta que fica vazia some.
   */
  function mudarQuantidade(lote, i, n) {
    const deOfertas = lote.ofertas.slice(i).reduce((s, o) => s + o.keys.length, 0);
    // produto de fora só entra se faltar para completar esta oferta
    const fila = disponiveis(lote, i).slice(0, Math.max(deOfertas, n));
    const novas = [];
    lote.ofertas.slice(i).forEach((o, j) => {
      const antes = o.keys.length;
      const tamanho = !j ? n : o.fixa || !antes ? antes : lote.porOferta;
      const keys = fila.splice(0, tamanho);
      if (antes && !keys.length) return;
      novas.push({ ...o, keys, fixa: !j || Boolean(o.fixa), disposicao: keys.length === antes ? o.disposicao : null });
    });
    while (fila.length) novas.push({ id: novoId(), keys: fila.splice(0, lote.porOferta), disposicao: null });
    lote.ofertas = [...lote.ofertas.slice(0, i), ...novas];
    lote.ativa = i;
    lote.ajustado = true;
  }

  /* ---------- Tela ---------- */

  function render() {
    const lote = carregar();
    const data = { templates: [], produtos: [], categorias: [] };

    const view = OC.ui.setView(`
      <section class="page page-lote">
        <div class="page-head">
          <a class="link-back" href="#/criar">← Voltar</a>
          <h1>Várias ofertas</h1>
          <span class="spacer"></span>
          <button class="btn btn-ghost" type="button" data-reset>Limpar tudo</button>
        </div>
        <div data-body><div class="empty-hint muted">Carregando…</div></div>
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
        if (!data.templates.some((t) => t.id === lote.templateId)) {
          const doCriar = OC.state.oferta && OC.state.oferta.templateId;
          lote.templateId = data.templates.some((t) => t.id === doCriar) ? doCriar : data.templates[0].id;
        }
        if (!lote.texto && OC.state.listaTexto) lote.texto = OC.state.listaTexto;
        relerLista(lote, data.produtos);
        mount(view, body, lote, data);
      })
      .catch((error) => {
        console.error(error);
        if (body.isConnected) OC.ui.falhaAoCarregar(body, error.message, render);
      });
  }

  function mount(view, body, lote, data) {
    const MAX = OC.render.MAX_ITENS;
    body.innerHTML = `
      <div class="lote">
        <div class="lote-col">
          <div class="card lote-card">
            <p class="panel-title">1. Cole a lista</p>
            <p class="muted small">Um produto por linha, com o preço no fim (ex.: <em>Pernil suíno kg 16.99</em>). O app procura a foto de cada um no banco.</p>
            <textarea class="input lista-text" data-text rows="6" placeholder="Peixe Tilápia kg 17.99&#10;Mussarela isis fatiado 150g 9.89&#10;…"></textarea>
            <p class="small lote-resumo" data-resumo></p>
          </div>
          <div class="card lote-card">
            <div class="lote-card-head">
              <p class="panel-title">2. Produtos</p>
              <span class="small muted" data-dica></span>
            </div>
            <div class="lote-itens" data-itens></div>
          </div>
        </div>

        <div class="lote-col">
          <div class="card lote-card">
            <p class="panel-title">Arte <span class="muted small">(vale para todas as ofertas)</span></p>
            <label class="field"><span>Template</span>
              <select data-template>
                ${data.templates.map((t) => `<option value="${t.id}">${esc(t.nome)}</option>`).join("")}
              </select>
            </label>
            <label class="field"><span>Título da campanha <span class="muted">(opcional)</span></span>
              <input class="input" type="text" data-titulo maxlength="60" placeholder="Ex.: Quinta do Peixe e Queijo" />
              <small class="muted" data-titulo-hint></small>
            </label>
            ${OC.observacao.HTML}
          </div>

          <div class="card lote-card">
            <div class="lote-card-head">
              <p class="panel-title">3. Ofertas</p>
              <span class="spacer"></span>
              <span class="small muted">Redistribuir todas de</span>
              <div class="seg" data-dist role="group" aria-label="Produtos por oferta">
                ${Array.from({ length: MAX }, (_, i) => i + 1).map((n) => `<button type="button" class="seg-btn" data-n="${n}">${n} em ${n}</button>`).join("")}
              </div>
            </div>
            <div class="lote-ofertas" data-ofertas></div>
            <button class="btn btn-outline btn-sm" type="button" data-nova>+ Nova oferta</button>
          </div>
        </div>
      </div>

      <div class="lote-bar">
        <span class="small" data-status></span>
        <span class="spacer"></span>
        <button class="btn btn-primary" type="button" data-gerar>Gerar ofertas</button>
      </div>`;

    const q = (s) => body.querySelector(s);
    const el = {
      text: q("[data-text]"),
      resumo: q("[data-resumo]"),
      dica: q("[data-dica]"),
      itens: q("[data-itens]"),
      template: q("[data-template]"),
      titulo: q("[data-titulo]"),
      tituloHint: q("[data-titulo-hint]"),
      dist: q("[data-dist]"),
      ofertas: q("[data-ofertas]"),
      nova: q("[data-nova]"),
      status: q("[data-status]"),
      gerar: q("[data-gerar]"),
    };

    const template = () => data.templates.find((t) => t.id === lote.templateId);
    const itemPorKey = (key) => lote.itens.find((it) => it.key === key);
    const ofertaDe = (key) => lote.ofertas.findIndex((o) => o.keys.includes(key));
    const produtoDe = (it) => it.produtoId && data.produtos.find((p) => p.id === it.produtoId);
    const temDuvida = (it) => !it.imagemUrl && Boolean(it.opcoes && it.opcoes.length);
    let invalidos = new Set();
    let gerando = false;

    function montarOferta(o) {
      return {
        templateId: lote.templateId,
        titulo: lote.titulo,
        observacao: lote.observacao,
        disposicao: o.disposicao,
        offset: { x: 0, y: 0 },
        itens: o.keys.map(itemPorKey).filter(Boolean).map((it) => ({
          produtoId: it.produtoId,
          imagemUrl: it.imagemUrl,
          nome: it.nome,
          preco: it.preco,
          par: it.par ? { produtoId: it.par.produtoId, imagemUrl: it.par.imagemUrl, nome: it.par.nome } : undefined,
        })),
      };
    }

    function mudou() {
      salvar(lote);
      atualizarStatus();
      desenharPrevias();
    }

    /* ----- prévias (uma de cada vez, sempre com o estado mais novo) ----- */

    const cache = new Map(); // oferta.id → { sig, img }
    const naFila = new Set();
    let fila = Promise.resolve();
    let avisou = false;

    function assinatura(oferta) {
      return JSON.stringify([oferta, (template() || {}).id, (template() || {}).layout]);
    }
    function pintar(id, img) {
      const cv = el.ofertas.querySelector(`[data-oid="${id}"] [data-prev]`);
      if (!cv) return;
      const ctx = cv.getContext("2d");
      ctx.clearRect(0, 0, PREV_W, PREV_H);
      ctx.drawImage(img, 0, 0);
    }
    function desenharPrevias() {
      for (const o of lote.ofertas) {
        const c = cache.get(o.id);
        if (c && c.sig === assinatura(montarOferta(o))) {
          pintar(o.id, c.img);
          continue;
        }
        if (naFila.has(o.id)) continue;
        naFila.add(o.id);
        fila = fila
          .then(async () => {
            naFila.delete(o.id);
            const atual = lote.ofertas.find((x) => x.id === o.id);
            if (!atual || !body.isConnected) return;
            const oferta = montarOferta(atual);
            const sig = assinatura(oferta);
            const pronto = cache.get(o.id);
            if (!pronto || pronto.sig !== sig) {
              const grande = document.createElement("canvas");
              await OC.render.draw(grande, { ...oferta, template: template() }, { preview: true });
              const img = document.createElement("canvas");
              img.width = PREV_W;
              img.height = PREV_H;
              const ctx = img.getContext("2d");
              ctx.imageSmoothingQuality = "high";
              ctx.drawImage(grande, 0, 0, PREV_W, PREV_H);
              cache.set(o.id, { sig, img });
            }
            pintar(o.id, cache.get(o.id).img);
          })
          .catch((error) => {
            console.error(error);
            if (!avisou && body.isConnected) toast(error.message, "error");
            avisou = true;
          });
      }
    }

    /* ----- lista de produtos ----- */

    function renderItens() {
      const ativa = lote.ativa + 1;
      el.dica.textContent = lote.itens.length ? `Clique num produto para pôr ou tirar da Oferta ${ativa}` : "";
      el.itens.innerHTML = lote.itens.length
        ? lote.itens
            .map((it) => {
              const o = ofertaDe(it.key);
              const p = produtoDe(it);
              const info = temDuvida(it)
                ? `<button class="link-duvida" type="button" data-duvida>${it.opcoes.length > 1 ? `Qual destes ${it.opcoes.length}?` : "É o que está no banco?"} Clique para escolher</button>`
                : !it.imagemUrl
                ? `<small class="lista-warn">Sem foto: clique na imagem para escolher</small>`
                : it.juntoEm
                ? `<small class="muted">Já está junto com “${esc(itemPorKey(it.juntoEm).nomeLista)}”</small>`
                : it.par
                ? ""
                : it.manual
                ? `<small class="muted">Foto escolhida: ${esc(p ? p.nome : "")}</small>`
                : `<small class="muted">Achado no banco: ${esc(p ? OC.lista.limparNome(p.nome) : "")}</small>`;
              return `
              <div class="lote-item ${o === lote.ativa ? "is-on" : ""} ${o >= 0 ? "has-oferta" : ""} ${invalidos.has(it.key) ? "is-invalid" : ""}"
                   data-key="${esc(it.key)}" ${o >= 0 ? `style="--of:${cor(o)}"` : ""}>
                <span class="lote-badge" title="${o >= 0 ? `Na oferta ${o + 1}` : "Fora das ofertas"}">${o >= 0 ? o + 1 : "–"}</span>
                <button class="item-thumb checker ${it.imagemUrl ? "" : "is-empty"}" type="button" data-pick title="Escolher foto">
                  ${it.imagemUrl ? OC.juntar.miniatura(it.imagemUrl, it.par && it.par.imagemUrl) : `<span>+ Foto</span>`}
                </button>
                <span class="lote-item-info">
                  <input class="input input-sm" type="text" data-nome value="${esc(it.nome)}" aria-label="Nome na arte" />
                  <span class="lote-linha">${info}${it.juntoEm ? "" : OC.juntar.botoes(it)}</span>
                </span>
                <input class="input input-sm preco" type="text" inputmode="decimal" data-preco value="${esc(it.preco)}" placeholder="R$ 0,00" aria-label="Preço" />
              </div>`;
            })
            .join("")
        : `<p class="muted small">Cole a lista acima para ver os produtos aqui.</p>`;
      const achados = lote.itens.filter((it) => it.imagemUrl).length;
      const duvidas = lote.itens.filter(temDuvida).length;
      const semFoto = lote.itens.length - achados - duvidas;
      el.resumo.innerHTML = lote.itens.length
        ? `<strong>${lote.itens.length}</strong> produtos lidos · ${achados} com foto` +
          (duvidas ? ` · <button class="link-duvida" type="button" data-duvidas>${duvidas} para você escolher</button>` : "") +
          (semFoto ? ` · <span class="lista-warn">${semFoto} sem foto</span>` : "")
        : "";
    }

    function alternar(key) {
      if (!lote.ofertas.length) lote.ofertas.push({ id: novoId(), keys: [], disposicao: null });
      const alvo = lote.ofertas[lote.ativa];
      if (alvo.keys.includes(key)) {
        alvo.keys = alvo.keys.filter((k) => k !== key);
      } else {
        if (alvo.keys.length >= MAX) {
          toast(`A Oferta ${lote.ativa + 1} já tem ${MAX} produtos (o máximo por arte).`, "error");
          return;
        }
        const origem = lote.ofertas.find((o) => o.keys.includes(key));
        if (origem) {
          origem.keys = origem.keys.filter((k) => k !== key);
          origem.fixa = true;
        }
        alvo.keys.push(key);
        delete itemPorKey(key).juntoEm; // a pessoa quer a linha de volta, sozinha
      }
      alvo.fixa = true;
      lote.ajustado = true;
      renderItens();
      renderOfertas();
      mudou();
    }

    el.itens.addEventListener("click", (event) => {
      const row = event.target.closest(".lote-item");
      if (!row) return;
      const it = itemPorKey(row.dataset.key);
      if (event.target.closest("[data-duvida]")) return perguntar([it]);
      if (event.target.closest("[data-pick]")) return temDuvida(it) ? perguntar([it]) : escolherFoto(it);
      if (event.target.closest("[data-juntar]")) return juntarCom(it);
      if (event.target.closest("[data-separar]")) return separar(it);
      if (event.target.closest("input")) return;
      alternar(it.key);
    });
    el.itens.addEventListener("input", (event) => {
      const row = event.target.closest(".lote-item");
      if (!row) return;
      const it = itemPorKey(row.dataset.key);
      if (event.target.matches("[data-nome]")) {
        it.nome = event.target.value;
        it.nomeEditado = true;
      }
      if (event.target.matches("[data-preco]")) {
        it.preco = event.target.value;
        it.precoEditado = true;
      }
      if (invalidos.delete(it.key)) row.classList.remove("is-invalid");
      renderChips();
      mudou();
    });
    el.itens.addEventListener(
      "blur",
      (event) => {
        if (!event.target.matches("[data-preco]")) return;
        const it = itemPorKey(event.target.closest(".lote-item").dataset.key);
        if (!it) return; // a linha saiu da lista
        it.preco = OC.render.formatPreco(it.preco);
        event.target.value = it.preco;
        mudou();
      },
      true
    );

    /** Mostra os produtos possíveis das linhas em dúvida para a pessoa escolher. */
    function perguntar(itens) {
      if (!itens.length || document.querySelector(".modal-backdrop")) return;
      // a mesma linha repetida na lista: pergunta uma vez e vale para todas
      itens = itens.filter((it, i) => itens.findIndex((x) => x.nomeLista === it.nomeLista) === i);
      OC.duvidas.open({
        linhas: itens.map((it) => ({
          nome: it.nomeLista,
          preco: it.preco,
          opcoes: it.opcoes.map((id) => data.produtos.find((p) => p.id === id)).filter(Boolean),
        })),
        onPronto(respostas, pares) {
          respostas.forEach((produto, i) => {
            if (produto === undefined) return;
            lote.itens.filter((it) => it.nomeLista === itens[i].nomeLista && temDuvida(it)).forEach((it) => {
              if (produto) Object.assign(it, { produtoId: produto.id, imagemUrl: produto.imagem_url, manual: true, nomeDoBanco: true });
              else it.nenhum = true;
              if (produto && pares[i]) OC.juntar.juntar(it, pares[i]);
              invalidos.delete(it.key);
            });
          });
          relerTudo();
        },
      });
    }
    el.resumo.addEventListener("click", (event) => {
      if (event.target.closest("[data-duvidas]")) perguntar(lote.itens.filter(temDuvida));
    });

    /** Uma linha mudou de produto: confere a lista (um produto novo pode servir para outras) e redesenha. */
    function relerTudo() {
      relerLista(lote, data.produtos);
      renderItens();
      renderOfertas();
      mudou();
    }

    /** Escolhe o segundo produto da linha: duas fotos, um nome e um preço só. */
    function juntarCom({ key }) {
      OC.juntar.escolher(itemPorKey(key), data, async (produto) => {
        let it = itemPorKey(key);
        if (!it) return; // a linha saiu da lista
        const auto = !it.manual;
        OC.juntar.juntar(it, produto, produtoDe(it));
        it.par.auto = auto; // ao separar, a linha volta a procurar sozinha no banco
        if (auto) Object.assign(it, { manual: true, nomeDoBanco: true });
        relerTudo();

        it = itemPorKey(key);
        const outra = lote.itens.find((x) => x.key !== key && !x.par && !x.juntoEm && x.produtoId === produto.id);
        if (!outra) return;
        const o = ofertaDe(outra.key);
        if (!(await OC.juntar.perguntarRepetido(it, outra, o < 0 ? "em outra linha da lista" : `na Oferta ${o + 1}`))) return;
        it = itemPorKey(key);
        const linha = itemPorKey(outra.key);
        if (!it || !it.par || !linha) return;
        if (!it.preco.trim()) Object.assign(it, { preco: linha.preco, precoEditado: true });
        linha.juntoEm = key;
        const origem = lote.ofertas.find((x) => x.keys.includes(linha.key));
        if (origem) {
          origem.keys = origem.keys.filter((k) => k !== linha.key);
          origem.fixa = true;
          lote.ajustado = true;
        }
        relerTudo();
      });
    }

    function separar(it) {
      const { auto } = it.par;
      const devolvidas = lote.itens.filter((x) => x.juntoEm === it.key);
      const voltou = OC.juntar.separar(it);
      if (auto) Object.assign(it, { manual: false, nomeDoBanco: false });
      relerTudo();
      if (devolvidas.length) toast(`Separado. “${devolvidas[0].nome}” está fora das ofertas: clique nele para pôr de volta.`);
      else if (!voltou) toast("Separado. O nome foi digitado por você: confira se ainda está certo.");
    }

    function escolherFoto({ key }) {
      let it = itemPorKey(key);
      OC.picker.open({
        produtos: data.produtos,
        categorias: data.categorias,
        selecionadoId: it.produtoId,
        semId: it.par ? it.par.produtoId : null,
        nome: it.nomeLista,
        onChoose(produto) {
          it = itemPorKey(key); // a lista pode ter sido relida com a janela aberta
          if (!it) return;
          it.produtoId = produto.id;
          it.imagemUrl = produto.imagem_url;
          it.manual = true;
          it.nomeDoBanco = false;
          if (it.par) it.par.auto = false;
          invalidos.delete(it.key);
          relerTudo();
        },
      });
    }

    /* ----- ofertas ----- */

    function opcoesDisposicao(o) {
      const n = o.keys.length;
      if (!n) return "";
      const lista = OC.render.disposicoes(n);
      const atual = lista.some((d) => d.id === o.disposicao) ? o.disposicao : lista[0].id;
      if (lista.length < 2) return "";
      return `<label class="lote-disp"><span class="small muted">Disposição</span>
        <select class="input input-sm" data-disp>${lista
          .map((d) => `<option value="${d.id}" ${d.id === atual ? "selected" : ""}>${esc(d.nome)}</option>`)
          .join("")}</select></label>`;
    }

    function opcoesQuantidade(o, i) {
      const max = disponiveis(lote, i).length;
      const n = o.keys.length;
      return `<label class="lote-disp"><span class="small muted">Quantidade</span>
        <select class="input input-sm" data-qtd ${max ? "" : "disabled"}>${n ? "" : `<option value="0" selected disabled>0 produtos</option>`}${Array.from({ length: MAX }, (_, k) => k + 1)
          .map((k) => `<option value="${k}" ${k === n ? "selected" : ""} ${k > max ? "disabled" : ""}>${k} produto${k > 1 ? "s" : ""}</option>`)
          .join("")}</select></label>`;
    }

    function chips(o) {
      return o.keys.length
        ? `<ul class="lote-chips">${o.keys
            .map((k) => {
              const it = itemPorKey(k);
              return `<li><span>${esc(it ? it.nome : k)}</span><b>${esc(it ? it.preco : "")}</b>
                <button type="button" class="chip-x" data-tira="${esc(k)}" aria-label="Tirar da oferta">✕</button></li>`;
            })
            .join("")}</ul>`
        : `<p class="muted small">Vazia. Selecione e clique nos produtos à esquerda.</p>`;
    }

    function renderChips() {
      lote.ofertas.forEach((o) => {
        const box = el.ofertas.querySelector(`[data-oid="${o.id}"] [data-chips]`);
        if (box) box.innerHTML = chips(o);
      });
    }

    function renderOfertas() {
      el.ofertas.innerHTML = lote.ofertas
        .map((o, i) => {
          const ativa = i === lote.ativa;
          const n = o.keys.length;
          return `
          <div class="lote-oferta ${ativa ? "is-active" : ""}" data-oid="${o.id}" style="--of:${cor(i)}">
            <canvas class="lote-prev" width="${PREV_W}" height="${PREV_H}" data-prev aria-label="Prévia da oferta ${i + 1}"></canvas>
            <div class="lote-oferta-body">
              <div class="lote-oferta-head">
                <span class="lote-badge">${i + 1}</span>
                <strong>Oferta ${i + 1}</strong>
                <span class="muted small">${n} produto${n === 1 ? "" : "s"}</span>
                <span class="spacer"></span>
                <button class="icon-btn" type="button" data-del title="Remover oferta">🗑</button>
              </div>
              <div data-chips>${chips(o)}</div>
              <div class="lote-opcoes">${opcoesQuantidade(o, i)}${opcoesDisposicao(o)}</div>
              ${ativa ? `<span class="tag lote-tag">Selecionada: clique nos produtos</span>` : `<button class="btn btn-ghost btn-sm" type="button" data-sel>Selecionar</button>`}
            </div>
          </div>`;
        })
        .join("");
      el.dist.querySelectorAll("[data-n]").forEach((b) => b.classList.toggle("is-active", !lote.ajustado && Number(b.dataset.n) === lote.porOferta));
      desenharPrevias();
    }

    el.ofertas.addEventListener("click", async (event) => {
      const card = event.target.closest(".lote-oferta");
      if (!card) return;
      const i = lote.ofertas.findIndex((o) => o.id === card.dataset.oid);
      const o = lote.ofertas[i];
      const tira = event.target.closest("[data-tira]");
      if (tira) {
        o.keys = o.keys.filter((k) => k !== tira.dataset.tira);
        o.fixa = true;
        lote.ajustado = true;
      } else if (event.target.closest("[data-del]")) {
        if (o.keys.length && !(await OC.ui.confirmDialog(`Remover a Oferta ${i + 1}? Os produtos dela ficam fora das ofertas.`, { confirmText: "Remover" }))) return;
        lote.ofertas.splice(i, 1);
        cache.delete(o.id);
        lote.ajustado = true;
        if (lote.ativa >= lote.ofertas.length) lote.ativa = Math.max(0, lote.ofertas.length - 1);
        else if (lote.ativa > i) lote.ativa--;
      } else if (event.target.closest("select")) {
        return;
      } else {
        lote.ativa = i;
      }
      renderItens();
      renderOfertas();
      mudou();
    });
    el.ofertas.addEventListener("change", (event) => {
      if (event.target.matches("[data-qtd]")) {
        const i = lote.ofertas.findIndex((x) => x.id === event.target.closest(".lote-oferta").dataset.oid);
        mudarQuantidade(lote, i, Number(event.target.value));
        renderItens();
        renderOfertas();
        mudou();
        // a lista foi redesenhada: devolve o foco para quem usa o teclado
        el.ofertas.querySelector(`[data-oid="${lote.ofertas[i].id}"] [data-qtd]`).focus({ preventScroll: true });
        return;
      }
      if (!event.target.matches("[data-disp]")) return;
      const o = lote.ofertas.find((x) => x.id === event.target.closest(".lote-oferta").dataset.oid);
      o.disposicao = event.target.value;
      o.fixa = true;
      lote.ajustado = true;
      mudou();
    });

    el.nova.addEventListener("click", () => {
      lote.ofertas.push({ id: novoId(), keys: [], disposicao: null });
      lote.ativa = lote.ofertas.length - 1;
      lote.ajustado = true;
      renderItens();
      renderOfertas();
      mudou();
      el.ofertas.lastElementChild.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });

    el.dist.addEventListener("click", async (event) => {
      const b = event.target.closest("[data-n]");
      if (!b || !lote.itens.length) return;
      const n = Number(b.dataset.n);
      if (lote.ajustado && !(await OC.ui.confirmDialog(`Refazer as ofertas com ${n} produto${n > 1 ? "s" : ""} em cada, na ordem da lista?`, { confirmText: "Redistribuir" }))) return;
      lote.exato = true;
      distribuir(lote, n);
      renderItens();
      renderOfertas();
      mudou();
    });

    /* ----- texto, template, título, observação ----- */

    let timerTexto = null;
    let colou = false; // só pergunta sozinho ao colar; digitando, a janela atrapalharia
    el.text.addEventListener("paste", () => (colou = true));
    el.text.addEventListener("input", () => {
      lote.texto = el.text.value;
      OC.state.listaTexto = lote.texto;
      clearTimeout(timerTexto);
      timerTexto = setTimeout(lerTexto, 250);
    });
    function lerTexto() {
      clearTimeout(timerTexto);
      timerTexto = null;
      if (!body.isConnected) return salvar(lote); // trocou de tela: a lista é relida na volta
      relerLista(lote, data.produtos);
      invalidos = new Set();
      renderItens();
      renderOfertas();
      mudou();
      if (colou) perguntar(lote.itens.filter(temDuvida));
      colou = false;
    }

    function syncTemplateFields() {
      const layout = (template() || {}).layout || {};
      el.titulo.disabled = !layout.titulo;
      el.tituloHint.textContent = layout.titulo ? "" : "Este template não tem área de título marcada (o título já vem no fundo).";
      obs.setAtivo(layout.observacao);
    }
    el.template.addEventListener("change", () => {
      lote.templateId = el.template.value;
      syncTemplateFields();
      mudou();
    });
    el.titulo.addEventListener("input", () => {
      lote.titulo = el.titulo.value;
      mudou();
    });
    const obs = OC.observacao.ligar(body, lote, mudou);

    /* ----- status e gerar ----- */

    function atualizarStatus() {
      const prontas = lote.ofertas.filter((o) => o.keys.length).length;
      const fora = lote.itens.filter((it) => !it.juntoEm && ofertaDe(it.key) < 0).length;
      const usados = lote.itens.filter((it) => ofertaDe(it.key) >= 0);
      const duvidas = usados.filter(temDuvida).length;
      const semFoto = usados.filter((it) => !it.imagemUrl).length - duvidas;
      const partes = [`<strong>${prontas}</strong> oferta${prontas === 1 ? "" : "s"} para gerar`];
      if (fora) partes.push(`${fora} produto${fora === 1 ? "" : "s"} fora das ofertas`);
      if (duvidas) partes.push(`${duvidas} para você escolher`);
      if (semFoto) partes.push(`<span class="lista-warn">${semFoto} sem foto</span>`);
      el.status.innerHTML = partes.join(" · ");
      if (gerando) return; // o botão mostra o andamento
      el.gerar.disabled = !prontas;
      el.gerar.textContent = prontas > 1 ? `Gerar ${prontas} ofertas` : "Gerar oferta";
    }

    el.gerar.addEventListener("click", async () => {
      if (timerTexto) lerTexto(); // clicou logo depois de digitar
      const usadas = lote.ofertas.map((o, i) => ({ o, numero: i + 1 })).filter((x) => x.o.keys.length);
      if (!usadas.length) return;
      const duvidas = usadas.flatMap(({ o }) => o.keys.map(itemPorKey)).filter(temDuvida);
      if (document.querySelector(".modal-backdrop")) return;
      if (duvidas.length) return perguntar(duvidas);
      invalidos = new Set();
      usadas.forEach(({ o }) =>
        o.keys.forEach((k) => {
          const it = itemPorKey(k);
          if (!it.imagemUrl || !it.nome.trim() || !it.preco.trim()) invalidos.add(k);
        })
      );
      if (invalidos.size) {
        renderItens();
        toast(`Falta foto, nome ou preço em ${invalidos.size === 1 ? "1 produto" : invalidos.size + " produtos"} (marcados em vermelho).`, "error");
        const primeiro = el.itens.querySelector(".lote-item.is-invalid");
        if (primeiro) primeiro.scrollIntoView({ block: "center", behavior: "smooth" });
        return;
      }
      const faltaObs = obs.validar();
      if (faltaObs) return toast(faltaObs, "error");
      lote.itens.forEach((it) => (it.preco = OC.render.formatPreco(it.preco)));
      gerando = true;
      el.gerar.disabled = true;
      const tpl = template();
      // cópia de agora: mexer na tela durante a geração não mistura versões
      const pedidos = usadas.map(({ o, numero }) => ({ numero, oferta: montarOferta(o) }));
      const artes = [];
      try {
        for (const [j, { numero, oferta }] of pedidos.entries()) {
          if (!body.isConnected) break; // foi para outra tela: cancela
          el.gerar.textContent = `Gerando ${j + 1} de ${pedidos.length}…`;
          const blob = await OC.render.exportBlob({ ...oferta, template: tpl }, "image/png");
          if (!blob) throw new Error("O navegador não conseguiu gerar a imagem.");
          artes.push({ numero, oferta, blob, url: URL.createObjectURL(blob) });
        }
        gerando = false;
      } catch (error) {
        gerando = false;
        console.error(error);
        artes.forEach((a) => URL.revokeObjectURL(a.url));
        toast(
          error && error.name === "SecurityError"
            ? "O navegador bloqueou a exportação por causa de uma imagem externa. Recarregue a página (F5) e tente de novo."
            : error.message,
          "error"
        );
        atualizarStatus();
        return;
      }
      if (!body.isConnected) return artes.forEach((a) => URL.revokeObjectURL(a.url));
      if (OC.state.artes) OC.state.artes.lista.forEach((a) => URL.revokeObjectURL(a.url));
      OC.state.artes = { criadaEm: new Date(), template: tpl, lista: artes };
      salvar(lote);
      location.hash = "#/artes";
    });

    view.querySelector("[data-reset]").onclick = async () => {
      const ok = await OC.ui.confirmDialog("Apagar a lista e todas as ofertas montadas aqui?", { confirmText: "Limpar tudo", danger: true });
      if (!ok) return;
      clearTimeout(timerTexto);
      clearTimeout(timerSalvar);
      OC.state.lote = novoLote(lote.templateId);
      OC.state.listaTexto = "";
      try {
        localStorage.removeItem(CHAVE);
      } catch (_) {
        /* ignora */
      }
      render();
    };

    /* ----- estado inicial ----- */

    el.text.value = lote.texto;
    el.template.value = lote.templateId;
    el.titulo.value = lote.titulo;
    syncTemplateFields();
    renderItens();
    renderOfertas();
    atualizarStatus();
    salvar(lote);
    if (!lote.texto) el.text.focus();
  }

  OC.views = OC.views || {};
  OC.views.lote = { render, _regras: { relerLista, distribuir, mudarQuantidade, novoLote } };
})();
