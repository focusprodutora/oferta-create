/*
 * Janela "Qual é o produto?": quando a linha da lista serve para mais de um produto do banco
 * (ex.: "Arroz 1kg" e o banco tem Beleza, Brilhante e Pop), a pessoa escolhe na foto.
 * Se a linha fala de dois ("aurora ou seara"), dá para marcar os dois e juntar as fotos.
 * Usada em Várias ofertas e em "Colar lista".
 */
(function () {
  const OC = (window.OC = window.OC || {});
  const { escapeHtml: esc } = OC.ui;

  /**
   * linhas: [{ nome, preco, opcoes: [produto] }]
   * onPronto(respostas, pares): respostas tem uma por linha — produto, null ("nenhum destes") ou
   * undefined (sem resposta); pares tem o segundo produto das linhas em que a pessoa marcou dois.
   */
  function open({ linhas, onPronto }) {
    const dois = linhas.map((l) => l.opcoes.length > 1 && OC.juntar.pedeDois(l.nome));
    // posições marcadas em cada linha (-1 = nenhum destes); se só há duas opções, já vêm as duas
    const marcados = linhas.map((l, i) => (dois[i] && l.opcoes.length === 2 ? [0, 1] : []));
    const direto = linhas.length === 1 && !dois[0]; // uma dúvida só: o clique já resolve
    let mexeu = false;
    const modal = OC.ui.openModal({
      title: linhas.length === 1 ? "Qual é o produto?" : `Quais são os produtos? (${linhas.length})`,
      wide: true,
      segura: () => mexeu,
      body: `
        ${dois.every(Boolean) ? "" : `<p class="muted small">A lista não diz qual é a marca ou o tipo. Clique no produto certo.</p>`}
        ${linhas
          .map(
            (l, i) => `
          <fieldset class="duvida" data-linha="${i}">
            <legend><strong>${esc(l.nome)}</strong>${l.preco ? ` <span class="muted">${esc(l.preco)}</span>` : ""}</legend>
            ${dois[i] ? `<p class="small duvida-dois">A lista fala de dois produtos: marque os dois para juntar as fotos num item só.</p>` : ""}
            <div class="product-grid duvida-grid">
              ${l.opcoes
                .map(
                  (p, k) => `
                <button class="product-card" type="button" data-op="${k}" aria-pressed="false">
                  <span class="product-thumb checker"><img src="${esc(p.imagem_url)}" alt="" loading="lazy" crossorigin="anonymous" /></span>
                  <span class="product-name">${esc(OC.lista.limparNome(p.nome))}</span>
                </button>`
                )
                .join("")}
              <button class="product-card duvida-nenhum" type="button" data-op="-1" aria-pressed="false">Nenhum destes</button>
            </div>
          </fieldset>`
          )
          .join("")}
        <div class="modal-actions duvida-acoes">
          <span class="small muted" data-falta></span>
          <button class="btn btn-ghost" type="button" data-close>Decidir depois</button>
          <button class="btn btn-primary" type="button" data-ok disabled>Usar escolhidos</button>
        </div>`,
    });
    const m = modal.el;

    function confirmar() {
      modal.close();
      onPronto(
        linhas.map((l, i) => (marcados[i].length ? l.opcoes[marcados[i][0]] || null : undefined)),
        linhas.map((l, i) => l.opcoes[marcados[i][1]])
      );
    }

    function pintar(i) {
      m.querySelectorAll(`[data-linha="${i}"] [data-op]`).forEach((x) => {
        const on = marcados[i].includes(Number(x.dataset.op));
        x.classList.toggle("is-selected", on);
        x.setAttribute("aria-pressed", on);
      });
      const falta = marcados.filter((x) => !x.length).length;
      m.querySelector("[data-falta]").textContent = falta && falta < linhas.length ? `Falta${falta > 1 ? "m" : ""} ${falta}` : "";
      m.querySelector("[data-ok]").disabled = falta === linhas.length;
    }

    m.addEventListener("click", (event) => {
      const b = event.target.closest("[data-op]");
      if (!b) return;
      const i = Number(b.closest("[data-linha]").dataset.linha);
      const k = Number(b.dataset.op);
      mexeu = true;
      if (dois[i] && k >= 0) {
        const antes = marcados[i].filter((x) => x >= 0);
        marcados[i] = antes.includes(k) ? antes.filter((x) => x !== k) : [...antes, k].slice(-2);
      } else marcados[i] = [k];
      if (direto) return confirmar();
      pintar(i);
      if (dois[i] && marcados[i].length < 2 && k >= 0) return; // ainda pode marcar o segundo
      const proxima = marcados.findIndex((x, j) => j > i && !x.length);
      if (proxima > 0) m.querySelector(`[data-linha="${proxima}"]`).scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
    if (direto) m.querySelector("[data-ok]").hidden = true;
    linhas.forEach((_, i) => pintar(i));
    m.querySelector("[data-ok]").addEventListener("click", confirmar);
    m.querySelector("[data-op]").focus();
    return modal;
  }

  OC.duvidas = { open };
})();
