/*
 * Tela "Arte pronta": mostra a arte 1080×1920, baixa em PNG/JPG e
 * copia a imagem + abre o WhatsApp Web para colar no contato/grupo.
 */
(function () {
  const OC = (window.OC = window.OC || {});
  const { escapeHtml: esc, toast } = OC.ui;

  function slug(text) {
    return OC.ui.normalize(text).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "oferta";
  }

  function fileName(arte, ext) {
    const d = arte.criadaEm;
    const pad = (n) => String(n).padStart(2, "0");
    const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
    return `oferta-${slug(arte.template.nome)}-${stamp}.${ext}`;
  }

  function download(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function render() {
    const arte = OC.state.arte;
    if (!arte) {
      location.hash = "#/criar";
      return;
    }
    const n = arte.oferta.itens.length;
    const data = arte.criadaEm.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

    const view = OC.ui.setView(`
      <section class="page">
        <div class="page-head">
          <a class="link-back" href="#/criar">← Voltar e editar</a>
          <h1>Arte pronta!</h1>
          <span class="spacer"></span>
          <button class="btn btn-primary" type="button" data-new>+ Criar outra</button>
        </div>
        <div class="arte">
          <img class="arte-img" src="${arte.url}" alt="Arte da oferta gerada" />
          <div class="arte-panel">
            <div>
              <h2>${esc(arte.template.nome)}</h2>
              <p class="muted small">${n} produto${n > 1 ? "s" : ""} · 1080×1920 px · gerada em ${esc(data)}</p>
            </div>
            <button class="btn btn-primary btn-block" type="button" data-png>⤓ Baixar PNG</button>
            <button class="btn btn-outline btn-block" type="button" data-jpg>⤓ Baixar JPG</button>
            <button class="btn btn-outline btn-block" type="button" data-whats>Copiar imagem e abrir WhatsApp Web</button>
            <div class="whats-help card" data-whats-help hidden>
              <strong>Imagem copiada!</strong>
              <ol>
                <li>No WhatsApp Web, abra o contato ou grupo.</li>
                <li>Clique na caixa de mensagem e aperte <strong>Ctrl+V</strong>.</li>
                <li>Confira a imagem e envie.</li>
              </ol>
            </div>
            <label class="field"><span>Formato</span>
              <select disabled><option>${esc(OC.render.FORMATS.story.label)}</option></select>
            </label>
          </div>
        </div>
      </section>`);

    view.querySelector("[data-png]").addEventListener("click", () => download(arte.blob, fileName(arte, "png")));

    view.querySelector("[data-jpg]").addEventListener("click", async (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        const jpg = await OC.render.exportBlob({ ...arte.oferta, template: arte.template }, "image/jpeg");
        download(jpg, fileName(arte, "jpg"));
      } catch (error) {
        toast("Não foi possível gerar o JPG: " + error.message, "error");
      } finally {
        button.disabled = false;
      }
    });

    view.querySelector("[data-whats]").addEventListener("click", async () => {
      // A cópia precisa acontecer direto no clique (regra do navegador).
      let copied = false;
      try {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": arte.blob })]);
        copied = true;
      } catch (error) {
        console.error(error);
      }
      window.open("https://web.whatsapp.com/", "whatsapp-web");
      if (copied) {
        view.querySelector("[data-whats-help]").hidden = false;
      } else {
        download(arte.blob, fileName(arte, "png"));
        toast("Não deu para copiar a imagem neste navegador. Baixei o PNG: anexe pelo clipe 📎 no WhatsApp Web.", "error");
      }
    });

    view.querySelector("[data-new]").addEventListener("click", () => {
      OC.state.oferta = OC.views.criar.newOferta(arte.oferta.templateId);
      location.hash = "#/criar";
    });
  }

  OC.views = OC.views || {};
  OC.views.arte = { render };
})();
