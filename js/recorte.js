/*
 * Remove o fundo branco (ou o "xadrez falso" cinza/branco) de fotos de produto,
 * direto no navegador, sem serviço externo.
 *
 * Como funciona: a partir das bordas da foto, apaga só a região quase branca
 * que está ligada à borda. Partes brancas DENTRO do produto (logos, rótulos)
 * ficam, porque não encostam na borda pelo fundo.
 */
(function () {
  const OC = (window.OC = window.OC || {});

  const TOLERANCIA = 6; // quão "quase branco" ainda conta como fundo (0–255)
  const SUAVE = 40; // faixa de transição na borda do produto (deixa o recorte macio)
  // Recorta na resolução original (até este limite): reduzir antes abre frestas no contorno
  // e o "fundo" vaza para dentro de rótulos brancos. Depois de recortado, reduz para MAX_FINAL.
  const MAX_LADO = 3000;
  const MAX_FINAL = 1000; // mesmo limite usado ao salvar o produto
  const MIN_FUNDO = 0.005; // abaixo de 0,5% de fundo achado, considera que não havia fundo
  const SUJEIRA = 0.002; // pedaços soltos menores que 0,2% da imagem são apagados

  /**
   * Lê a imagem sem conversão de perfil de cor: alguns PNGs trazem perfil ICC que,
   * convertido, transforma o "quase branco" de rótulos em branco puro (e o recorte vaza).
   */
  async function carregar(blob) {
    if (window.createImageBitmap) {
      try {
        const bm = await createImageBitmap(blob, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
        return { naturalWidth: bm.width, naturalHeight: bm.height, fonte: bm };
      } catch (_) {
        /* navegador sem suporte às opções: usa <img> */
      }
    }
    const img = await carregarImg(blob);
    return { naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight, fonte: img };
  }

  function carregarImg(blob) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Não foi possível ler a imagem."));
      };
      img.src = url;
    });
  }

  /** Índices dos pixels da borda da imagem. */
  function bordas(w, h) {
    const out = [];
    for (let x = 0; x < w; x++) out.push(x, (h - 1) * w + x);
    for (let y = 1; y < h - 1; y++) out.push(y * w, y * w + w - 1);
    return out;
  }

  /** Marca (1) os pixels de `alvo` ligados às sementes, em 4 direções. */
  function inundar(alvo, w, h, sementes) {
    const marcado = new Uint8Array(w * h);
    const fila = new Int32Array(w * h);
    let fim = 0;
    for (const i of sementes) {
      if (alvo[i] && !marcado[i]) {
        marcado[i] = 1;
        fila[fim++] = i;
      }
    }
    for (let ini = 0; ini < fim; ini++) {
      const i = fila[ini];
      const x = i % w;
      const viz = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w];
      for (const j of viz) {
        if (j >= 0 && j < w * h && alvo[j] && !marcado[j]) {
          marcado[j] = 1;
          fila[fim++] = j;
        }
      }
    }
    return marcado;
  }

  /** Apaga pedacinhos opacos soltos (sujeira de recorte longe do produto). */
  function limparSujeira(alpha, w, h) {
    const n = w * h;
    const visto = new Uint8Array(n);
    const fila = new Int32Array(n);
    const limite = Math.max(1, Math.round(SUJEIRA * n));
    for (let s = 0; s < n; s++) {
      if (visto[s] || alpha[s] <= 10) continue;
      let fim = 0;
      visto[s] = 1;
      fila[fim++] = s;
      for (let ini = 0; ini < fim; ini++) {
        const i = fila[ini];
        const x = i % w;
        const viz = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w];
        for (const j of viz) {
          if (j >= 0 && j < n && !visto[j] && alpha[j] > 10) {
            visto[j] = 1;
            fila[fim++] = j;
          }
        }
      }
      if (fim < limite) for (let k = 0; k < fim; k++) alpha[fila[k]] = 0;
    }
  }

  /**
   * Recebe um File/Blob de imagem e devolve:
   *   { file, removido: true, fundo: 0.23 }  → PNG novo, sem fundo e recortado
   *   { file: original, removido: false, motivo }  → nada a fazer (já transparente ou sem fundo branco)
   */
  async function removerFundoBranco(file) {
    const img = await carregar(file);
    const escala = Math.min(1, MAX_LADO / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * escala));
    const h = Math.max(1, Math.round(img.naturalHeight * escala));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img.fonte, 0, 0, w, h);
    if (img.fonte.close) img.fonte.close();
    const imageData = ctx.getImageData(0, 0, w, h);
    const px = imageData.data;
    const n = w * h;
    const borda = bordas(w, h);

    // Já tem fundo transparente? Não mexe.
    let transp = 0;
    for (const i of borda) if (px[i * 4 + 3] < 20) transp++;
    if (transp / borda.length > 0.5) return { file, removido: false, motivo: "já transparente" };

    // "Xadrez falso" desenhado na foto: borda com muito cinza claro neutro.
    let cinza = 0;
    for (const i of borda) {
      const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
      const mn = Math.min(r, g, b), mx = Math.max(r, g, b);
      if (mx - mn <= 10 && mn >= 185 && mn <= 225) cinza++;
    }
    const xadrez = cinza / borda.length > 0.25;

    const dist = new Uint8Array(n); // 0 = branco puro; cresce conforme escurece
    const perto = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2], a = px[i * 4 + 3];
      const mn = Math.min(r, g, b);
      dist[i] = 255 - mn;
      if (!a) continue;
      perto[i] = xadrez ? (Math.max(r, g, b) - mn <= 10 && mn >= 185 ? 1 : 0) : dist[i] <= TOLERANCIA ? 1 : 0;
    }

    const fundo = inundar(perto, w, h, borda);
    let qtd = 0;
    for (let i = 0; i < n; i++) qtd += fundo[i];
    if (qtd / n < MIN_FUNDO) return { file, removido: false, motivo: "sem fundo branco" };

    const alpha = new Uint8ClampedArray(n);
    for (let i = 0; i < n; i++) alpha[i] = fundo[i] ? 0 : px[i * 4 + 3];

    // Borda macia: até 2 px do fundo, quanto mais branco, mais transparente.
    let frente = fundo;
    for (let passo = 0; passo < 2; passo++) {
      const prox = new Uint8Array(n);
      for (let i = 0; i < n; i++) {
        if (frente[i]) continue;
        const x = i % w;
        if ((x > 0 && frente[i - 1]) || (x < w - 1 && frente[i + 1]) || (i >= w && frente[i - w]) || (i + w < n && frente[i + w])) {
          prox[i] = 1;
          const suave = Math.max(0, Math.min(1, (dist[i] - TOLERANCIA) / SUAVE)) * 255;
          if (suave < alpha[i]) alpha[i] = suave;
        } else prox[i] = 0;
      }
      for (let i = 0; i < n; i++) if (frente[i]) prox[i] = 1;
      frente = prox;
    }

    limparSujeira(alpha, w, h);

    // Aplica a transparência e recorta as sobras vazias em volta do produto.
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let i = 0; i < n; i++) {
      px[i * 4 + 3] = alpha[i];
      if (alpha[i] > 10) {
        const x = i % w, y = (i / w) | 0;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
    if (x1 < 0) return { file, removido: false, motivo: "a imagem ficaria vazia" };
    ctx.putImageData(imageData, 0, 0);

    const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
    const fator = Math.min(1, MAX_FINAL / Math.max(cw, ch));
    const out = document.createElement("canvas");
    out.width = Math.max(1, Math.round(cw * fator));
    out.height = Math.max(1, Math.round(ch * fator));
    const octx = out.getContext("2d");
    octx.imageSmoothingQuality = "high";
    octx.drawImage(canvas, x0, y0, cw, ch, 0, 0, out.width, out.height);
    const blob = await new Promise((res) => out.toBlob(res, "image/png"));
    if (!blob) return { file, removido: false, motivo: "falha ao gerar PNG" };
    const nome = (file.name || "produto").replace(/\.[^.]+$/, "") + ".png";
    return { file: new File([blob], nome, { type: "image/png" }), removido: true, fundo: qtd / n };
  }

  /* Preferência "tirar fundo branco automaticamente" (lembrada neste navegador). */
  const CHAVE = "oc-tirar-fundo";
  function autoLigado() {
    try {
      return localStorage.getItem(CHAVE) !== "0";
    } catch (_) {
      return true;
    }
  }
  function setAuto(ligado) {
    try {
      localStorage.setItem(CHAVE, ligado ? "1" : "0");
    } catch (_) {
      /* sem armazenamento: não lembra a escolha */
    }
  }

  OC.recorte = { removerFundoBranco, autoLigado, setAuto };
})();
