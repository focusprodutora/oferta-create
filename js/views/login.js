/* Tela de login da equipe. */
(function () {
  const OC = (window.OC = window.OC || {});

  function friendlyError(error) {
    const msg = (error && error.message) || "";
    if (/invalid login credentials/i.test(msg)) return "E-mail ou senha incorretos.";
    if (/email not confirmed/i.test(msg)) return "Este usuário ainda não foi confirmado no Supabase.";
    if (/failed to fetch|network/i.test(msg)) return "Sem conexão com o Supabase. Confira a internet e o SUPABASE_URL.";
    return "Não foi possível entrar: " + msg;
  }

  function render() {
    OC.ui.showTopbar(false);
    const view = OC.ui.setView(`
      <section class="center-screen">
        <form class="card login" id="login-form" novalidate>
          <div class="brand brand-lg"><span class="brand-mark">OC</span><span class="brand-name">Oferta <strong>Create</strong></span></div>
          <p class="muted">Entre com o acesso da equipe.</p>
          <label class="field">
            <span>E-mail</span>
            <input type="email" name="email" autocomplete="username" required />
          </label>
          <label class="field">
            <span>Senha</span>
            <input type="password" name="password" autocomplete="current-password" required />
          </label>
          <p class="form-error" id="login-error" hidden></p>
          <button class="btn btn-primary btn-block" type="submit">Entrar</button>
        </form>
      </section>`);

    const form = view.querySelector("#login-form");
    const errorEl = view.querySelector("#login-error");
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const email = form.email.value.trim();
      const password = form.password.value;
      if (!email || !password) {
        errorEl.textContent = "Preencha e-mail e senha.";
        errorEl.hidden = false;
        return;
      }
      const button = form.querySelector("button[type=submit]");
      button.disabled = true;
      button.textContent = "Entrando…";
      errorEl.hidden = true;
      try {
        await OC.auth.login(email, password);
        // onAuthStateChange no app.js leva para a tela principal
      } catch (error) {
        errorEl.textContent = friendlyError(error);
        errorEl.hidden = false;
        button.disabled = false;
        button.textContent = "Entrar";
      }
    });
    form.email.focus();
  }

  OC.views = OC.views || {};
  OC.views.login = { render };
})();
