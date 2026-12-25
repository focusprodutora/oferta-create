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

  /** "19,9" | "19.90" | "R$ 19,90" → "R$ 19,90"; "1299,9" → "R$ 1.299,90". Texto livre fica como está. */
  function formatPreco(raw) {
    const text = String(raw || "").trim();
    if (!text) return "";
    const digits = text.replace(/^r\$\s*/i, "").replace(/\s/g, "");
    const milhar = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(digits); // "1.299,90"
    if (milhar || /^\d{1,6}([.,]\d{1,2})?$/.test(digits)) {
      const value = Number((milhar ? digits.replace(/\./g, "") : digits).replace(",", "."));
      return "R$ " + value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    return text;
  }

  /* ---------- Layout dos produtos ---------- */

  /*
   * Disposições por quantidade de produtos. Cada célula é uma fração da área:
   *   [x, y, largura, altura, modo, lado do texto, destaque]
   *   modo: "a" automático (escolhe pela foto), "s" foto ao lado do texto, "v" foto em cima do texto,
   *         ou uma ordem de cima para baixo (n = nome, i = imagem, p = preço), ex.: nip
   *   lado: "L" texto à esquerda da foto, "R" texto à direita (só no modo "s"/"a")
   *   destaque: "D" = letras calculadas à parte (fica maior que os demais)
   * A primeira disposição de cada quantidade é a padrão.
   */
  function grade(cols, rows, n, modo = "a", centralizaUltimo = true) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const r = Math.floor(i / cols);
      let x = (i % cols) / cols;
      const restantes = n - r * cols;
      if (centralizaUltimo && r === rows - 1 && restantes < cols) x = ((cols - restantes) / 2 + (i % cols)) / cols;
      out.push([x, r / rows, 1 / cols, 1 / rows, modo, r % 2 === 1 ? "L" : "R"]);
    }
    return out;
  }

  const DISPOSICOES = {
    1: [
      { id: "1-nip", nome: "Nome, foto e preço", ordem: "nip", cells: [[0, 0, 1, 1, "nip", "R", "D"]] },
      { id: "1-inp", nome: "Foto, nome e preço", ordem: "inp", cells: [[0, 0, 1, 1, "inp", "R", "D"]] },
      { id: "1-npi", nome: "Nome, preço e foto", ordem: "npi", cells: [[0, 0, 1, 1, "npi", "R", "D"]] },
    ],
    2: [
      { id: "2-lista", nome: "Um embaixo do outro", cells: [[0, 0, 1, 0.5, "s", "R"], [0, 0.5, 1, 0.5, "s", "R"]] },
      { id: "2-zigue", nome: "Zigue-zague", cells: [[0, 0, 1, 0.5, "s", "R"], [0, 0.5, 1, 0.5, "s", "L"]] },
      { id: "2-lado", nome: "Lado a lado", cells: [[0, 0, 0.5, 1, "v"], [0.5, 0, 0.5, 1, "v"]] },
      { id: "2-diag", nome: "Diagonal", cells: [[0, 0, 0.8, 0.5, "s", "R"], [0.2, 0.5, 0.8, 0.5, "s", "L"]] },
    ],
    3: [
      { id: "3-2mais1", nome: "2 em cima + destaque", cells: [[0, 0, 0.5, 0.48, "v"], [0.5, 0, 0.5, 0.48, "v"], [0, 0.48, 1, 0.52, "s", "R", "D"]] },
      { id: "3-1mais2", nome: "Destaque + 2 embaixo", cells: [[0, 0, 1, 0.52, "s", "R", "D"], [0, 0.52, 0.5, 0.48, "v"], [0.5, 0.52, 0.5, 0.48, "v"]] },
      { id: "3-zigue", nome: "Zigue-zague", cells: [[0, 0, 1, 1 / 3, "s", "R"], [0, 1 / 3, 1, 1 / 3, "s", "L"], [0, 2 / 3, 1, 1 / 3, "s", "R"]] },
      { id: "3-grade", nome: "2 + 1 no centro", cells: grade(2, 2, 3) },
    ],
    4: [
      { id: "4-grade", nome: "Grade 2×2", cells: grade(2, 2, 4) },
      { id: "4-desenc", nome: "Desencontrado", cells: [[0, 0, 0.5, 0.48, "a", "R"], [0.5, 0.2, 0.5, 0.4, "a", "L"], [0, 0.52, 0.5, 0.48, "a", "R"], [0.5, 0.6, 0.5, 0.4, "a", "R"]] },
      { id: "4-1mais3", nome: "Destaque + 3 embaixo", cells: [[0, 0, 1, 0.5, "s", "R", "D"], [0, 0.5, 1 / 3, 0.5, "v"], [1 / 3, 0.5, 1 / 3, 0.5, "v"], [2 / 3, 0.5, 1 / 3, 0.5, "v"]] },
      { id: "4-colunas", nome: "Foto em cima", cells: grade(2, 2, 4, "v") },
    ],
    5: [
      { id: "5-desenc", nome: "Desencontrado", cells: [[0, 0, 0.5, 1 / 3, "v"], [0.5, 0, 0.5, 0.5, "v"], [0, 1 / 3, 0.5, 1 / 3, "v"], [0.5, 0.5, 0.5, 0.5, "v"], [0, 2 / 3, 0.5, 1 / 3, "v"]] },
      { id: "5-centro", nome: "2 + destaque + 2", cells: [[0, 0, 0.5, 0.32, "v"], [0.5, 0, 0.5, 0.32, "v"], [0, 0.32, 1, 0.36, "s", "R", "D"], [0, 0.68, 0.5, 0.32, "v"], [0.5, 0.68, 0.5, 0.32, "v"]] },
      { id: "5-grade", nome: "Grade 2-2-1", cells: grade(2, 3, 5) },
    ],
    6: [
      { id: "6-grade", nome: "Grade 2 colunas", cells: grade(2, 3, 6) },
      { id: "6-3col", nome: "3 colunas", cells: grade(3, 2, 6, "v") },
      { id: "6-desenc", nome: "Desencontrado", cells: [[0, 0, 0.5, 0.3, "v"], [0.5, 0.1, 0.5, 0.3, "v"], [0, 0.35, 0.5, 0.3, "v"], [0.5, 0.45, 0.5, 0.27, "v"], [0, 0.7, 0.5, 0.3, "v"], [0.5, 0.73, 0.5, 0.27, "v"]] },
    ],
  };

  /** Disposições disponíveis para n produtos (a primeira é a padrão). */
  function disposicoes(n) {
    return DISPOSICOES[n] || [{ id: n + "-grade", nome: "Grade", cells: grade(2, Math.ceil(n / 2), n) }];
  }

  /** Converte a disposição escolhida em células na área (em px), com espaçamento entre elas. */
  function cells(area, n, disposicaoId) {
    const lista = disposicoes(n);
    const disp = lista.find((d) => d.id === disposicaoId) || lista[0];
    const gap = Math.round(Math.min(area.w, area.h) * 0.02);
    const eps = 0.001;
    return disp.cells.map(([fx, fy, fw, fh, modo = "a", lado = "R", destaque]) => {
      let x1 = area.x + fx * area.w;
      let y1 = area.y + fy * area.h;
      let x2 = area.x + (fx + fw) * area.w;
      let y2 = area.y + (fy + fh) * area.h;
      if (fx > eps) x1 += gap / 2;
      if (fx + fw < 1 - eps) x2 -= gap / 2;
      if (fy > eps) y1 += gap / 2;
      if (fy + fh < 1 - eps) y2 -= gap / 2;
      return { x: x1, y: y1, w: x2 - x1, h: y2 - y1, modo, textLeft: lado === "L", destaque: destaque === "D" };
    });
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
    // abaixo de `min` só se não houver outro jeito: letra menor é melhor que nome cortado
    min = Math.min(min, 12);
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
    const lines = all.slice(0, maxLines).map((line, i) => {
      if (i === maxLines - 1 && all.length > maxLines) line += "…";
      while (line.length > 1 && ctx.measureText(line).width > maxW) line = line.slice(0, -2) + "…";
      return line;
    });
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

  /**
   * Junta duas fotos numa "imagem" só ({ trim, partes }), que o resto do desenho trata como uma
   * foto comum. Ficam lado a lado, apoiadas na mesma linha, com a segunda um pouco na frente;
   * duas fotos muito largas (bandejas) ficam uma em cima da outra, senão sairiam minúsculas.
   */
  function juntarFotos(a, b) {
    const [p, q] = [a, b].map((img) => {
      const t = trimOf(img);
      const formato = t.sw / t.sh;
      // altura parecida, mas a muito larga encolhe e a muito alta cresce, para uma não sumir ao lado da outra
      const h = 1000 * Math.pow(formato, -0.25);
      return { img, w: h * formato, h };
    });
    const SOBRE = 0.04; // quanto a segunda cobre da primeira
    const lado = { w: p.w + q.w - Math.min(p.w, q.w) * SOBRE, h: Math.max(p.h, q.h) };
    const pilha = { w: Math.max(p.w, q.w), h: p.h + q.h - Math.min(p.h, q.h) * SOBRE };
    const longe = (c) => Math.abs(Math.log(c.w / c.h)); // distância de um quadrado
    const empilha = lado.w / lado.h > 2.4 && longe(pilha) < longe(lado);
    const total = empilha ? pilha : lado;
    const partes = empilha
      ? [{ ...p, x: (total.w - p.w) / 2, y: 0 }, { ...q, x: (total.w - q.w) / 2, y: total.h - q.h }]
      : [{ ...p, x: 0, y: total.h - p.h }, { ...q, x: total.w - q.w, y: total.h - q.h }];
    return { trim: { sx: 0, sy: 0, sw: total.w, sh: total.h }, partes };
  }

  /** Desenha a imagem inteira dentro da caixa. valign "bottom" encosta a foto no texto de baixo. */
  function drawContain(ctx, img, box, valign = "middle") {
    const t = trimOf(img);
    const scale = Math.min(box.w / t.sw, box.h / t.sh);
    const w = t.sw * scale;
    const h = t.sh * scale;
    const y = valign === "bottom" ? box.y + box.h - h : box.y + (box.h - h) / 2;
    const x = box.x + (box.w - w) / 2;
    if (!img.partes) return ctx.drawImage(img, t.sx, t.sy, t.sw, t.sh, x, y, w, h);
    img.partes.forEach((p) => {
      const c = trimOf(p.img);
      ctx.drawImage(p.img, c.sx, c.sy, c.sw, c.sh, x + p.x * scale, y + p.y * scale, p.w * scale, p.h * scale);
    });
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
  function planItem(cell, img, forcedImgH) {
    const pad = Math.round(Math.min(cell.w, cell.h) * 0.025);
    const box = { x: cell.x + pad, y: cell.y + pad, w: cell.w - pad * 2, h: cell.h - pad * 2 };
    const side = cell.modo === "s" ? true : cell.modo === "v" ? false : chooseSide(box, img);
    if (side) {
      // a foto ocupa só a largura de que precisa na altura toda (garrafa = estreita),
      // entre 30% e 55% da célula; o que sobra vai para o texto, que fica maior
      let imgW = box.w * SIDE_IMG;
      if (img) {
        const t = trimOf(img);
        imgW = Math.min(box.w * 0.55, Math.max(box.w * 0.3, (box.h * t.sw) / t.sh));
      }
      const textLeft = cell.textLeft;
      return {
        side,
        align: "left",
        imgBox: { x: textLeft ? box.x + box.w - imgW : box.x, y: box.y, w: imgW, h: box.h },
        textBox: { x: textLeft ? box.x : box.x + imgW + pad, y: box.y, w: box.w - imgW - pad, h: box.h },
      };
    }
    // empilhado: a foto ocupa a largura toda e só a altura de que precisa (até 64% da célula),
    // o resto fica para o texto
    let imgH = box.h * STACK_IMG;
    if (forcedImgH) imgH = forcedImgH;
    else if (img) {
      const t = trimOf(img);
      imgH = Math.max(box.h * 0.5, Math.min(box.h * 0.64, (box.w * t.sh) / t.sw));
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
    return { weight: 800, max: Math.round(Math.min(tb.h * (plan.side ? 0.36 : 0.6), plan.destaque ? 180 : 140)), maxW: tb.w, maxH: tb.h * (plan.side ? 0.5 : 0.62), maxLines: 1 };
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
        plan: { ...planItem(cellList[i], imgs[i]), destaque: cellList[i].destaque },
        img: imgs[i],
        nome,
        preco,
        nomeText: nome || (preview ? "NOME DO PRODUTO" : ""),
        precoText: preco || (preview ? "R$ 0,00" : ""),
      };
    });

    // células empilhadas lado a lado (mesma linha): mesma altura de foto, para os textos alinharem
    const linhas = new Map();
    rows.forEach((r, i) => {
      if (r.plan.side) return;
      const c = cellList[i];
      const key = Math.round(c.y) + ":" + Math.round(c.h);
      if (!linhas.has(key)) linhas.set(key, []);
      linhas.get(key).push(i);
    });
    linhas.forEach((idx) => {
      if (idx.length < 2) return;
      const h = Math.max(...idx.map((i) => rows[i].plan.imgBox.h));
      idx.forEach((i) => (rows[i].plan = { ...planItem(cellList[i], imgs[i], h), destaque: cellList[i].destaque }));
    });

    // letras iguais dentro de cada grupo: os normais juntos; cada destaque à parte
    const grupos = new Map();
    rows.forEach((r, i) => {
      const key = cellList[i].destaque || ORDENS.includes(cellList[i].modo) ? "d" + i : "n";
      if (!grupos.has(key)) grupos.set(key, []);
      grupos.get(key).push(r);
    });
    grupos.forEach((g) => {
      const precoSize = Math.min(...g.map((r) => fitText(ctx, r.precoText, precoOpts(r.plan)).size));
      const nomeMax = Math.max(14, Math.round(precoSize * 0.55));
      const nomeFits = g.map((r) => fitText(ctx, r.nomeText, nomeOpts(r.plan, precoSize, nomeMax)).size);
      // tamanho comum do nome: o menor que coube, mas sem descer de 40% do preço por causa de um nome só
      const nomeSize = Math.min(nomeMax, Math.max(Math.min(...nomeFits), Math.round(precoSize * 0.42)));
      g.forEach((r) => Object.assign(r, { precoSize, nomeSize }));
    });

    rows.forEach((r, i) => {
      if (ORDENS.includes(cellList[i].modo)) return drawOrdered(ctx, cellList[i], r, cores, preview);
      const { plan, precoSize, nomeSize } = r;
      if (r.img) drawContain(ctx, r.img, plan.imgBox, plan.side ? "middle" : "bottom");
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

  const ORDENS = ["nip", "inp", "npi"];

  /** Um produto empilhado numa ordem fixa (nome/imagem/preço), centralizado na célula. */
  function drawOrdered(ctx, cell, r, cores, preview) {
    const pad = Math.round(Math.min(cell.w, cell.h) * 0.025);
    const box = { x: cell.x + pad, y: cell.y + pad, w: cell.w - pad * 2, h: cell.h - pad * 2 };
    const gap = box.h * 0.025;
    const nomeFit = fitText(ctx, r.nomeText, { weight: 500, max: Math.round(Math.min(box.h * 0.085, 100)), min: 20, maxW: box.w, maxH: box.h * 0.17, maxLines: 2 });
    const precoFit = fitText(ctx, r.precoText, { weight: 800, max: Math.round(Math.min(box.h * 0.19, 200)), min: 24, maxW: box.w, maxH: box.h * 0.18, maxLines: 1 });
    const nomeH = nomeFit.lines.length * nomeFit.size * nomeFit.lineHeight;
    const precoH = precoFit.size * 1.05;
    const livreH = box.h - nomeH - precoH - gap * 2;
    let imgW = box.w;
    let imgH = livreH * 0.85;
    if (r.img) {
      const t = trimOf(r.img);
      const scale = Math.min(box.w / t.sw, livreH / t.sh);
      imgW = t.sw * scale;
      imgH = t.sh * scale;
    }
    const cx = box.x + box.w / 2;
    let y = box.y + (box.h - (nomeH + precoH + imgH + gap * 2)) / 2;
    const empty = "rgba(90,90,110,0.6)";
    for (const parte of cell.modo) {
      if (parte === "n") {
        ctx.font = `500 ${nomeFit.size}px ${FONT}`;
        drawLines(ctx, nomeFit, cx, y, "center", r.nome ? cores.nome : empty);
        y += nomeH + gap;
      } else if (parte === "p") {
        ctx.font = `800 ${precoFit.size}px ${FONT}`;
        drawLines(ctx, precoFit, cx, y, "center", r.preco ? cores.preco : empty);
        y += precoH + gap;
      } else {
        const imgBox = { x: cx - imgW / 2, y, w: imgW, h: imgH };
        if (r.img) drawContain(ctx, r.img, imgBox);
        else if (preview) placeholderBox(ctx, imgBox, "Imagem");
        y += imgH + gap;
      }
    }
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
   * oferta = { template, itens:[{nome, preco, imagemUrl, par?:{nome, imagemUrl}}], titulo, observacao, offset:{x,y} }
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
    // na prévia, foto que não carrega vira o quadro "Imagem"; na arte final tem de dar erro, senão sairia sem a foto
    const carregar = (url, oQue) =>
      loadImage(url)
        .catch(() => loadImage(url)) // a rede pode ter falhado só uma vez
        .catch(() => {
          throw new Error(`${oQue} não carregou. Confira a internet e tente de novo.`);
        });
    const foto = (url, nome) => (preview ? loadImage(url).catch(() => null) : carregar(url, `A foto de "${nome}"`));
    const fotoDoItem = async (it) => {
      if (!it.par) return foto(it.imagemUrl, it.nome);
      const [a, b] = await Promise.all([foto(it.imagemUrl, it.nome), foto(it.par.imagemUrl, it.par.nome)]);
      return a && b ? juntarFotos(a, b) : a || b;
    };
    const [bg, ...imgs] = await Promise.all([carregar(template.imagem_url, "O fundo do template"), ...itens.map(fotoDoItem)]);

    ctx.drawImage(bg, 0, 0, fmt.w, fmt.h);
    const layout = template.layout || {};
    const cores = { nome: "#0b4d3b", preco: "#0b4d3b", titulo: "#d71920", observacao: "#ffffff", ...(layout.cores || {}) };

    if (layout.titulo) drawTitulo(ctx, layout.titulo, oferta.titulo, cores.titulo);
    if (layout.observacao) drawObservacao(ctx, layout.observacao, oferta.observacao, cores.observacao);

    if (layout.produtos && itens.length) {
      const off = oferta.offset || { x: 0, y: 0 };
      const area = { ...layout.produtos, x: layout.produtos.x + off.x, y: layout.produtos.y + off.y };
      drawItems(ctx, cells(area, itens.length, oferta.disposicao), itens, imgs, cores, preview);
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

  OC.render = { FORMATS, MAX_ITENS, formatPreco, draw, exportBlob, loadImage, disposicoes };
})();
