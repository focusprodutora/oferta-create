/*
 * Campo "Observação" das telas Criar e Várias ofertas, com duas opções:
 *   Personalizado — o usuário digita o texto
 *   Data          — escolhe as datas e o texto sai "OFERTAS VÁLIDAS DE XX/XX A XX/XX"
 *
 * Guarda no estado da tela: obsModo ("texto" | "data"), obsTexto, obsDe, obsAte (AAAA-MM-DD)
 * e o texto final em `observacao`, que é o que vai para a arte.
 */
(function () {
  const OC = (window.OC = window.OC || {});

  const HTML = `
    <div class="field" data-obs-field>
      <span id="obs-label">Observação <span class="muted">(opcional)</span></span>
      <div class="seg obs-modos" role="group" aria-labelledby="obs-label">
        <button type="button" class="seg-btn" data-obs-modo="texto">Personalizado</button>
        <button type="button" class="seg-btn" data-obs-modo="data">Data</button>
      </div>
      <input class="input" type="text" data-obs maxlength="90" aria-labelledby="obs-label" placeholder="Ex.: Ofertas válidas enquanto durar o estoque." />
      <div class="obs-datas" data-obs-datas hidden>
        <label>De <input class="input" type="date" data-obs-de /></label>
        <label>A <input class="input" type="date" data-obs-ate /></label>
      </div>
      <small class="muted" data-obs-hint></small>
    </div>`;

  const diaMes = (iso) => {
    const [, mes, dia] = iso.split("-");
    return `${dia}/${mes}`;
  };

  /** O que falta para a opção Data poder ir para a arte ("" = tudo certo). */
  function problema(estado) {
    if (estado.obsModo !== "data") return "";
    if (!estado.obsDe || !estado.obsAte) return "Escolha as duas datas da observação.";
    if (estado.obsAte < estado.obsDe) return "Na observação, a data final é antes da inicial.";
    return "";
  }

  function texto(estado) {
    if (estado.obsModo !== "data") return estado.obsTexto || "";
    return problema(estado) ? "" : `OFERTAS VÁLIDAS DE ${diaMes(estado.obsDe)} A ${diaMes(estado.obsAte)}`;
  }

  /** Liga o campo (já na tela) ao estado. Retorna { setAtivo, validar }. */
  function ligar(raiz, estado, onChange) {
    const q = (s) => raiz.querySelector(s);
    const el = {
      modos: [...raiz.querySelectorAll("[data-obs-modo]")],
      texto: q("[data-obs]"),
      datas: q("[data-obs-datas]"),
      de: q("[data-obs-de]"),
      ate: q("[data-obs-ate]"),
      hint: q("[data-obs-hint]"),
    };
    let ativo = true;

    // rascunho salvo antes de existir a opção Data
    if (!estado.obsModo) Object.assign(estado, { obsModo: "texto", obsTexto: estado.observacao || "", obsDe: "", obsAte: "" });

    function mostrar() {
      const data = estado.obsModo === "data";
      el.modos.forEach((b) => {
        const on = b.dataset.obsModo === estado.obsModo;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-pressed", on);
        b.disabled = !ativo;
      });
      el.texto.hidden = data;
      el.datas.hidden = !data;
      [el.texto, el.de, el.ate].forEach((i) => (i.disabled = !ativo));
      el.ate.min = estado.obsDe;
      const erro = problema(estado);
      const passou = data && !erro && estado.obsAte < new Date().toLocaleDateString("sv"); // "sv" = AAAA-MM-DD
      el.hint.textContent = !ativo
        ? "Este template não tem área de observação marcada."
        : erro || (data ? `Na arte: ${texto(estado)}${passou ? ". Atenção: a data final já passou." : ""}` : "");
    }
    function mudou() {
      estado.observacao = texto(estado);
      mostrar();
      onChange();
    }

    el.modos.forEach((b) =>
      b.addEventListener("click", () => {
        estado.obsModo = b.dataset.obsModo;
        mudou();
      })
    );
    el.texto.addEventListener("input", () => {
      estado.obsTexto = el.texto.value;
      mudou();
    });
    el.de.addEventListener("input", () => {
      estado.obsDe = el.de.value;
      mudou();
    });
    el.ate.addEventListener("input", () => {
      estado.obsAte = el.ate.value;
      mudou();
    });

    el.texto.value = estado.obsTexto;
    el.de.value = estado.obsDe;
    el.ate.value = estado.obsAte;
    mostrar();

    return {
      /** Só dá para usar se o template tiver a área de observação marcada. */
      setAtivo(v) {
        ativo = Boolean(v);
        mostrar();
      },
      /** Antes de gerar: devolve o que falta (e leva o usuário até o campo) ou "". */
      validar() {
        const erro = ativo ? problema(estado) : "";
        if (erro) (estado.obsDe ? el.ate : el.de).focus();
        return erro;
      },
    };
  }

  OC.observacao = { HTML, ligar };
})();
