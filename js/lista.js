/* Oferta Create — "Colar lista": lê um texto com "nome preço" por linha e liga cada linha a um produto do banco. */
(function () {
  const OC = (window.OC = window.OC || {});

  function norm(text) {
    return String(text || "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase();
  }

  // preço no fim da linha: "12.99", "12,99", "R$ 12,99" ou "R$ 5" (sem centavos só com R$,
  // para não confundir com "c/12" ou "400g")
  const PRECO_FIM = /(?:r\$\s*(\d{1,5}(?:[.,]\d{1,2})?)|(\d{1,5}[.,]\d{1,2}))\s*$/i;

  /** Texto → [{ nome, preco }]. Uma linha só com o preço completa a linha anterior. */
  function parse(text) {
    const out = [];
    String(text || "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .forEach((linha) => {
        const m = linha.match(PRECO_FIM);
        const preco = m ? m[1] || m[2] : "";
        const nome = (m ? linha.slice(0, m.index) : linha).replace(/[\s\-–:=|]+$/, "").trim();
        const anterior = out[out.length - 1];
        if (!nome && preco) {
          if (anterior && !anterior.preco) anterior.preco = preco;
          return;
        }
        out.push({ nome, preco });
      });
    return out;
  }

  // palavras que não dizem qual é o produto
  const VAZIAS = new Set(["de", "da", "do", "das", "dos", "com", "c", "e", "para", "p", "tipo"]);
  // unidades sozinhas ("kg", "litros") pesam pouco; medidas com número ("600g") pesam médio
  const UNIDADES = /^(kg|g|gr|grs|ml|l|lt|lts|litro|litros|un|und|unid|unidade|unidades|pct|pc|pcs|cx|fd|rolos?|sache|sc)$/;

  function tokens(text) {
    return norm(text)
      .split(/[^a-z0-9]+/)
      .filter((t) => (t.length >= 2 || /\d/.test(t)) && !VAZIAS.has(t));
  }

  function peso(t) {
    if (UNIDADES.test(t)) return 0.25;
    if (/\d/.test(t)) return 0.5;
    return 1;
  }

  /** Primeira palavra "de verdade" (nem unidade nem número): costuma ser o produto (pernil, paleta…). */
  function principal(ts) {
    return ts.find((t) => peso(t) === 1);
  }

  function lev(a, b) {
    if (Math.abs(a.length - b.length) > 1) return 2;
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++)
      for (let j = 1; j <= b.length; j++)
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }

  function tokenScore(t, outros) {
    let best = 0;
    for (const o of outros) {
      if (t === o) return 1;
      if (t.length >= 3 && o.length >= 3 && (o.startsWith(t) || t.startsWith(o))) best = Math.max(best, 0.8);
      else if (t.length >= 5 && o.length >= 5 && lev(t, o) <= 1) best = Math.max(best, 0.8); // erro de digitação
    }
    return best;
  }

  /**
   * Semelhança 0–1 entre dois nomes (palavras em comum, aceitando abreviação e um erro de digitação).
   * A palavra principal de um dos nomes precisa aparecer no outro: assim "Paleta suína kg"
   * não vira "Pernil suíno kg" só por causa de "suíno kg".
   */
  function similaridade(a, b) {
    const ta = tokens(a);
    const tb = tokens(b);
    if (!ta.length || !tb.length) return 0;
    const pa = principal(ta);
    const pb = principal(tb);
    if (pa && pb && !tokenScore(pa, tb) && !tokenScore(pb, ta)) return 0;
    const lado = (xs, outros) => xs.reduce((s, t) => s + peso(t) * tokenScore(t, outros), 0);
    const total = (xs) => xs.reduce((s, t) => s + peso(t), 0);
    return (lado(ta, tb) + lado(tb, ta)) / (total(ta) + total(tb));
  }

  /** Produto do banco mais parecido com o nome (ou null se nenhum for parecido o bastante). */
  function match(nome, produtos, minimo = 0.6) {
    let best = null;
    let bestScore = minimo;
    for (const p of produtos) {
      const s = similaridade(nome, p.nome);
      if (s >= bestScore) {
        best = p;
        bestScore = s;
      }
    }
    return best;
  }

  OC.lista = { parse, match, similaridade };
})();
