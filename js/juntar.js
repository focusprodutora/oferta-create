/*
 * Juntar dois produtos num item só da arte (ex.: linguiça Aurora ou Seara, pelo mesmo preço).
 * No banco continua um cadastro para cada; o item da oferta guarda o segundo em
 *   item.par = { produtoId, imagemUrl, nome, antes, junto }
 * antes/junto: nome do item antes e depois de juntar, para "Separar" desfazer.
 * Usado em Criar oferta e em Várias ofertas. Quem desenha as duas fotos é o render.js.
 */
(function () {
  const OC = (window.OC = window.OC || {});
  const { escapeHtml: esc, normalize } = OC.ui;

  const LIGA = /\s(ou|e)\s|\s[+/]\s/i; // o nome já fala de dois produtos
  const UNIDADE = /^(kg|g|ml|l|lt|un|und|unid|unidade|pct|de|da|do|com|ou|e|\+|\/)$/;

  /**
   * "Linguiça Aurora kg" + "Linguiça Seara kg" → "Linguiça Aurora ou Seara kg":
   * o começo e o fim iguais aparecem uma vez só.
   */
  function nomes(nomeA, nomeB) {
    const a = OC.lista.limparNome(nomeA);
    const b = OC.lista.limparNome(nomeB);
    if (!a || !b) return a || b;
    const pa = a.split(/\s+/);
    const pb = b.split(/\s+/);
    const na = pa.map(normalize);
    const nb = pb.map(normalize);
    if (na.join(" ") === nb.join(" ")) return a;
    if (LIGA.test(a) && nb.every((p) => na.includes(p) || UNIDADE.test(p))) return a; // já cita os dois

    const menor = Math.min(pa.length, pb.length);
    let ini = 0;
    while (ini < menor && na[ini] === nb[ini]) ini++;
    let fim = 0;
    while (fim < menor - ini && na[na.length - 1 - fim] === nb[nb.length - 1 - fim]) fim++;
    const meioA = pa.slice(ini, pa.length - fim);
    const meioB = pb.slice(ini, pb.length - fim);
    const comeco = pa.slice(0, ini);
    // um é o outro com uma palavra a mais ("Coca-Cola 2L" e "Coca-Cola Zero 2L"): repete o começo
    const repete = meioA.length && meioB.length ? [] : comeco;
    return [...comeco, ...meioA, "ou", ...repete, ...meioB, ...pa.slice(pa.length - fim)].join(" ");
  }

  /** Refaz o nome do item a partir do nome de antes de juntar (item.nome) e do segundo produto. */
  function renomear(item) {
    item.par.antes = item.nome;
    item.nome = item.par.junto = nomes(item.nome, item.par.nome);
  }

  /** produto: o segundo. primeiro: o que já está no item (dá o nome se o campo estiver vazio). */
  function juntar(item, produto, primeiro) {
    if (item.par) separar(item);
    if (!item.nome.trim() && primeiro) item.nome = OC.lista.limparNome(primeiro.nome);
    item.par = { produtoId: produto.id, imagemUrl: produto.imagem_url, nome: OC.lista.limparNome(produto.nome) };
    renomear(item);
  }

  /** Devolve false se o nome foi editado à mão depois de juntar (aí ele fica como está). */
  function separar(item) {
    if (!item.par) return true;
    const original = item.nome === item.par.junto;
    if (original) item.nome = item.par.antes;
    item.par = null;
    return original;
  }

  /** Troca o primeiro produto (dentro de `mudar`) mantendo o segundo. */
  function trocarPrimeiro(item, mudar) {
    const automatico = item.par && item.nome === item.par.junto;
    if (automatico) item.nome = item.par.antes;
    mudar();
    if (automatico) renomear(item);
  }

  /** O banco pode ter mudado: atualiza as fotos; se um dos dois foi excluído, fica só o outro. */
  function conferir(item, produtos) {
    const acha = (id) => id && produtos.find((p) => p.id === id);
    if (item.par) {
      const segundo = acha(item.par.produtoId);
      if (segundo) item.par.imagemUrl = segundo.imagem_url;
      else separar(item);
    }
    if (!item.produtoId) return;
    const primeiro = acha(item.produtoId);
    if (primeiro) item.imagemUrl = primeiro.imagem_url;
    else if (item.par) {
      const { produtoId, imagemUrl, nome, junto } = item.par;
      if (item.nome === junto) item.nome = nome;
      Object.assign(item, { produtoId, imagemUrl, par: null });
    } else Object.assign(item, { produtoId: null, imagemUrl: "" });
  }

  /** <img> da miniatura do item: uma foto ou as duas lado a lado. */
  function miniatura(url, urlPar) {
    const img = (u) => `<img src="${esc(u)}" alt="" crossorigin="anonymous" loading="lazy" />`;
    return urlPar ? `<span class="mini-par">${img(url)}${img(urlPar)}</span>` : img(url);
  }

  /** O botão "Juntar" do item ou, se já está junto, com quem e o "Separar". */
  function botoes(item, texto = "+ Juntar") {
    if (item.par)
      return `<small class="muted" title="${esc(item.par.nome)}">Junto com ${esc(item.par.nome)}</small>
        <button class="link-duvida" type="button" data-separar>Separar</button>`;
    if (!item.produtoId || !item.imagemUrl) return "";
    return `<button class="link-duvida" type="button" data-juntar title="Juntar com outro produto, num preço só">${texto}</button>`;
  }

  /** O segundo produto já estava em outro lugar: pergunta se tira de lá. */
  function perguntarRepetido(item, outro, onde) {
    const precos = outro.preco && item.preco && outro.preco !== item.preco ? ` Os preços são diferentes: fica ${item.preco}, não ${outro.preco}.` : "";
    return OC.ui.confirmDialog(`“${item.par.nome}” também está ${onde}. Tirar de lá, já que agora ele está junto aqui?${precos}`, { confirmText: "Tirar de lá", cancelText: "Deixar nos dois" });
  }

  /** Abre a janela para escolher o segundo produto. */
  function escolher(item, { produtos, categorias }, onChoose) {
    OC.picker.open({ produtos, categorias, nome: item.nome.trim(), juntarCom: item.nome.trim() || "este produto", semId: item.produtoId, onChoose });
  }

  /** A linha da lista pede dois produtos? ("aurora ou seara") */
  const pedeDois = (nome) => /\sou\s|\s[+/]\s/i.test(nome);

  OC.juntar = { nomes, renomear, juntar, separar, trocarPrimeiro, conferir, miniatura, botoes, perguntarRepetido, escolher, pedeDois };
})();
