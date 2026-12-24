/*
 * Editor de template: nome, áreas marcadas sobre o fundo e cores do texto.
 * Rotas: #/template/novo (arquivo vindo da tela principal) e #/template/<id>.
 *
 * As áreas são guardadas em pixels da arte final (1080×1920):
 *   layout = { produtos:{x,y,w,h}, titulo:{...}|null, observacao:{...}|null,
 *              cores:{ nome, preco, titulo, observacao } }
 */
(function () {
  const OC = (window.OC = window.OC || {});
  const { escapeHtml: esc, toast } = OC.ui;

  const W = 1080;
  const H = 1920;
  const MIN = 40; // tamanho mínimo de uma área (px da arte)

  const AREAS = [
    { key: "produtos", label: "Produtos", hint: "Obrigatória. Onde a grade de produtos é distribuída.", required: true },
    { key: "titulo", label: "Título", hint: "Opcional. Marque só se o título da campanha for digitado no app." },
    { key: "observacao", label: "Observação", hint: "Opcional. Ex.: a faixa verde (“Ofertas válidas do dia…”)." },
  ];

  const DEFAULT_CORES = { nome: "#0b4d3b", preco: "#0b4d3b", titulo: "#d71920", observacao: "#ffffff" };

  function render(id) {
    const isNew = id === "novo";
    if (isNew && !OC.state.pendingTemplateFile) {
      location.hash = "#/";
      return;
    }

    const ctx = {
      isNew,
      id,
      template: null,
      file: isNew ? OC.state.pendingTemplateFile : null,
      imageUrl: "",
      layout: { produtos: null, titulo: null, observacao: null, cores: { ...DEFAULT_CORES } },
      active: "produtos",
      dirty: false,
    };
    if (isNew) {
      ctx.imageUrl = URL.createObjectURL(ctx.file);
      OC.state.pendingTemplateFile = null;
    }

    const view = OC.ui.setView(`
      <section class="page page-editor">
        <div class="page-head">
          <a class="link-back" href="#/">← Voltar</a>
          <h1>${isNew ? "Novo template" : "Editar template"}</h1>
          <span class="spacer"></span>
          ${isNew ? "" : `<button class="btn btn-danger-ghost" type="button" data-delete>Excluir</button>`}
          <button class="btn btn-primary" type="button" data-save>Salvar template</button>
        </div>
        <div class="editor">
          <div class="stage-wrap">
            <div class="stage" data-stage>
              <img data-img alt="Fundo do template" draggable="false" />
              <div class="stage-overlay" data-overlay></div>
            </div>
          </div>
          <aside class="editor-panel card">
            <label class="field"><span>Nome do template</span>
              <input class="input" type="text" data-name placeholder="Ex.: Quinta do Peixe e Queijo" />
            </label>
            <div class="areas">
              <p class="panel-title">Áreas <span class="muted small">— escolha uma e desenhe arrastando sobre o fundo</span></p>
              ${AREAS.map(
                (a) => `
                <div class="area-row" data-area="${a.key}">
                  <button class="area-select" type="button" data-pick="${a.key}">
                    <span class="area-dot area-${a.key}"></span>
                    <span><strong>${a.label}</strong><br /><span class="muted small">${a.hint}</span></span>
                  </button>
                  <span class="area-status" data-status="${a.key}"></span>
                  <button class="icon-btn" type="button" data-clear="${a.key}" title="Limpar área">✕</button>
                </div>`
              ).join("")}
            </div>
            <div class="colors">
              <p class="panel-title">Cores do texto</p>
              <label class="color-field"><input type="color" data-color="nome" /> Nome do produto</label>
              <label class="color-field"><input type="color" data-color="preco" /> Preço</label>
              <label class="color-field"><input type="color" data-color="titulo" /> Título</label>
              <label class="color-field"><input type="color" data-color="observacao" /> Observação</label>
            </div>
            <p class="muted small">Dica: arraste uma área para mover e use o canto inferior direito para redimensionar.</p>
          </aside>
        </div>
      </section>`);

    const stage = view.querySelector("[data-stage]");
    const overlay = view.querySelector("[data-overlay]");
    const img = view.querySelector("[data-img]");
    const nameInput = view.querySelector("[data-name]");

    nameInput.addEventListener("input", () => (ctx.dirty = true));
    OC.app.temAlteracao = () => ctx.dirty;

    function cleanup() {
      if (ctx.isNew && ctx.imageUrl) URL.revokeObjectURL(ctx.imageUrl);
      window.removeEventListener("hashchange", cleanup);
    }
    window.addEventListener("hashchange", cleanup);

    /* ----- desenho das áreas ----- */

    function drawAreas() {
      overlay.innerHTML = AREAS.filter((a) => ctx.layout[a.key])
        .map((a) => {
          const r = ctx.layout[a.key];
          return `
          <div class="area-box area-${a.key} ${ctx.active === a.key ? "is-active" : ""}" data-box="${a.key}"
               style="left:${(r.x / W) * 100}%;top:${(r.y / H) * 100}%;width:${(r.w / W) * 100}%;height:${(r.h / H) * 100}%">
            <span class="area-label">${a.label}</span>
            <span class="area-handle" data-handle="${a.key}"></span>
          </div>`;
        })
        .join("");
      AREAS.forEach((a) => {
        const r = ctx.layout[a.key];
        view.querySelector(`[data-status="${a.key}"]`).textContent = r
          ? `${Math.round(r.w)}×${Math.round(r.h)}`
          : a.required
            ? "falta marcar"
            : "não usada";
        view.querySelector(`[data-status="${a.key}"]`).classList.toggle("is-missing", !r && !!a.required);
        view.querySelector(`[data-area="${a.key}"]`).classList.toggle("is-active", ctx.active === a.key);
        view.querySelector(`[data-clear="${a.key}"]`).hidden = !r;
      });
    }

    function toArt(event) {
      const box = stage.getBoundingClientRect();
      return {
        x: Math.min(W, Math.max(0, ((event.clientX - box.left) / box.width) * W)),
        y: Math.min(H, Math.max(0, ((event.clientY - box.top) / box.height) * H)),
      };
    }

    let drag = null; // { mode: draw|move|resize, key, start, orig }

    stage.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      const handle = event.target.closest("[data-handle]");
      const boxEl = event.target.closest("[data-box]");
      const p = toArt(event);
      if (handle) {
        const key = handle.dataset.handle;
        drag = { mode: "resize", key, start: p, orig: { ...ctx.layout[key] } };
        ctx.active = key;
      } else if (boxEl) {
        const key = boxEl.dataset.box;
        drag = { mode: "move", key, start: p, orig: { ...ctx.layout[key] } };
        ctx.active = key;
      } else {
        drag = { mode: "draw", key: ctx.active, start: p, orig: ctx.layout[ctx.active] };
        ctx.layout[ctx.active] = { x: p.x, y: p.y, w: 0, h: 0 };
      }
      stage.setPointerCapture(event.pointerId);
      drawAreas();
      event.preventDefault();
    });

    stage.addEventListener("pointermove", (event) => {
      if (!drag) return;
      const p = toArt(event);
      const dx = p.x - drag.start.x;
      const dy = p.y - drag.start.y;
      let r;
      if (drag.mode === "draw") {
        r = {
          x: Math.min(drag.start.x, p.x),
          y: Math.min(drag.start.y, p.y),
          w: Math.abs(dx),
          h: Math.abs(dy),
        };
      } else if (drag.mode === "move") {
        const o = drag.orig;
        r = {
          ...o,
          x: Math.min(W - o.w, Math.max(0, o.x + dx)),
          y: Math.min(H - o.h, Math.max(0, o.y + dy)),
        };
      } else {
        const o = drag.orig;
        r = { ...o, w: Math.min(W - o.x, Math.max(MIN, o.w + dx)), h: Math.min(H - o.y, Math.max(MIN, o.h + dy)) };
      }
      ctx.layout[drag.key] = r;
      drawAreas();
    });

    function endDrag() {
      if (!drag) return;
      const r = ctx.layout[drag.key];
      if (drag.mode === "draw" && (!r || r.w < MIN || r.h < MIN)) {
        ctx.layout[drag.key] = drag.orig || null; // clique sem arrastar: fica como estava
      } else if (r) {
        ctx.layout[drag.key] = {
          x: Math.round(r.x),
          y: Math.round(r.y),
          w: Math.round(r.w),
          h: Math.round(r.h),
        };
        ctx.dirty = true;
      }
      drag = null;
      drawAreas();
    }
    stage.addEventListener("pointerup", endDrag);
    stage.addEventListener("pointercancel", endDrag);

    view.querySelectorAll("[data-pick]").forEach((b) =>
      b.addEventListener("click", () => {
        ctx.active = b.dataset.pick;
        drawAreas();
      })
    );
    view.querySelectorAll("[data-clear]").forEach((b) =>
      b.addEventListener("click", () => {
        ctx.layout[b.dataset.clear] = null;
        ctx.dirty = true;
        drawAreas();
      })
    );
    view.querySelectorAll("[data-color]").forEach((input) =>
      input.addEventListener("input", () => {
        ctx.layout.cores[input.dataset.color] = input.value;
        ctx.dirty = true;
      })
    );

    function fillForm() {
      // mesmo modo CORS da exportação, para o cache do navegador não "contaminar" o canvas
      if (!ctx.imageUrl.startsWith("blob:")) img.crossOrigin = "anonymous";
      img.src = ctx.imageUrl;
      nameInput.value = ctx.template ? ctx.template.nome : "";
      view.querySelectorAll("[data-color]").forEach((input) => {
        input.value = ctx.layout.cores[input.dataset.color] || DEFAULT_CORES[input.dataset.color];
      });
      drawAreas();
    }

    /* ----- salvar / excluir ----- */

    const saveBtn = view.querySelector("[data-save]");
    saveBtn.addEventListener("click", async () => {
      if (!nameInput.value.trim()) {
        toast("Dê um nome ao template.", "error");
        nameInput.focus();
        return;
      }
      if (!ctx.layout.produtos) {
        toast("Marque a área dos produtos antes de salvar.", "error");
        ctx.active = "produtos";
        drawAreas();
        return;
      }
      saveBtn.disabled = true;
      saveBtn.textContent = "Salvando…";
      try {
        if (ctx.isNew) {
          await OC.data.createTemplate({ nome: nameInput.value, file: ctx.file, layout: ctx.layout });
        } else {
          await OC.data.updateTemplate(ctx.id, { nome: nameInput.value, layout: ctx.layout });
        }
        toast("Template salvo.", "success");
        ctx.dirty = false;
        if (saveBtn.isConnected) location.hash = "#/";
      } catch (error) {
        toast(error.message, "error");
        saveBtn.disabled = false;
        saveBtn.textContent = "Salvar template";
      }
    });

    const delBtn = view.querySelector("[data-delete]");
    if (delBtn) {
      delBtn.addEventListener("click", async () => {
        const ok = await OC.ui.confirmDialog(`Excluir o template "${ctx.template.nome}"? A imagem de fundo também será apagada.`, {
          confirmText: "Excluir",
          danger: true,
        });
        if (!ok) return;
        try {
          await OC.data.deleteTemplate(ctx.template);
          toast("Template excluído.", "success");
          ctx.dirty = false;
          if (delBtn.isConnected) location.hash = "#/";
        } catch (error) {
          toast(error.message, "error");
        }
      });
    }

    /* ----- carregar ----- */

    if (isNew) {
      nameInput.value = "";
      fillForm();
      nameInput.focus();
    } else {
      saveBtn.disabled = delBtn.disabled = true;
      OC.data
        .getTemplate(id)
        .then((template) => {
          if (!stage.isConnected) return;
          if (!template) {
            toast("Template não encontrado.", "error");
            location.hash = "#/";
            return;
          }
          ctx.template = template;
          ctx.imageUrl = template.imagem_url;
          const saved = template.layout || {};
          ctx.layout = {
            produtos: saved.produtos || null,
            titulo: saved.titulo || null,
            observacao: saved.observacao || null,
            cores: { ...DEFAULT_CORES, ...(saved.cores || {}) },
          };
          saveBtn.disabled = delBtn.disabled = false;
          fillForm();
        })
        .catch((error) => stage.isConnected && OC.ui.falhaAoCarregar(view.querySelector(".editor"), error.message, () => render(id)));
    }
  }

  OC.views = OC.views || {};
  OC.views.templateEditor = { render };
})();
