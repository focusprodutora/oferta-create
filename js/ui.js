/* Utilitários de interface compartilhados pelas telas. */
(function () {
  const OC = (window.OC = window.OC || {});
  OC.state = OC.state || {}; // estado compartilhado entre telas (ex.: arquivo de template pendente)

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  let toastTimer = null;
  function toast(message, kind = "info") {
    const el = document.getElementById("toast");
    el.textContent = message;
    el.dataset.kind = kind;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.hidden = true), Math.max(4000, message.length * 60)); // texto maior fica mais tempo
  }

  function setView(html) {
    const view = document.getElementById("view");
    view.innerHTML = html;
    return view;
  }

  function showTopbar(visible, email = "") {
    document.getElementById("topbar").hidden = !visible;
    document.getElementById("user-email").textContent = email;
  }

  /** Remove acentos e caixa para comparar textos na busca. */
  function normalize(text) {
    return String(text || "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .trim();
  }

  /** O nome tem todas as palavras buscadas, em qualquer ordem? ("arroz 1kg" acha "Arroz Pop 1kg") */
  function contem(nome, busca) {
    const n = normalize(nome);
    return normalize(busca)
      .split(/\s+/)
      .every((palavra) => n.includes(palavra));
  }

  const abertos = []; // modais abertos, o de cima por último

  /**
   * Abre um modal. `body` é HTML. Retorna { el, close }.
   * Fecha com Esc, clique fora ou em qualquer [data-close].
   * `segura()` verdadeiro = tem trabalho não salvo: Esc e clique fora não fecham.
   */
  function openModal({ title, body, wide = false, onClose, segura = () => false }) {
    const focoAntes = document.activeElement;
    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";
    backdrop.innerHTML = `
      <div class="modal ${wide ? "modal-wide" : ""}" role="dialog" aria-modal="true" tabindex="-1" aria-label="${escapeHtml(title)}">
        <div class="modal-head">
          <h2>${escapeHtml(title)}</h2>
          <button class="icon-btn" type="button" data-close aria-label="Fechar">✕</button>
        </div>
        <div class="modal-body">${body}</div>
      </div>`;
    document.body.appendChild(backdrop);

    const modal = { el: backdrop.querySelector(".modal"), close };
    function close() {
      const i = abertos.indexOf(modal);
      if (i < 0) return; // já fechado
      abertos.splice(i, 1);
      document.removeEventListener("keydown", onKey);
      backdrop.remove();
      if (focoAntes && focoAntes.isConnected) focoAntes.focus({ preventScroll: true });
      if (onClose) onClose();
    }
    function onKey(event) {
      // com duas janelas abertas, fecha só a de cima
      if (event.key !== "Escape" || event.defaultPrevented || abertos[abertos.length - 1] !== modal) return;
      event.preventDefault();
      if (!segura()) close();
    }
    document.addEventListener("keydown", onKey);
    backdrop.addEventListener("mousedown", (event) => {
      if (event.target === backdrop && !segura()) close();
    });
    backdrop.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", close));
    abertos.push(modal);
    modal.el.focus(); // senão o Enter apertaria de novo o botão que ficou atrás da janela
    return modal;
  }

  /** Ao trocar de tela: fecha todos, do mais novo para o mais antigo. */
  function closeModals() {
    while (abertos.length) abertos[abertos.length - 1].close();
  }

  function confirmDialog(message, { confirmText = "Confirmar", cancelText = "Cancelar", danger = false } = {}) {
    return new Promise((resolve) => {
      let answered = false;
      const modal = openModal({
        title: "Confirmar",
        body: `
          <p>${escapeHtml(message)}</p>
          <div class="modal-actions">
            <button class="btn btn-ghost" type="button" data-close>${escapeHtml(cancelText)}</button>
            <button class="btn ${danger ? "btn-danger" : "btn-primary"}" type="button" data-ok>${escapeHtml(confirmText)}</button>
          </div>`,
        onClose: () => {
          if (!answered) resolve(false);
        },
      });
      modal.el.querySelector("[data-ok]").addEventListener("click", () => {
        answered = true;
        modal.close();
        resolve(true);
      });
      modal.el.querySelector(danger ? ".modal-actions [data-close]" : "[data-ok]").focus();
    });
  }

  /** Aviso de "não carregou" dentro de `el`, com botão para tentar de novo. */
  function falhaAoCarregar(el, mensagem, tentar) {
    el.innerHTML = `
      <div class="card placeholder falha">
        <p>${escapeHtml(mensagem)}</p>
        <button class="btn btn-outline" type="button">Tentar de novo</button>
      </div>`;
    el.querySelector("button").addEventListener("click", tentar);
  }

  /** Nome sugerido a partir do arquivo: "file-de-panga_600g.png" → "FILE DE PANGA 600G". */
  function nameFromFile(fileName) {
    return fileName
      .replace(/\.[^.]+$/, "")
      .replace(/[_-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toUpperCase();
  }

  OC.ui = { escapeHtml, toast, setView, showTopbar, normalize, contem, openModal, closeModals, confirmDialog, falhaAoCarregar, nameFromFile };
})();
