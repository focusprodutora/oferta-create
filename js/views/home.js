/*
 * Tela principal: Templates (fundos) e Banco de produtos.
 * Etapa 1: estrutura visual. Envio, listagem e busca entram na etapa 3.
 */
(function () {
  const OC = (window.OC = window.OC || {});

  function render() {
    OC.ui.setView(`
      <section class="page">
        <div class="section">
          <div class="section-head">
            <div>
              <h2>1. Templates <span class="muted">(fundo da arte)</span></h2>
              <p class="muted small">Envie o fundo pronto (1080×1920) e marque onde entram os produtos, o título e a observação.</p>
            </div>
            <span class="pill" id="templates-count">0 templates</span>
          </div>
          <div class="template-row" id="templates-list">
            <button class="dropzone dropzone-tall" type="button" id="btn-upload-template" disabled title="Disponível na etapa 3">
              <span class="dropzone-icon" aria-hidden="true">⇪</span>
              <strong>Enviar template</strong>
              <span class="muted small">PNG/JPG 1080×1920</span>
            </button>
            <div class="empty-hint muted small">Nenhum template ainda.</div>
          </div>
        </div>

        <div class="section">
          <div class="section-head">
            <div>
              <h2>2. Banco de produtos</h2>
              <p class="muted small">Imagens PNG (de preferência sem fundo) para reutilizar nas ofertas.</p>
            </div>
            <div class="section-tools">
              <input class="input" type="search" placeholder="Buscar produto…" disabled />
              <select class="input" disabled><option>Todas as categorias</option></select>
              <button class="btn btn-outline" type="button" disabled title="Disponível na etapa 3">⇪ Enviar imagens</button>
            </div>
          </div>
          <div class="product-grid" id="products-list">
            <div class="empty-hint muted small">Nenhum produto cadastrado ainda.</div>
          </div>
        </div>
      </section>`);
  }

  OC.views = OC.views || {};
  OC.views.home = { render };
})();
