/*
 * Motor de desenho da arte (1080×1920) em <canvas>.
 * Usado pela pré-visualização (com marcadores de "falta preencher") e pela
 * exportação final (sem marcadores).
 *
 * Para adicionar outros formatos no futuro, basta outra entrada em FORMATS
 * e um template com áreas marcadas naquele tamanho.
 */
(function () {
  const OC = (window.OC = window.OC || {});

  const FORMATS = { story: { w: 1080, h: 1920, label: "Story 9:16 (1080×1920)" } };
  const FONT = "Montserrat, 'Segoe UI', Arial, sans-serif";
  const MAX_ITENS = 6;

  /* ---------- Imagens (cache) ---------- */

  const cache = new Map();
  /** Carrega uma imagem (URL pública do Supabase ou blob:) com CORS liberado para exportar. */
  function loadImage(src) {
    if (!src) return Promise.resolve(null);
    if (cache.has(src)) return cache.get(src);
    const p = new Promise((resolve, reject) => {
      const img = new Image();
      if (!src.startsWith("blob:") && !src.startsWith("data:")) img.crossOrigin = "anonymous";
      img.onload = () => {
        img.trim = findTrim(img);
        resolve(img);
      };
      img.onerror = () => {
        cache.delete(src);
        reject(new Error("Não foi possível carregar uma imagem da arte."));
      };
      img.src = src;
    });
    cache.set(src, p);
    return p;
  }

  /**
   * Retângulo útil da imagem, sem as bordas transparentes (PNG de produto
   * costuma vir com margem vazia). Analisa uma cópia reduzida, por velocidade.
   */
  function findTrim(img) {
    const full = { sx: 0, sy: 0, sw: img.naturalWidth, sh: img.naturalHeight };
    try {
      const scale = Math.min(1, 256 / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const cx = c.getContext("2d", { willReadFrequently: true });
      cx.drawImage(img, 0, 0, w, h);
      const data = cx.getImageData(0, 0, w, h).data;
      let minX = w, minY = h, maxX = -1, maxY = -1;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (data[(y * w + x) * 4 + 3] > 12) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX < 0) return full; // totalmente transparente
      const sx = Math.max(0, Math.floor(minX / scale) - 1);
      const sy = Math.max(0, Math.floor(minY / scale) - 1);
      return {
        sx,
        sy,
        sw: Math.min(img.naturalWidth - sx, Math.ceil((maxX + 1) / scale) - sx + 1),
        sh: Math.min(img.naturalHeight - sy, Math.ceil((maxY + 1) / scale) - sy + 1),
      };
    } catch (_) {
      return full; // imagem sem CORS: usa inteira
    }
  }

  async function fontsReady() {
    try {
      await Promise.all([
        document.fonts.load(`500 40px ${FONT}`),
        document.fonts.load(`800 40px ${FONT}`),
        document.fonts.load(`900 40px ${FONT}`),
        document.fonts.load(`600 40px ${FONT}`),
      ]);
    } catch (_) {
      /* sem internet: usa a fonte reserva */
    }
  }

  /* ---------- Preço ---------- */

  /** "19,9" | "19.90" | "R$ 19,90" → "R$ 19,90". Texto livre fica como está. */
  function formatPreco(raw) {
    const text = String(raw || "").trim();
    if (!text) return "";
    const digits = text.replace(/^r\$\s*/i, "").replace(/\s/g, "");
    if (/^\d{1,6}([.,]\d{1,2})?$/.test(digits)) {
      const value = Number(digits.replace(",", "."));
      return "R$ " + value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    return text;
  }

  /* ---------- Layout dos produtos ---------- */

  /** Divide a área em células: 1–2 itens em 1 coluna, 3–6 em 2 colunas. */
  function cells(area, n) {
    const cols = n <= 2 ? 1 : 2;
    const rows = Math.ceil(n / cols);
    const gap = Math.round(Math.min(area.w, area.h) * 0.03);
    const cw = (area.w - gap * (cols - 1)) / cols;
    const ch = (area.h - gap * (rows - 1)) / rows;
    // 5 produtos: duas colunas desencontradas (3 à esquerda, 2 à direita, mais altos),
    // em zigue-zague: 1º esq, 2º dir, 3º esq, 4º dir, 5º esq
    if (n === 5) {
      const lh = (area.h - gap * 2) / 3;
      const rh = (area.h - gap) / 2;
      const right = area.x + cw + gap;
      return [
        { x: area.x, y: area.y, w: cw, h: lh, row: 0, stack: true },
        { x: right, y: area.y, w: cw, h: rh, row: 0, stack: true },
        { x: area.x, y: area.y + lh + gap, w: cw, h: lh, row: 1, stack: true },
        { x: right, y: area.y + rh + gap, w: cw, h: rh, row: 1, stack: true },
        { x: area.x, y: area.y + (lh + gap) * 2, w: cw, h: lh, row: 2, stack: true },
      ];
    }
    const out = [];
    for (let i = 0; i < n; i++) {
      const r = Math.floor(i / cols);
      let c = i % cols;
      let x = area.x + c * (cw + gap);
      // último item sozinho numa linha de 2 colunas: centraliza
      if (cols === 2 && r === rows - 1 && n % 2 === 1) x = area.x + (area.w - cw) / 2;
      out.push({ x, y: area.y + r * (ch + gap), w: cw, h: ch, row: r });
    }
    return out;
  }

  /* ---------- Texto ---------- */

  function wrap(ctx, text, maxWidth) {
    const words = text.split(/\s+/).filter(Boolean);
    const lines = [];
    let line = "";
    for (const word of words) {
      const test = line ? line + " " + word : word;
      if (ctx.measureText(test).width <= maxWidth || !line) line = test;
      else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  /** Maior fonte (até `max`) em que o texto cabe em maxW × maxH com até maxLines linhas. */
  function fitText(ctx, text, { weight, max, min = 12, maxW, maxH, maxLines, lineHeight = 1.05 }) {
    for (let size = max; size >= min; size -= 2) {
      ctx.font = `${weight} ${size}px ${FONT}`;
      const lines = wrap(ctx, text, maxW);
      const tooWide = lines.some((l) => ctx.measureText(l).width > maxW);
      if (lines.length <= maxLines && !tooWide && lines.length * size * lineHeight <= maxH) {
        return { size, lines, lineHeight };
      }
    }
    // não coube nem no tamanho mínimo: corta e indica com reticências
    ctx.font = `${weight} ${min}px ${FONT}`;
    const all = wrap(ctx, text, maxW);
    const lines = all.slice(0, maxLines);
    if (all.length > maxLines) {
      let last = lines[maxLines - 1] + "…";
      while (last.length > 1 && ctx.measureText(last).width > maxW) last = last.slice(0, -2) + "…";
      lines[maxLines - 1] = last;
    }
    return { size: min, lines, lineHeight };
  }

  function drawLines(ctx, fit, x, y, align, color) {
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = "top";
    fit.lines.forEach((line, i) => ctx.fillText(line, x, y + i * fit.size * fit.lineHeight));
    return fit.lines.length * fit.size * fit.lineHeight;
  }

  function trimOf(img) {
    return img.trim || { sx: 0, sy: 0, sw: img.naturalWidth, sh: img.naturalHeight };
  }

  function drawContain(ctx, img, box) {
    const t = trimOf(img);
    const scale = Math.min(box.w / t.sw, box.h / t.sh);
    const w = t.sw * scale;
    const h = t.sh * scale;
    ctx.drawImage(img, t.sx, t.sy, t.sw, t.sh, box.x + (box.w - w) / 2, box.y + (box.h - h) / 2, w, h);
  }

  function placeholderBox(ctx, box, label) {
    ctx.save();
    ctx.fillStyle = "rgba(120,120,140,0.12)";
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.setLineDash([14, 10]);
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(120,120,140,0.7)";
    ctx.strokeRect(box.x + 2, box.y + 2, box.w - 4, box.h - 4);
    if (label) {
      ctx.fillStyle = "rgba(90,90,110,0.9)";
      ctx.font = `600 ${Math.round(Math.min(box.w, box.h) * 0.1)}px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, box.x + box.w / 2, box.y + box.h / 2);
    }
    ctx.restore();
  }

  const SIDE_IMG = 0.46; // fração da largura para a imagem no modo "lado a lado"
  const STACK_IMG = 0.62; // fração da altura para a imagem no modo "empilhado"

  function containArea(img, w, h) {
    const t = trimOf(img);
    const scale = Math.min(w / t.sw, h / t.sh);
    return t.sw * scale * t.sh * scale;
  }

  /**
   * Lado a lado ou empilhado? Escolhe o que deixa a foto maior:
   * garrafas (altas) tendem a ir ao lado do texto; fotos largas, em cima.
   * Sem foto (prévia), decide pelo formato da célula.
   */
  function chooseSide(box, img) {
    if (!img) return box.w / box.h > 1.6;
    const sideArea = containArea(img, box.w * SIDE_IMG, box.h);
    const stackArea = containArea(img, box.w, box.h * STACK_IMG);
    return sideArea >= stackArea * 0.9;
  }

  /** Calcula as caixas da imagem e do texto de um produto dentro da célula. */
  function planItem(cell, img) {
    const pad = Math.round(Math.min(cell.w, cell.h) * 0.04);
    const box = { x: cell.x + pad, y: cell.y + pad, w: cell.w - pad * 2, h: cell.h - pad * 2 };
    // stack: a grade pede imagem em cima e texto embaixo (ex.: 5 produtos)
    const side = !cell.stack && chooseSide(box, img);
    if (side) {
      const imgW = box.w * SIDE_IMG;
      const textLeft = cell.row % 2 === 1; // alterna o lado por linha, como nos encartes
      return {
        side,
        align: "left",
        imgBox: { x: textLeft ? box.x + box.w - imgW : box.x, y: box.y, w: imgW, h: box.h },
        textBox: { x: textLeft ? box.x : box.x + imgW + pad, y: box.y, w: box.w - imgW - pad, h: box.h },
      };
    }
    // empilhado: a foto ocupa a largura toda e só a altura de que precisa (até 66% da célula),
    // o resto fica para o texto
    let imgH = box.h * STACK_IMG;
    if (img) {
      const t = trimOf(img);
      imgH = Math.max(box.h * 0.5, Math.min(box.h * 0.66, (box.w * t.sh) / t.sw));
    }
    return {
      side,
      align: "center",
      imgBox: { x: box.x, y: box.y, w: box.w, h: imgH },
      textBox: { x: box.x, y: box.y + imgH + pad / 2, w: box.w, h: box.h - imgH - pad / 2 },
    };
  }

  function precoOpts(plan) {
    const tb = plan.textBox;
    return { weight: 800, max: Math.round(Math.min(tb.h * (plan.side ? 0.3 : 0.55), 120)), maxW: tb.w, maxH: tb.h * (plan.side ? 0.45 : 0.6), maxLines: 1 };
  }

  function nomeOpts(plan, precoSize, max) {
    const tb = plan.textBox;
    return {
      weight: 500,
      max,
      min: Math.max(12, Math.round(precoSize * 0.3)),
      maxW: tb.w,
      maxH: tb.h - precoSize * 1.1,
      maxLines: plan.side ? 4 : 3,
    };
  }

  /**
   * Desenha todos os produtos com tamanhos de letra iguais entre si:
   * o preço usa o maior tamanho que cabe em TODOS; o nome, idem (só um nome
   * muito comprido encolhe sozinho, para não diminuir os outros).
   */
  function drawItems(ctx, cellList, itens, imgs, cores, preview) {
    const empty = "rgba(90,90,110,0.6)";
    const rows = itens.map((item, i) => {
      const nome = String(item.nome || "").trim().toUpperCase();
      const preco = formatPreco(item.preco);
      return {
        plan: planItem(cellList[i], imgs[i]),
        img: imgs[i],
        nome,
        preco,
        nomeText: nome || (preview ? "NOME DO PRODUTO" : ""),
        precoText: preco || (preview ? "R$ 0,00" : ""),
      };
    });

    const precoSize = Math.min(...rows.map((r) => fitText(ctx, r.precoText, precoOpts(r.plan)).size));
    const nomeMax = Math.max(14, Math.round(precoSize * 0.5));
    const nomeFits = rows.map((r) => fitText(ctx, r.nomeText, nomeOpts(r.plan, precoSize, nomeMax)).size);
    // tamanho comum do nome: o menor que coube, mas sem descer de 40% do preço por causa de um nome só
    const nomeSize = Math.min(nomeMax, Math.max(Math.min(...nomeFits), Math.round(precoSize * 0.4)));

    rows.forEach((r) => {
      const { plan } = r;
      if (r.img) drawContain(ctx, r.img, plan.imgBox);
      else if (preview) placeholderBox(ctx, plan.imgBox, "Imagem");

      const precoFit = fitText(ctx, r.precoText, { ...precoOpts(plan), max: precoSize, min: precoSize });
      const nomeFit = fitText(ctx, r.nomeText, nomeOpts(plan, precoSize, nomeSize));
      const tb = plan.textBox;
      const blockH = nomeFit.lines.length * nomeFit.size * nomeFit.lineHeight + precoSize * 1.05;
      let y = plan.side ? tb.y + (tb.h - blockH) / 2 : tb.y;
      const x = plan.align === "center" ? tb.x + tb.w / 2 : tb.x;

      ctx.font = `500 ${nomeFit.size}px ${FONT}`;
      y += drawLines(ctx, nomeFit, x, y, plan.align, r.nome ? cores.nome : empty);
      ctx.font = `800 ${precoSize}px ${FONT}`;
      drawLines(ctx, precoFit, x, y, plan.align, r.preco ? cores.preco : empty);
    });
  }

  function drawTitulo(ctx, area, text, color) {
    const t = String(text || "").trim();
    if (!t) return;
    const fit = fitText(ctx, t, { weight: 900, max: Math.round(area.h * 0.9), maxW: area.w * 0.96, maxH: area.h, maxLines: 2 });
    const totalH = fit.lines.length * fit.size * fit.lineHeight;
    ctx.save();
    ctx.font = `900 ${fit.size}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(4, fit.size * 0.16);
    ctx.strokeStyle = "#ffffff";
    fit.lines.forEach((line, i) => {
      const y = area.y + (area.h - totalH) / 2 + i * fit.size * fit.lineHeight;
      ctx.strokeText(line, area.x + area.w / 2, y);
      ctx.fillStyle = color;
      ctx.fillText(line, area.x + area.w / 2, y);
    });
    ctx.restore();
  }

  function drawObservacao(ctx, area, text, color) {
    const t = String(text || "").trim();
    if (!t) return;
    const fit = fitText(ctx, t, { weight: 600, max: Math.round(area.h * 0.55), maxW: area.w * 0.92, maxH: area.h * 0.8, maxLines: 1 });
    ctx.font = `600 ${fit.size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(fit.lines[0] || t, area.x + area.w / 2, area.y + area.h / 2);
  }

  /**
   * Desenha a oferta no canvas (que deve ter o tamanho do formato).
   * oferta = { template, itens:[{nome, preco, imagemUrl}], titulo, observacao, offset:{x,y} }
   */
  async function draw(canvas, oferta, { preview = false } = {}) {
    const fmt = FORMATS.story;
    canvas.width = fmt.w;
    canvas.height = fmt.h;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, fmt.w, fmt.h);

    const template = oferta.template;
    if (!template) {
      ctx.fillStyle = "#1c1c26";
      ctx.fillRect(0, 0, fmt.w, fmt.h);
      ctx.fillStyle = "#8a8aa0";
      ctx.font = `600 48px ${FONT}`;
      ctx.textAlign = "center";
      ctx.fillText("Escolha um template", fmt.w / 2, fmt.h / 2);
      return;
    }

    await fontsReady();
    const itens = oferta.itens.slice(0, MAX_ITENS);
    const [bg, ...imgs] = await Promise.all([
      loadImage(template.imagem_url),
      ...itens.map((it) => loadImage(it.imagemUrl).catch(() => null)),
    ]);

    ctx.drawImage(bg, 0, 0, fmt.w, fmt.h);
    const layout = template.layout || {};
    const cores = { nome: "#0b4d3b", preco: "#0b4d3b", titulo: "#d71920", observacao: "#ffffff", ...(layout.cores || {}) };

    if (layout.titulo) drawTitulo(ctx, layout.titulo, oferta.titulo, cores.titulo);
    if (layout.observacao) drawObservacao(ctx, layout.observacao, oferta.observacao, cores.observacao);

    if (layout.produtos && itens.length) {
      const off = oferta.offset || { x: 0, y: 0 };
      const area = { ...layout.produtos, x: layout.produtos.x + off.x, y: layout.produtos.y + off.y };
      drawItems(ctx, cells(area, itens.length), itens, imgs, cores, preview);
      if (preview && (off.x || off.y)) {
        ctx.save();
        ctx.setLineDash([12, 8]);
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(91,95,245,0.8)";
        ctx.strokeRect(area.x, area.y, area.w, area.h);
        ctx.restore();
      }
    }
  }

  /** Gera a arte final em Blob (PNG ou JPG). */
  async function exportBlob(oferta, type = "image/png") {
    const canvas = document.createElement("canvas");
    await draw(canvas, oferta, { preview: false });
    if (type === "image/jpeg") {
      // JPG não tem transparência: garante fundo branco
      const flat = document.createElement("canvas");
      flat.width = canvas.width;
      flat.height = canvas.height;
      const fctx = flat.getContext("2d");
      fctx.fillStyle = "#ffffff";
      fctx.fillRect(0, 0, flat.width, flat.height);
      fctx.drawImage(canvas, 0, 0);
      return new Promise((res) => flat.toBlob(res, "image/jpeg", 0.95));
    }
    return new Promise((res) => canvas.toBlob(res, "image/png"));
  }

  OC.render = { FORMATS, MAX_ITENS, formatPreco, draw, exportBlob, loadImage };
})();
