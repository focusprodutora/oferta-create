/* Inicialização: checa configuração, login e faz o roteamento por hash. */
(function () {
  const OC = (window.OC = window.OC || {});

  const routes = {
    "/": () => OC.views.home.render(),
    "/criar": () => OC.views.criar.render(),
    "/arte": () => OC.views.arte.render(),
    "/lote": () => OC.views.lote.render(),
    "/artes": () => OC.views.artes.render(),
  };

  let session = null;

  function route() {
    if (!session) {
      OC.views.login.render();
      return;
    }
    OC.ui.showTopbar(true, session.user && session.user.email);
    document.querySelectorAll(".modal-backdrop").forEach((m) => m.remove());

    const path = location.hash.replace(/^#/, "") || "/";
    const templateMatch = path.match(/^\/template\/([\w-]+)$/);
    if (templateMatch) OC.views.templateEditor.render(templateMatch[1]);
    else (routes[path] || routes["/"])();
    window.scrollTo(0, 0);
  }

  async function boot() {
    if (OC.config.problem) {
      OC.views.configWarning.render(OC.config.problem);
      return;
    }
    if (!OC.db) {
      OC.views.configWarning.render("lib-missing");
      return;
    }

    try {
      session = await OC.auth.getSession();
    } catch (error) {
      console.error(error);
      OC.ui.toast("Erro ao verificar o login: " + error.message, "error");
    }

    OC.auth.onChange((next) => {
      const changed = Boolean(next) !== Boolean(session);
      session = next;
      if (changed) route();
    });

    document.getElementById("btn-logout").addEventListener("click", async () => {
      await OC.auth.logout();
      location.hash = "#/";
    });

    window.addEventListener("hashchange", route);
    route();
  }

  boot();
})();
