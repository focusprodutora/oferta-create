/*
 * Janela "Qual é o produto?": quando a linha da lista serve para mais de um produto do banco
 * (ex.: "Arroz 1kg" e o banco tem Beleza, Brilhante e Pop), a pessoa escolhe na foto.
 * Usada em Várias ofertas e em "Colar lista".
 */
(function () {
  const OC = (window.OC = window.OC || {});
  const { escapeHtml: esc } = OC.ui;

  /**
   * linhas: [{ nome, preco, opcoes: [produto] }]
   * onPronto(respostas): uma por linha — produto, null ("nenhum destes") ou undefined (sem resposta).
   */
  function open({ linhas, onPronto }) {
    const respostas = linhas.map(() => undefined);
    const modal = OC.ui.openModal({
      title: linhas.length === 1 ? "Qual é o produto?" : `Quais são os produtos? (${linhas.length})`,
      wide: true,
      segura: () => respostas.some((r) => r !== undefined),
      body: `
        <p class="muted small">A lista não diz qual é a marca ou o tipo. Clique no produto certo.</p>
        ${linhas
          .map(
            (l, i) => `
          <fieldset class="duvida" data-linha="${i}">
            <legend><strong>${esc(l.nome)}</strong>${l.preco ? ` <span class="muted">${esc(l.preco)}</span>` : ""}</legend>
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
      onPronto(respostas);
    }

    m.addEventListener("click", (event) => {
      const b = event.target.closest("[data-op]");
      if (!b) return;
      const box = b.closest("[data-linha]");
      const i = Number(box.dataset.linha);
      respostas[i] = linhas[i].opcoes[Number(b.dataset.op)] || null;
      box.querySelectorAll("[data-op]").forEach((x) => {
        x.classList.toggle("is-selected", x === b);
        x.setAttribute("aria-pressed", x === b);
      });
      if (linhas.length === 1) return confirmar(); // uma dúvida só: o clique já resolve
      const falta = respostas.filter((r) => r === undefined).length;
      m.querySelector("[data-falta]").textContent = falta ? `Falta${falta > 1 ? "m" : ""} ${falta}` : "";
      m.querySelector("[data-ok]").disabled = false;
      const proxima = respostas.indexOf(undefined, i + 1);
      if (proxima > 0) m.querySelector(`[data-linha="${proxima}"]`).scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
    if (linhas.length === 1) m.querySelector("[data-ok]").hidden = true;
    m.querySelector("[data-ok]").addEventListener("click", confirmar);
    m.querySelector("[data-op]").focus();
    return modal;
  }

  OC.duvidas = { open };
})();
