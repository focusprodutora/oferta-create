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

  // A tela com alterações não salvas põe aqui uma função que diz se ainda há o que salvar.
  OC.app = { temAlteracao: null };
  const temAlteracao = () => Boolean(OC.app.temAlteracao && OC.app.temAlteracao());

  function route() {
    OC.app.temAlteracao = null;
    OC.ui.closeModals();
    if (!session) {
      OC.views.login.render();
      return;
    }
    OC.ui.showTopbar(true, session.user && session.user.email);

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
      try {
        await OC.auth.logout();
        location.hash = "#/";
      } catch (error) {
        console.error(error);
        OC.ui.toast("Não deu para sair. Confira a internet e tente de novo.", "error");
      }
    });

    window.addEventListener("hashchange", async (event) => {
      if (!temAlteracao()) return route();
      // fica na tela até a pessoa decidir
      const destino = location.hash;
      history.replaceState(null, "", event.oldURL);
      OC.ui.closeModals();
      if (!(await OC.ui.confirmDialog("Sair sem salvar? As alterações desta tela serão perdidas.", { confirmText: "Sair sem salvar", danger: true }))) return;
      OC.app.temAlteracao = null;
      location.hash = destino || "#/";
    });
    window.addEventListener("beforeunload", (event) => {
      if (temAlteracao()) event.preventDefault();
    });
    route();
  }

  boot();
})();
