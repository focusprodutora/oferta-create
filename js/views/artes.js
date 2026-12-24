/*
 * Tela "Ofertas prontas": todas as artes geradas em Várias ofertas, uma embaixo da outra,
 * para conferir, baixar (todas ou só as marcadas) e mandar no WhatsApp.
 * As artes ficam só na memória: com F5 volta para a lista (o rascunho continua salvo).
 */
(function () {
  const OC = (window.OC = window.OC || {});
  const { escapeHtml: esc, toast } = OC.ui;

  const pad = (n) => String(n).padStart(2, "0");
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));

  function slug(text) {
    return OC.ui.normalize(text).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "oferta";
  }

  function fileName(pacote, arte, ext) {
    const d = pacote.criadaEm;
    const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
    return `oferta-${slug(pacote.template.nome)}-${stamp}-${pad(arte.numero)}.${ext}`;
  }

  function download(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function render() {
    const pacote = OC.state.artes;
    if (!pacote || !pacote.lista.length) {
      location.hash = "#/lote";
      return;
    }
    const artes = pacote.lista;
    const marcadas = new Set(artes.map((a) => a.numero));
    const quando = pacote.criadaEm.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

    const view = OC.ui.setView(`
      <section class="page page-artes">
        <div class="page-head">
          <a class="link-back" href="#/lote">← Voltar e editar</a>
          <h1>${artes.length > 1 ? `${artes.length} ofertas prontas!` : "Oferta pronta!"}</h1>
          <span class="spacer"></span>
          <button class="btn btn-ghost" type="button" data-nova>Começar outra lista</button>
        </div>
        <p class="muted small artes-sub">${esc(pacote.template.nome)} · 1080×1920 px · geradas em ${esc(quando)}</p>

        <div class="artes-bar">
          <label class="check-line"><input type="checkbox" data-todas checked /> <span data-conta></span></label>
          <span class="spacer"></span>
          <button class="btn btn-primary" type="button" data-baixar="png">⤓ Baixar PNG</button>
          <button class="btn btn-outline" type="button" data-baixar="jpg">⤓ Baixar JPG</button>
          <button class="btn btn-outline" type="button" data-pdf="a4" title="PDF: uma oferta por folha A4">⤓ Baixar A4</button>
          <button class="btn btn-outline" type="button" data-pdf="a5" title="PDF: duas ofertas por folha A4 deitada">⤓ Baixar A5</button>
          <button class="btn btn-outline" type="button" data-whats>Abrir WhatsApp Web</button>
        </div>
        <p class="small muted artes-dica" data-dica hidden>O navegador pode perguntar se este site pode baixar vários arquivos: clique em <strong>Permitir</strong>.</p>

        <div class="artes-grid">
          ${artes
            .map((a) => {
              const n = a.oferta.itens.length;
              return `
            <article class="arte-card is-on" data-n="${a.numero}">
              <label class="arte-card-check" title="Marcar para baixar">
                <input type="checkbox" checked data-marca />
                <span>Oferta ${a.numero}</span>
              </label>
              <img class="arte-card-img" src="${a.url}" alt="Arte da oferta ${a.numero}" loading="lazy" />
              <div class="arte-card-info">
                <p class="small"><strong>${n} produto${n > 1 ? "s" : ""}:</strong> ${a.oferta.itens.map((it) => esc(it.nome)).join(" · ")}</p>
                <div class="arte-card-acoes">
                  <button class="btn btn-outline btn-sm" type="button" data-um="png">PNG</button>
                  <button class="btn btn-outline btn-sm" type="button" data-um="jpg">JPG</button>
                  <button class="btn btn-primary btn-sm" type="button" data-copiar>Copiar p/ WhatsApp</button>
                </div>
              </div>
            </article>`;
            })
            .join("")}
        </div>

        <div class="whats-help card artes-whats" data-whats-help hidden>
          <strong>Imagem copiada!</strong> Na aba do WhatsApp Web, abra o contato ou grupo, clique na caixa de mensagem e aperte <strong>Ctrl+V</strong>.
          Depois volte aqui e copie a próxima.
        </div>
      </section>`);

    const arteDe = (el) => artes.find((a) => a.numero === Number(el.closest(".arte-card").dataset.n));
    const conta = view.querySelector("[data-conta]");
    let timerAjuda;
    const todas = view.querySelector("[data-todas]");
    const botoesLote = view.querySelectorAll("[data-baixar], [data-pdf]");

    function atualizar() {
      conta.textContent = `${marcadas.size} de ${artes.length} marcada${artes.length > 1 ? "s" : ""}`;
      todas.checked = marcadas.size === artes.length;
      todas.indeterminate = marcadas.size > 0 && marcadas.size < artes.length;
      botoesLote.forEach((b) => (b.disabled = !marcadas.size));
      view.querySelectorAll(".arte-card").forEach((c) => {
        const on = marcadas.has(Number(c.dataset.n));
        c.classList.toggle("is-on", on);
        c.querySelector("[data-marca]").checked = on;
      });
    }

    async function blobDe(arte, ext) {
      if (ext === "png") return arte.blob;
      if (!arte.jpg) arte.jpg = await OC.render.exportBlob({ ...arte.oferta, template: pacote.template }, "image/jpeg");
      return arte.jpg;
    }

    todas.addEventListener("change", () => {
      marcadas.clear();
      if (todas.checked) artes.forEach((a) => marcadas.add(a.numero));
      atualizar();
    });

    view.querySelector(".artes-grid").addEventListener("change", (event) => {
      if (!event.target.matches("[data-marca]")) return;
      const a = arteDe(event.target);
      if (event.target.checked) marcadas.add(a.numero);
      else marcadas.delete(a.numero);
      atualizar();
    });

    view.querySelector(".artes-grid").addEventListener("click", async (event) => {
      const um = event.target.closest("[data-um]");
      const copiar = event.target.closest("[data-copiar]");
      if (!um && !copiar) return;
      const a = arteDe(event.target);
      if (copiar) {
        // a cópia precisa acontecer direto no clique (regra do navegador)
        try {
          await navigator.clipboard.write([new ClipboardItem({ "image/png": a.blob })]);
        } catch (error) {
          console.error(error);
          download(a.blob, fileName(pacote, a, "png"));
          toast("Não deu para copiar neste navegador. Baixei o PNG: anexe pelo clipe 📎 no WhatsApp.", "error");
          return;
        }
        copiar.textContent = "✓ Copiada";
        setTimeout(() => (copiar.textContent = "Copiar p/ WhatsApp"), 2500);
        // só na primeira: o WhatsApp não deixa reaproveitar a aba, e cada cópia abriria mais uma
        if (!OC.state.whatsAberto) window.open("https://web.whatsapp.com/", "whatsapp-web");
        OC.state.whatsAberto = true;
        const ajuda = view.querySelector("[data-whats-help]");
        ajuda.hidden = false;
        clearTimeout(timerAjuda);
        timerAjuda = setTimeout(() => (ajuda.hidden = true), 12000); // não fica por cima dos botões
        return;
      }
      um.disabled = true;
      try {
        download(await blobDe(a, um.dataset.um), fileName(pacote, a, um.dataset.um));
      } catch (error) {
        toast("Não foi possível gerar o arquivo: " + error.message, "error");
      } finally {
        um.disabled = false;
      }
    });

    view.querySelectorAll("[data-pdf]").forEach((botao) =>
      botao.addEventListener("click", async () => {
        const formato = botao.dataset.pdf;
        const lista = artes.filter((a) => marcadas.has(a.numero));
        const texto = botao.textContent;
        botoesLote.forEach((b) => (b.disabled = true));
        botao.textContent = "Montando PDF…";
        try {
          const { w, h } = OC.render.FORMATS.story;
          const jpgs = [];
          for (const a of lista) jpgs.push({ blob: await blobDe(a, "jpg"), w, h });
          const nome = fileName(pacote, lista[0], "pdf").replace(/-\d+\.pdf$/, `-${formato.toUpperCase()}.pdf`);
          download(await OC.pdf.montar(jpgs, formato), nome);
          toast(`PDF ${formato.toUpperCase()} baixado.`, "success");
        } catch (error) {
          toast("Não foi possível montar o PDF: " + error.message, "error");
        } finally {
          botao.textContent = texto;
          atualizar();
        }
      })
    );

    view.querySelectorAll("[data-baixar]").forEach((botao) =>
      botao.addEventListener("click", async () => {
        const ext = botao.dataset.baixar;
        const lista = artes.filter((a) => marcadas.has(a.numero));
        const texto = botao.textContent;
        botoesLote.forEach((b) => (b.disabled = true));
        if (lista.length > 1) view.querySelector("[data-dica]").hidden = false;
        try {
          for (const [i, a] of lista.entries()) {
            botao.textContent = `Baixando ${i + 1} de ${lista.length}…`;
            download(await blobDe(a, ext), fileName(pacote, a, ext));
            // pausa curta: alguns navegadores ignoram vários downloads seguidos
            if (i < lista.length - 1) await espera(450);
          }
          toast(lista.length > 1 ? `${lista.length} artes baixadas.` : "Arte baixada.", "success");
        } catch (error) {
          toast("Não foi possível baixar: " + error.message, "error");
        } finally {
          botao.textContent = texto;
          atualizar();
        }
      })
    );

    view.querySelector("[data-whats]").addEventListener("click", () => window.open("https://web.whatsapp.com/", "whatsapp-web"));

    view.querySelector("[data-nova]").addEventListener("click", async () => {
      const ok = await OC.ui.confirmDialog("Começar uma lista nova? A lista e as ofertas montadas agora serão apagadas (baixe as artes antes).", {
        confirmText: "Começar nova",
      });
      if (!ok) return;
      OC.state.lote = null;
      OC.state.listaTexto = "";
      try {
        localStorage.removeItem("oc-lote");
      } catch (_) {
        /* ignora */
      }
      location.hash = "#/lote";
    });

    atualizar();
  }

  OC.views = OC.views || {};
  OC.views.artes = { render };
})();
