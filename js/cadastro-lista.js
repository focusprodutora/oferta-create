/*
 * "Cadastrar por lista": cola a lista de ofertas, separa os produtos que ainda não estão
 * no banco e cadastra um por um: abre a busca de fotos em outra janela, a pessoa copia a
 * foto, cola aqui com Ctrl+V, confere e salva.
 */
(function () {
  const OC = (window.OC = window.OC || {});
  const { escapeHtml: esc, toast, normalize } = OC.ui;

  const CHAVE_BUSCADOR = "oc-buscador";
  // O Google isola a própria janela (Cross-Origin-Opener-Policy), então cada busca abre uma nova.
  // O Bing deixa reaproveitar a mesma.
  const BUSCADORES = {
    google: { nome: "Google", url: "https://www.google.com/search?udm=2&q=" },
    bing: { nome: "Bing (usa sempre a mesma janela)", url: "https://www.bing.com/images/search?q=" },
  };

  function lerBuscador() {
    try {
      const v = localStorage.getItem(CHAVE_BUSCADOR);
      return BUSCADORES[v] ? v : "google";
    } catch (_) {
      return "google";
    }
  }

  /** "Paleta suína kg" → "Paleta suína": a unidade solta só atrapalha a busca. */
  function termoBusca(nome) {
    return nome.replace(/[\s\-–—]+$/, "").replace(/\s+(kg|un|und|unid|unidade|pct)\.?$/i, "").trim() || nome;
  }

  /** Lista → { faltam:[nome], achados:[{nome, produto}] }, sem repetir nomes iguais. */
  function separar(texto, produtos) {
    const vistos = new Set();
    const faltam = [];
    const achados = [];
    for (const { nome } of OC.lista.parse(texto)) {
      const chave = normalize(nome);
      if (!chave || vistos.has(chave)) continue;
      vistos.add(chave);
      const r = OC.lista.achar(nome, produtos);
      const produto = r.produto || r.opcoes[0];
      if (produto) achados.push({ nome, produto, parecido: !r.produto });
      else faltam.push(nome);
    }
    return { faltam, achados };
  }

  /** opts: { produtos, categorias, onSalvo(produto) } */
  function open({ produtos, categorias = [], onSalvo }) {
    const fila = []; // { nome, status: "falta" | "salvo" | "pulado" }
    let achados = [];
    let atual = -1;
    let foto = null; // { original, semFundo, usarSemFundo, url }
    let vez = 0; // muda a cada troca de produto/foto: descarta processamento atrasado
    let salvando = false;

    const modal = OC.ui.openModal({
      title: "Cadastrar por lista",
      wide: true,
      // quem volta da janela da busca costuma clicar em qualquer lugar da página
      segura: () => fila.some((f) => f.status === "falta"),
      body: `
        <div class="cad-passo" data-passo-lista>
          <p>Cole a lista. O app mostra quais produtos ainda não estão no banco. O preço é ignorado.</p>
          <textarea class="input lista-text" data-texto rows="8" placeholder="Paleta suína kg 15.99&#10;Mussarela isis fatiado 150g 9.89&#10;…"></textarea>
          <div class="modal-actions">
            <button class="btn btn-ghost" type="button" data-close>Cancelar</button>
            <button class="btn btn-primary" type="button" data-comecar>Ver o que falta</button>
          </div>
        </div>
        <div class="cad" data-passo-fotos hidden>
          <div class="cad-lado">
            <p class="small"><strong data-conta></strong></p>
            <div class="cad-fila" data-fila></div>
            <details class="small" data-achados-box>
              <summary data-achados-titulo></summary>
              <div class="cad-achados" data-achados></div>
            </details>
            <button class="btn btn-ghost btn-sm" type="button" data-voltar>← Trocar a lista</button>
          </div>
          <div class="cad-atual" data-atual></div>
        </div>`,
      onClose: () => {
        document.removeEventListener("paste", onPaste);
        vez++;
        soltarFoto();
      },
    });
    const m = modal.el;
    const q = (s) => m.querySelector(s);
    const texto = q("[data-texto]");
    texto.value = OC.state.cadastroTexto || OC.state.listaTexto || "";

    let categoriaId = "";
    let buscador = lerBuscador();

    function soltarFoto() {
      if (foto) URL.revokeObjectURL(foto.url);
      foto = null;
    }

    /* ----- passo 1: lista ----- */

    function comecar() {
      OC.state.cadastroTexto = texto.value;
      const r = separar(texto.value, produtos);
      if (!r.faltam.length && !r.achados.length) return toast("Cole a lista com um produto por linha.", "error");
      fila.length = 0;
      r.faltam.forEach((nome) => fila.push({ nome, status: "falta" }));
      achados = r.achados;
      q("[data-passo-lista]").hidden = true;
      q("[data-passo-fotos]").hidden = false;
      irPara(fila.length ? 0 : -1);
    }
    q("[data-comecar]").addEventListener("click", comecar);
    q("[data-voltar]").addEventListener("click", () => {
      if (salvando) return;
      vez++;
      soltarFoto();
      atual = -1;
      q("[data-passo-fotos]").hidden = true;
      q("[data-passo-lista]").hidden = false;
      texto.focus();
    });

    /* ----- passo 2: uma foto por produto ----- */

    function irPara(i) {
      vez++;
      soltarFoto();
      atual = i;
      renderLado();
      renderAtual();
    }

    /** Próximo que falta depois do atual (dando a volta), ou -1. */
    function proximo() {
      for (let k = 1; k <= fila.length; k++) {
        const i = (atual + k) % fila.length;
        if (fila[i].status === "falta") return i;
      }
      return -1;
    }

    function renderLado() {
      const faltam = fila.filter((f) => f.status === "falta").length;
      q("[data-conta]").textContent = fila.length ? `${faltam} de ${fila.length} para cadastrar` : "Nada para cadastrar";
      const marca = { falta: "", salvo: "✓", pulado: "pulado" };
      q("[data-fila]").innerHTML = fila
        .map(
          (f, i) => `
          <button type="button" class="cad-item is-${f.status} ${i === atual ? "is-atual" : ""}" data-i="${i}" ${f.status === "salvo" ? "disabled" : ""}>
            <span>${esc(f.nome)}</span><small>${marca[f.status]}</small>
          </button>`
        )
        .join("");
      q("[data-achados-box]").hidden = !achados.length;
      q("[data-achados-titulo]").textContent = `${achados.length} já ${achados.length === 1 ? "está" : "estão"} no banco`;
      q("[data-achados]").innerHTML = achados
        .map(
          (a, i) => `
          <div class="cad-achado">
            <img class="checker" src="${esc(a.produto.imagem_url)}" alt="" crossorigin="anonymous" loading="lazy" />
            <span>${esc(a.nome)}<br /><small class="muted">${a.parecido ? "parecido com" : "usa"}: ${esc(OC.lista.limparNome(a.produto.nome))}</small></span>
            <button type="button" class="btn btn-ghost btn-sm" data-mesmo="${i}" title="Não é o mesmo produto: cadastrar com outra foto">Não é esse</button>
          </div>`
        )
        .join("");
      const item = q(".cad-item.is-atual");
      if (item) item.scrollIntoView({ block: "nearest" });
    }

    q("[data-fila]").addEventListener("click", (event) => {
      const b = event.target.closest("[data-i]");
      if (!b || salvando) return;
      const i = Number(b.dataset.i);
      fila[i].status = "falta";
      irPara(i);
    });
    q("[data-achados]").addEventListener("click", (event) => {
      const b = event.target.closest("[data-mesmo]");
      if (!b || salvando) return;
      const [a] = achados.splice(Number(b.dataset.mesmo), 1);
      fila.push({ nome: a.nome, status: "falta" });
      if (atual < 0) irPara(fila.length - 1);
      else renderLado();
    });

    function renderAtual() {
      const box = q("[data-atual]");
      if (atual < 0) {
        const salvos = fila.filter((f) => f.status === "salvo").length;
        const pulados = fila.filter((f) => f.status === "pulado").length;
        box.innerHTML = `
          <div class="cad-fim">
            <h3>${fila.length ? "Lista concluída!" : "Todos já estão no banco!"}</h3>
            <p class="muted">${fila.length ? `${salvos} cadastrado${salvos === 1 ? "" : "s"}${pulados ? ` · ${pulados} pulado${pulados === 1 ? "" : "s"}` : ""}` : "Não falta cadastrar nenhum produto desta lista."}</p>
            <button class="btn btn-primary" type="button" data-fechar>Concluir</button>
          </div>`;
        box.querySelector("[data-fechar]").addEventListener("click", modal.close);
        return;
      }
      box.innerHTML = `
        <label class="field"><span>Nome no banco</span>
          <input class="input" type="text" data-nome maxlength="120" value="${esc(fila[atual].nome)}" />
        </label>
        <div class="cad-busca">
          <button class="btn btn-primary" type="button" data-buscar>🔍 Buscar foto</button>
          <select class="input" data-buscador aria-label="Onde buscar">
            ${Object.entries(BUSCADORES).map(([k, b]) => `<option value="${k}" ${k === buscador ? "selected" : ""}>${b.nome}</option>`).join("")}
          </select>
        </div>
        <div class="cad-foto checker" data-foto>
          <p>Na janela da busca, clique com o botão direito na foto → <strong>Copiar imagem</strong>.<br />Volte aqui e aperte <strong>Ctrl+V</strong>.</p>
        </div>
        <div class="cad-opcoes">
          <label class="check-line" data-fundo-box hidden><input type="checkbox" data-fundo /> Sem fundo</label>
          <button class="btn btn-ghost btn-sm" type="button" data-arquivo>⇪ Enviar arquivo</button>
          <input type="file" accept="image/png,image/jpeg,image/webp" hidden data-file />
          <select class="input input-sm" data-cat aria-label="Categoria">
            <option value="">Sem categoria</option>
            ${categorias.map((c) => `<option value="${c.id}" ${String(c.id) === categoriaId ? "selected" : ""}>${esc(c.nome)}</option>`).join("")}
          </select>
        </div>
        <p class="small lista-warn" data-erro hidden></p>
        <div class="modal-actions">
          <button class="btn btn-ghost" type="button" data-pular>Pular</button>
          <button class="btn btn-primary" type="button" data-salvar disabled>Salvar e ir para o próximo</button>
        </div>`;
      const b = (s) => box.querySelector(s);
      b("[data-buscar]").addEventListener("click", buscar);
      b("[data-buscador]").addEventListener("change", (event) => {
        buscador = event.target.value;
        try {
          localStorage.setItem(CHAVE_BUSCADOR, buscador);
        } catch (_) {
          /* sem armazenamento: vale só agora */
        }
      });
      b("[data-arquivo]").addEventListener("click", () => b("[data-file]").click());
      b("[data-file]").addEventListener("change", (event) => {
        const arquivo = event.target.files[0];
        event.target.value = ""; // deixa escolher o mesmo arquivo de novo
        if (arquivo) usarFoto(arquivo);
      });
      b("[data-cat]").addEventListener("change", (event) => (categoriaId = event.target.value));
      b("[data-fundo]").addEventListener("change", (event) => {
        if (!foto) return;
        foto.usarSemFundo = event.target.checked;
        mostrarFoto();
      });
      b("[data-pular]").addEventListener("click", () => {
        if (salvando) return;
        fila[atual].status = "pulado";
        irPara(proximo());
      });
      b("[data-salvar]").addEventListener("click", salvar);
    }

    function erro(msg) {
      const e = q("[data-erro]");
      if (!e) return;
      e.hidden = !msg;
      e.textContent = msg || "";
    }

    function buscar() {
      const nome = q("[data-nome]").value.trim() || fila[atual].nome;
      const w = Math.min(900, Math.round(screen.availWidth / 2));
      const medidas = `popup,width=${w},height=${screen.availHeight - 80},left=${screen.availWidth - w},top=0`;
      const janela = window.open(BUSCADORES[buscador].url + encodeURIComponent(termoBusca(nome)), "oc-busca-foto", medidas);
      if (janela) janela.focus();
      else erro("O navegador bloqueou a janela da busca. Permita pop-ups para este site e clique de novo.");
    }

    async function usarFoto(blob) {
      if (salvando || atual < 0) return;
      const minha = ++vez;
      erro("");
      q("[data-salvar]").disabled = true;
      q("[data-foto]").innerHTML = "<p>Preparando a foto…</p>";
      try {
        const original = await OC.data.toPngFile(blob, "produto");
        const r = await OC.recorte.removerFundoBranco(original).catch(() => null);
        if (minha !== vez) return;
        const semFundo = r && r.removido ? r.file : null;
        soltarFoto();
        foto = { original, semFundo, usarSemFundo: Boolean(semFundo) && OC.recorte.autoLigado(), url: "" };
        mostrarFoto();
      } catch (error) {
        if (minha !== vez) return;
        soltarFoto();
        q("[data-foto]").innerHTML = "<p>Tente outra foto e aperte <strong>Ctrl+V</strong>.</p>";
        erro(error.message);
      }
    }

    function mostrarFoto() {
      if (foto.url) URL.revokeObjectURL(foto.url);
      foto.url = URL.createObjectURL(foto.usarSemFundo ? foto.semFundo : foto.original);
      q("[data-foto]").innerHTML = `<img src="${foto.url}" alt="Foto escolhida" />`;
      q("[data-fundo-box]").hidden = !foto.semFundo;
      q("[data-fundo]").checked = foto.usarSemFundo;
      q("[data-salvar]").disabled = false;
      q("[data-salvar]").focus(); // Enter salva
    }

    async function salvar() {
      if (salvando || !foto) return;
      const nome = q("[data-nome]").value.trim();
      if (!nome) return erro("Digite o nome do produto.");
      salvando = true;
      const botao = q("[data-salvar]");
      botao.disabled = true;
      botao.textContent = "Salvando…";
      erro("");
      const item = fila[atual];
      try {
        const produto = await OC.data.createProduto({ nome, categoriaId, file: foto.usarSemFundo ? foto.semFundo : foto.original });
        item.nome = nome;
        item.status = "salvo";
        onSalvo(produto);
        salvando = false;
        if (m.isConnected) irPara(proximo());
      } catch (error) {
        salvando = false;
        if (!m.isConnected) return toast(error.message, "error");
        botao.disabled = false;
        botao.textContent = "Salvar e ir para o próximo";
        erro(error.message);
      }
    }

    function onPaste(event) {
      if (!m.isConnected) return document.removeEventListener("paste", onPaste);
      if (atual < 0) return;
      const imagem = [...(event.clipboardData?.files || [])].find((f) => f.type.startsWith("image/"));
      if (imagem) {
        event.preventDefault();
        usarFoto(imagem);
        return;
      }
      const link = (event.clipboardData?.getData("text") || "").trim();
      if (!/^https?:\/\//i.test(link)) return;
      event.preventDefault();
      const minha = ++vez;
      erro("");
      OC.data.fetchImageFromUrl(link).then(
        (f) => minha === vez && usarFoto(f),
        (error) => minha === vez && erro(error.message)
      );
    }
    document.addEventListener("paste", onPaste);
    texto.focus();
  }

  OC.cadastroLista = { open, separar, termoBusca };
})();
