/* Tela "Arte pronta" — implementada na etapa 5. */
(function () {
  const OC = (window.OC = window.OC || {});

  function render() {
    OC.ui.setView(`
      <section class="page">
        <div class="page-head">
          <a class="link-back" href="#/criar">← Voltar e editar</a>
          <h1>Arte pronta</h1>
        </div>
        <div class="card placeholder">
          <p>Em construção (etapa 5): arte 1080×1920, baixar PNG/JPG e copiar imagem + abrir WhatsApp Web.</p>
        </div>
      </section>`);
  }

  OC.views = OC.views || {};
  OC.views.arte = { render };
})();
