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
    toastTimer = setTimeout(() => (el.hidden = true), 4000);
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

  /**
   * Abre um modal. `body` é HTML. Retorna { el, close }.
   * Fecha com Esc, clique fora ou em qualquer [data-close].
   */
  function openModal({ title, body, wide = false, onClose }) {
    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";
    backdrop.innerHTML = `
      <div class="modal ${wide ? "modal-wide" : ""}" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
        <div class="modal-head">
          <h2>${escapeHtml(title)}</h2>
          <button class="icon-btn" type="button" data-close aria-label="Fechar">✕</button>
        </div>
        <div class="modal-body">${body}</div>
      </div>`;
    document.body.appendChild(backdrop);

    function close() {
      document.removeEventListener("keydown", onKey);
      backdrop.remove();
      if (onClose) onClose();
    }
    function onKey(event) {
      // com duas janelas abertas, fecha só a de cima
      if (event.key === "Escape" && !event.defaultPrevented && !backdrop.nextElementSibling?.matches(".modal-backdrop")) {
        event.preventDefault();
        close();
      }
    }
    document.addEventListener("keydown", onKey);
    backdrop.addEventListener("mousedown", (event) => {
      if (event.target === backdrop) close();
    });
    backdrop.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", close));
    return { el: backdrop.querySelector(".modal"), close };
  }

  function confirmDialog(message, { confirmText = "Confirmar", danger = false } = {}) {
    return new Promise((resolve) => {
      let answered = false;
      const modal = openModal({
        title: "Confirmar",
        body: `
          <p>${escapeHtml(message)}</p>
          <div class="modal-actions">
            <button class="btn btn-ghost" type="button" data-close>Cancelar</button>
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
    });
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

  OC.ui = { escapeHtml, toast, setView, showTopbar, normalize, openModal, confirmDialog, nameFromFile };
})();
