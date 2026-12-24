/* Oferta Create — "Colar lista": lê um texto com "nome preço" por linha e liga cada linha a um produto do banco. */
(function () {
  const OC = (window.OC = window.OC || {});

  function norm(text) {
    return String(text || "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase();
  }

  // preço no fim da linha: "12.99", "12,99", "1.299,90", "R$ 12,99" ou "R$ 5" (sem centavos só com R$,
  // para não confundir com "c/12" ou "400g"). Depois dele pode vir "/kg", "o kg", "cada"…; a unidade
  // solta ("49,90 kg") só com R$, para não confundir com peso ("2,50 kg").
  const UN = "(kg|quilo|un|und|unid|unidade|cada|cd|pct|pacote|bandeja|cx|caixa|lata|litro|lt)";
  const PRECO_FIM = new RegExp(
    `(?:r\\$\\s*(\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d{1,5}(?:[.,]\\d{1,2})?)(?:\\s*(?:\\/|\\b[oa]\\b|\\bpor\\b)?\\s*${UN})?` +
      `|(\\d{1,3}(?:\\.\\d{3})+,\\d{1,2}|\\d{1,5}[.,]\\d{1,2})(?:\\s*(?:\\/|\\b[oa]\\b|\\bpor\\b)\\s*${UN}|\\s+(cada))?)$`,
    "i"
  );
  // "de 6,99 por" antes do preço: é o preço antigo
  const PRECO_ANTIGO = /\s+(?:de\s+)?(?:r\$\s*)?\d[\d.]*,\d{2}\s+por$|\s+(?:por|só|apenas)$/i;

  /** Tira o que o WhatsApp e quem escreve costumam pôr em volta: *negrito*, marcadores, emoji, espaços invisíveis. */
  function limparLinha(linha) {
    return linha
      .replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff*~]|\d\ufe0f?\u20e3/g, "")
      .replace(/\s+/g, " ")
      .replace(/^[^\p{L}\p{N}(]+/u, "")
      .replace(/^\d{1,2}\s?[.)]\s+(?=\p{L})/u, "")
      .replace(/[\s.,;:!_–—|\-\p{Extended_Pictographic}\ufe0f\u200d]+$/u, "");
  }

  /** Texto → [{ nome, preco }]. Uma linha só com o preço completa a linha anterior. */
  function parse(text) {
    const out = [];
    let linhas = String(text || "").split(/\r?\n/).map(limparLinha).filter(Boolean);
    // "1 - Arroz", "2 - Feijão": só é numeração se mais de uma linha vier assim
    const NUMERO = /^\d{1,2}\s?[-–]\s+(?=\p{L})/u;
    if (linhas.filter((l) => NUMERO.test(l)).length > 1) linhas = linhas.map((l) => l.replace(NUMERO, ""));
    linhas.forEach((linha) => {
      const m = linha.match(PRECO_FIM);
      const preco = m ? m[1] || m[3] : "";
      let nome = (m ? linha.slice(0, m.index) : linha).replace(/[\s\-–—:=|./]+$/, "");
      if (m) nome = nome.replace(PRECO_ANTIGO, "");
      // "Picanha 49,90/kg" → "Picanha kg": sem isso a arte não diria que o preço é por quilo
      if (nome && /^(kg|quilo)$/i.test((m && (m[2] || m[4])) || "") && !/\bkg\b/i.test(nome)) nome += " kg";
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

  /*
   * ---------- Achar o produto certo ----------
   * Regra: toda palavra da lista que diz QUAL é o produto (marca, tipo, sabor) precisa estar no nome
   * do banco, e as medidas não podem se contradizer. Se a lista diz menos que o banco ("Arroz 1kg" e
   * o banco tem "Arroz Pop 1kg"), não escolhe sozinho: devolve as opções para a pessoa decidir.
   */

  // embalagem e conservação: não mudam qual é o produto
  const NEUTRAS = new Set(
    ("kg g gr grs ml l lt lts litro lata ln longneck garrafa pet vidro un und unid unidade pct pacote pc pcs cx caixa fd fardo rolo " +
      "sache sc tp pt pote bandeja bdj bolsa saco granel resfriado resfriada congelado congelada fresco fresca original tradicional aerossol t1")
      .split(" ")
  );
  // mudam o produto: se só um dos dois nomes tem, não é o mesmo
  const DECISIVAS = ["zero", "diet", "light", "sem"];
  // um exclui o outro
  const OPOSTAS = [
    [/^(resfriad|fresc)[oa]$/, /^congelad[oa]$/],
    [/^(ln|longneck)$/, /^(lt|lata)$/],
  ];
  const LIGACAO = /^(de|da|do|das|dos|com|sabor|c|p|para)$/;

  const singular = (t) =>
    t.length < 4 ? t : t.replace(/(oes|aes)$/, "ao").replace(/([aeiou])s$/, "$1").replace(/([rz])es$/, "$1");

  /** Nome → { palavras: [{t, ligada}], ou, medidas, porKg }. */
  function ler(nome) {
    const medidas = { massa: [], volume: [], conta: [] };
    const brutos = [];
    let texto = norm(nome).replace(/['’`´]/g, "").replace(/(\d)[.,](\d)/g, "$1.$2");
    texto = texto.replace(/(\d+(?:\.\d+)?)\s*(kg|kilos?|quilos?|grs?|gramas?|g|mls?|litros?|lts?|l)\b/g, (_, n, u) => {
      const v = Number(n);
      brutos.push(v);
      if (/^(k|q)/.test(u)) medidas.massa.push(v * 1000);
      else if (/^g/.test(u)) medidas.massa.push(v);
      else if (/^m/.test(u)) medidas.volume.push(v);
      else medidas.volume.push(v * 1000);
      return " ";
    });
    texto = texto.replace(/\b(?:c|com)\s*\/?\s*(\d+)\b|\b(\d+)\s*(?:rolos?|unidades|unids?|unds?|un)\b/g, (_, a, b) => {
      medidas.conta.push(Number(a || b));
      return " ";
    });
    const palavras = [];
    const ou = []; // pares de alternativas: "aurora ou seara"
    let ligada = false;
    let depoisDeOu = false;
    let porKg = false;
    for (const bruto of texto.split(/[^a-z0-9.]+/)) {
      const b = bruto.replace(/^\.+|\.+$/g, "");
      if (!b) continue;
      if (b === "ou") {
        depoisDeOu = true;
        continue;
      }
      if (LIGACAO.test(b)) {
        ligada = true;
        continue;
      }
      if (b === "kg") porKg = true;
      if (VAZIAS.has(b) || b.length < 2) continue;
      if (depoisDeOu && palavras.length) ou.push([palavras.length - 1, palavras.length]);
      palavras.push({ t: singular(b), ligada });
      ligada = depoisDeOu = false;
    }
    return { palavras, ou, medidas, brutos, porKg: porKg && !medidas.massa.length };
  }

  /** Troca duas letras vizinhas, erra, falta ou sobra uma letra. */
  function quaseIgual(a, b) {
    if (Math.min(a.length, b.length) < 5 || /\d/.test(a + b)) return false;
    // em palavra curta uma letra muda tudo: "salsa" não é "salsão"
    if (Math.min(a.length, b.length) < 7 && /ao$/.test(a) !== /ao$/.test(b)) return false;
    if (a === "sadia" || b === "sadia") return false; // marca; "Sadio" é outra
    const simples = (t) => t.replace(/([^rs])\1/g, "$1"); // letra dobrada: "panetonne" = "panettone"
    if (lev(a, b) <= 1 || simples(a) === simples(b)) return true;
    if (a.length !== b.length) return false;
    let i = 0;
    while (a[i] === b[i]) i++;
    return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
  }

  /** a = palavra da lista, b = do banco. 1 = igual, 0.9 = erro de digitação, 0.8 = a abrevia b ("aer"), 0 = outra. */
  function mesmaPalavra(a, b, ehProduto) {
    if (a === b) return 1;
    if (quaseIgual(a, b)) return 0.9;
    if (/\d/.test(a + b)) return 0;
    // o nome do produto pede mais letras: "mel" não é "melão", "coxa" não é "coxão"
    if (a.length >= (ehProduto ? 4 : 3) && b.length - a.length >= (ehProduto ? 3 : 2) && b.startsWith(a)) return 0.8;
    return 0;
  }

  /** "easy chef" ↔ "easychef", "cocacola" ↔ "coca cola". */
  function juntar(xs, outras) {
    const tem = new Set(outras.map((p) => p.t));
    const r = [];
    for (let i = 0; i < xs.length; i++) {
      const junto = xs[i + 1] && xs[i].t + xs[i + 1].t;
      if (junto && tem.has(junto)) r.push({ t: junto, ligada: xs[i++].ligada });
      else r.push(xs[i]);
    }
    return r;
  }

  /** null = as medidas se contradizem; 1 = batem; 0.5 = um dos lados não diz; 0.4 = "kg" com "1kg". */
  function compararMedidas(a, b) {
    let bate = false;
    for (const tipo of ["massa", "volume", "conta"]) {
      const x = a.medidas[tipo];
      const y = b.medidas[tipo];
      if (!x.length || !y.length) continue;
      if (!x.some((v) => y.includes(v))) return null;
      bate = true;
    }
    if (bate) return 1;
    const tem = (n) => n.medidas.massa.length || n.medidas.volume.length;
    if (tem(a) && tem(b)) return null; // 500g com 500ml
    for (const [kg, outro] of [[a, b], [b, a]]) {
      if (!kg.porKg || !tem(outro)) continue;
      return outro.medidas.massa.includes(1000) ? 0.4 : null;
    }
    return a.porKg && b.porKg ? 1 : 0.5;
  }

  /** Compara a linha da lista com um produto. null = é outro produto. */
  function comparar(lista, banco) {
    const medida = compararMedidas(lista, banco);
    if (medida === null) return null;
    const ps = lista.ou.length ? lista.palavras : juntar(lista.palavras, banco.palavras);
    const bs = banco.ou.length ? banco.palavras : juntar(banco.palavras, lista.palavras);
    const tem = (xs, re) => xs.some((p) => re.test(p.t));
    if (DECISIVAS.some((d) => ps.some((p) => p.t === d) !== bs.some((p) => p.t === d))) return null;
    if (OPOSTAS.some(([x, y]) => (tem(ps, x) && tem(bs, y)) || (tem(ps, y) && tem(bs, x)))) return null;

    const usadas = new Map(); // índice no banco → nota
    let achou = 0;
    let erros = 0;
    let abreviou = false; // marca abreviada pode ser outra marca ("Vita" e "Vitarella"): melhor perguntar
    const faltou = new Set();
    ps.forEach((p, i) => {
      let nota = 0;
      let onde = -1;
      bs.forEach((b, j) => {
        const n = mesmaPalavra(p.t, b.t, i === 0 || j === 0);
        if (n > nota && !(usadas.get(j) >= n)) [nota, onde] = [n, j];
      });
      if (!nota) {
        // número solto pode ser a medida sem a unidade ("café kimimo 250")
        if (/^\d/.test(p.t) && banco.brutos.includes(Number(p.t))) return;
        if (!NEUTRAS.has(p.t)) faltou.add(i);
        return;
      }
      usadas.set(onde, nota);
      if (!NEUTRAS.has(p.t)) achou++;
      if (nota === 0.8 && !NEUTRAS.has(bs[onde].t) && (i > 0 || ps.length < 2)) abreviou = true;
      erros += 1 - nota;
    });
    lista.ou.forEach(([x, y]) => faltou.has(x) !== faltou.has(y) && (faltou.delete(x), faltou.delete(y)));
    if (faltou.size || !achou) return null;
    // "aurora ou seara": achar uma das duas basta
    banco.ou.forEach(([x, y]) => {
      if (usadas.has(x) && !usadas.has(y)) usadas.set(y, 1);
      else if (usadas.has(y) && !usadas.has(x)) usadas.set(x, 1);
    });

    const sobra = bs.map((b, j) => j).filter((j) => !usadas.has(j) && !NEUTRAS.has(bs[j].t));
    const ultima = Math.max(...[...usadas.keys()].filter((j) => !NEUTRAS.has(bs[j].t)));
    // a marca costuma vir no fim: palavra a mais depois da última achada é algo que a lista não disse
    let duvida = abreviou || sobra.some((j) => j > ultima);
    if (!usadas.has(0) && bs.length) {
      const primeira = Math.min(...usadas.keys());
      if (bs[primeira].ligada) return null; // "Tomate" não é "Molho de Tomate"
      // "Toddynho 200ml" é o "Achocolatado Toddynho 200ml", mas só a medida igual dá certeza
      if (medida !== 1 || lista.porKg || !(lista.medidas.massa.length || lista.medidas.volume.length || lista.medidas.conta.length)) duvida = true;
    }
    return { duvida, medida, sobra: sobra.length, resto: bs.length - usadas.size, erros };
  }

  const melhor = (a, b) => a.sobra - b.sobra || b.medida - a.medida || a.erros - b.erros || a.resto - b.resto;

  const lidos = new Map(); // nome do banco → ler(nome)
  function lerProduto(nome) {
    if (!lidos.has(nome)) lidos.set(nome, ler(nome));
    return lidos.get(nome);
  }

  /** Tira o traço que sobrou no fim do nome ("Arroz Pop 1kg —"). */
  const limparNome = (nome) => String(nome || "").replace(/[\s\-–—:=|]+$/, "").trim();

  /**
   * Procura a linha da lista no banco → { produto, opcoes }.
   * produto: o certo, ou null. opcoes: quando há mais de uma possibilidade (ou a lista não diz a marca),
   * os produtos que podem ser, do mais provável para o menos.
   */
  function achar(nome, produtos) {
    const lista = ler(nome);
    const nada = { produto: null, opcoes: [] };
    if (!lista.palavras.length) return nada;
    const grupos = new Map(); // o mesmo nome cadastrado mais de uma vez conta como um produto só
    for (const p of produtos) {
      const r = comparar(lista, lerProduto(p.nome));
      if (r) grupos.set(norm(limparNome(p.nome)), { ...r, produto: p });
    }
    const todos = [...grupos.values()].sort((a, b) => a.duvida - b.duvida || melhor(a, b));
    if (!todos.length) return nada;
    const certos = todos.filter((c) => !c.duvida);
    const opcoes = todos.map((c) => c.produto);
    if (!certos.length) return { produto: null, opcoes };
    const [um, dois] = certos;
    if (dois && melhor(um, dois) === 0) return { produto: null, opcoes };
    // o escolhido só bate "mais ou menos" na medida e existe outro com a medida exata
    if (um.medida < 0.5 && todos.some((c) => c.medida === 1)) return { produto: null, opcoes };
    return { produto: um.produto, opcoes: [] };
  }

  const match = (nome, produtos) => achar(nome, produtos).produto;

  OC.lista = { parse, achar, match, similaridade, limparNome };
})();
