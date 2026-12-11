/* Aviso exibido quando o config.local.js falta, está vazio ou inválido. */
(function () {
  const OC = (window.OC = window.OC || {});

  const reasons = {
    missing: "O arquivo <code>config.local.js</code> não foi encontrado na pasta do projeto.",
    empty: "O arquivo <code>config.local.js</code> existe, mas <code>SUPABASE_URL</code> ou <code>SUPABASE_ANON_KEY</code> está vazio.",
    "invalid-url": "O <code>SUPABASE_URL</code> precisa começar com <code>https://</code> (ex.: <code>https://abcd1234.supabase.co</code>).",
    "lib-missing": "Não foi possível carregar a biblioteca do Supabase. Verifique a conexão com a internet e recarregue a página.",
  };

  function render(problem) {
    OC.ui.showTopbar(false);
    OC.ui.setView(`
      <section class="center-screen">
        <div class="card notice">
          <div class="brand brand-lg"><span class="brand-mark">OC</span><span class="brand-name">Oferta <strong>Create</strong></span></div>
          <h1>Configuração necessária</h1>
          <p class="notice-reason">${reasons[problem] || reasons.missing}</p>
          ${problem === "lib-missing" ? "" : `
          <ol class="steps">
            <li>Na pasta do projeto, faça uma cópia de <code>config.example.js</code> e renomeie para <code>config.local.js</code>.</li>
            <li>Abra o <code>config.local.js</code> e preencha <code>SUPABASE_URL</code> e <code>SUPABASE_ANON_KEY</code> com os dados do seu projeto Supabase (<em>Project Settings → API Keys</em>).</li>
            <li>Salve e recarregue esta página.</li>
          </ol>
          <p class="muted small">O passo a passo completo está em <code>docs/SUPABASE.md</code>. O <code>config.local.js</code> nunca vai para o GitHub.</p>`}
          <button class="btn btn-primary" type="button" onclick="location.reload()">Recarregar</button>
        </div>
      </section>`);
  }

  OC.views = OC.views || {};
  OC.views.configWarning = { render };
})();
