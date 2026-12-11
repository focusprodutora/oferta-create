/* Tela "Criar oferta" — implementada na etapa 4. */
(function () {
  const OC = (window.OC = window.OC || {});

  function render() {
    OC.ui.setView(`
      <section class="page">
        <div class="page-head">
          <a class="link-back" href="#/">← Voltar</a>
          <h1>Nova oferta</h1>
        </div>
        <div class="card placeholder">
          <p>Em construção (etapa 4): template, até 6 produtos, título, observação e pré-visualização ao vivo.</p>
        </div>
      </section>`);
  }

  OC.views = OC.views || {};
  OC.views.criar = { render };
})();
