/* Utilitários de interface compartilhados pelas telas. */
(function () {
  const OC = (window.OC = window.OC || {});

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

  OC.ui = { escapeHtml, toast, setView, showTopbar };
})();
