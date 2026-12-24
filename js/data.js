/*
 * Acesso ao Supabase: categorias, produtos e templates (tabelas + Storage).
 * Todas as funções lançam erro com mensagem em português quando algo falha.
 */
(function () {
  const OC = (window.OC = window.OC || {});

  const BUCKET_PRODUTOS = "produtos";
  const BUCKET_TEMPLATES = "templates";
  const ART_W = 1080;
  const ART_H = 1920;
  const MAX_PRODUCT_SIDE = 1000; // reduz PNGs muito grandes antes de enviar (a arte nunca usa mais que isso)
  const TEMPLATE_JPEG_QUALITY = 0.9;
  // Arquivos têm nome único e nunca mudam: o navegador e a CDN podem guardar por 1 ano.
  const CACHE_SECONDS = "31536000";

  function fail(prefix, error) {
    let msg = (error && error.message) || String(error);
    if (/failed to fetch|networkerror|load failed/i.test(msg)) msg = "sem conexão. Confira a internet e tente de novo.";
    else if (/jwt expired/i.test(msg)) msg = "o login expirou. Saia e entre de novo.";
    console.error(prefix, error);
    throw new Error(`${prefix}: ${msg}`);
  }

  function publicUrl(bucket, path) {
    if (!path) return "";
    return OC.db.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  }

  /** Avisa o cache de imagens (sw.js) que estes arquivos foram excluídos. */
  function forgetCached(urls) {
    const sw = navigator.serviceWorker && navigator.serviceWorker.controller;
    if (sw) sw.postMessage({ type: "oc-esquecer", urls });
  }

  function newPath(ext) {
    const id = (crypto.randomUUID && crypto.randomUUID()) || String(Date.now()) + Math.random().toString(16).slice(2);
    return `${id}.${ext}`;
  }

  /* ---------- Imagens locais ---------- */

  function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => resolve({ img, url });
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Não foi possível ler a imagem " + (file.name || "")));
      };
      img.src = url;
    });
  }

  /** Reduz o PNG se o maior lado passar de MAX_PRODUCT_SIDE (mantém transparência). */
  async function prepareProductPng(file) {
    if (file.type !== "image/png") throw new Error(`"${file.name}" não é PNG. Envie a imagem do produto em PNG.`);
    const { img, url } = await loadImageFromFile(file);
    try {
      const side = Math.max(img.naturalWidth, img.naturalHeight);
      if (side <= MAX_PRODUCT_SIDE) return file;
      const scale = MAX_PRODUCT_SIDE / side;
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((res) => canvas.toBlob(res, "image/png"));
      return blob || file;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /** Converte qualquer imagem (JPG, WebP, PNG…) em um File PNG. */
  async function toPngFile(blob, name) {
    const base = (name || "imagem").replace(/\.[^.]+$/, "") || "imagem";
    if (blob.type === "image/png") return new File([blob], `${base}.png`, { type: "image/png" });
    const { img, url } = await loadImageFromFile(blob);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext("2d").drawImage(img, 0, 0);
      const png = await new Promise((res) => canvas.toBlob(res, "image/png"));
      if (!png) throw new Error("Não foi possível converter a imagem para PNG.");
      return new File([png], `${base}.png`, { type: "image/png" });
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /**
   * Baixa uma imagem a partir do link e devolve um File PNG.
   * Só funciona se o site permitir (CORS); senão lança erro explicando a alternativa.
   */
  async function fetchImageFromUrl(rawUrl) {
    let url;
    try {
      url = new URL(String(rawUrl).trim());
      if (!/^https?:$/.test(url.protocol)) throw new Error();
    } catch (_) {
      throw new Error("Link inválido. Cole o endereço completo da imagem (começando com http).");
    }
    let response;
    try {
      response = await fetch(url.href, { mode: "cors", credentials: "omit" });
    } catch (_) {
      throw new Error(
        "Este site não permite baixar a imagem pelo link. No navegador, clique com o botão direito na imagem → “Copiar imagem” e cole aqui com Ctrl+V."
      );
    }
    if (!response.ok) throw new Error(`O link respondeu com erro ${response.status}. Confira se ele abre a imagem.`);
    const blob = await response.blob();
    if (!blob.type.startsWith("image/")) {
      throw new Error("O link não aponta direto para uma imagem. No Google Imagens, abra a imagem e use “Copiar endereço da imagem”.");
    }
    let name = url.pathname.split("/").pop() || "";
    try {
      name = decodeURIComponent(name);
    } catch (_) {
      /* link com "%" solto: usa como está */
    }
    if (!/[a-z]/i.test(name.replace(/\.[^.]+$/, ""))) name = "produto";
    return toPngFile(blob, name);
  }

  /**
   * Deixa o template leve antes de enviar: reduz para 1080×1920 (o tamanho da arte)
   * e salva em JPG de alta qualidade. Só troca se o resultado ficar menor que o original.
   */
  async function prepareTemplateImage(file) {
    const { img, url } = await loadImageFromFile(file);
    try {
      const w = Math.min(img.naturalWidth, ART_W);
      const h = Math.round((img.naturalHeight * w) / img.naturalWidth);
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff"; // fundo branco caso o PNG tenha transparência
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      const jpg = await new Promise((res) => canvas.toBlob(res, "image/jpeg", TEMPLATE_JPEG_QUALITY));
      return jpg && jpg.size < file.size ? jpg : file;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /** Confere se o fundo é vertical 9:16. Retorna {width, height}. */
  async function checkTemplateImage(file) {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      throw new Error("O template precisa ser PNG, JPG ou WebP.");
    }
    if (file.size > 10 * 1024 * 1024) throw new Error("O template passa de 10 MB.");
    const { img, url } = await loadImageFromFile(file);
    URL.revokeObjectURL(url);
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (Math.abs(w / h - ART_W / ART_H) > 0.01) {
      throw new Error(`O template precisa ser vertical 9:16 (ideal 1080×1920). Esta imagem tem ${w}×${h}.`);
    }
    return { width: w, height: h };
  }

  /* ---------- Categorias ---------- */

  async function listCategorias() {
    const { data, error } = await OC.db.from("categorias").select("id, nome").order("nome");
    if (error) fail("Erro ao carregar categorias", error);
    return data;
  }

  async function createCategoria(nome) {
    const clean = nome.trim();
    if (!clean) throw new Error("Digite o nome da categoria.");
    const { data, error } = await OC.db.from("categorias").insert({ nome: clean }).select("id, nome").single();
    if (error) {
      if (error.code === "23505") throw new Error(`A categoria "${clean}" já existe.`);
      fail("Erro ao criar categoria", error);
    }
    return data;
  }

  /* ---------- Produtos ---------- */

  async function listProdutos() {
    // o Supabase devolve no máximo 1000 linhas por vez: busca em páginas até completar
    const PAGINA = 1000;
    const todos = [];
    for (;;) {
      const { data, error, count } = await OC.db
        .from("produtos")
        .select("id, nome, categoria_id, imagem_path, created_at", { count: "exact" })
        .order("nome")
        .order("id")
        .range(todos.length, todos.length + PAGINA - 1);
      if (error) fail("Erro ao carregar produtos", error);
      todos.push(...data);
      if (!data.length || todos.length >= count) break;
    }
    return todos.map((p) => ({ ...p, imagem_url: publicUrl(BUCKET_PRODUTOS, p.imagem_path) }));
  }

  async function createProduto({ nome, categoriaId, file }) {
    const clean = (nome || "").trim();
    if (!clean) throw new Error("Digite o nome do produto.");
    const body = await prepareProductPng(file);
    const path = newPath("png");
    const up = await OC.db.storage.from(BUCKET_PRODUTOS).upload(path, body, { contentType: "image/png", cacheControl: CACHE_SECONDS });
    if (up.error) fail(`Erro ao enviar a imagem de "${clean}"`, up.error);

    const { data, error } = await OC.db
      .from("produtos")
      .insert({ nome: clean, categoria_id: categoriaId || null, imagem_path: path })
      .select("id, nome, categoria_id, imagem_path, created_at")
      .single();
    if (error) {
      await OC.db.storage.from(BUCKET_PRODUTOS).remove([path]); // não deixa arquivo órfão
      fail(`Erro ao salvar "${clean}"`, error);
    }
    return { ...data, imagem_url: publicUrl(BUCKET_PRODUTOS, data.imagem_path) };
  }

  async function updateProduto(id, { nome, categoriaId }) {
    const clean = (nome || "").trim();
    if (!clean) throw new Error("Digite o nome do produto.");
    const { error } = await OC.db.from("produtos").update({ nome: clean, categoria_id: categoriaId || null }).eq("id", id);
    if (error) fail("Erro ao atualizar o produto", error);
  }

  async function deleteProduto(produto) {
    const { error } = await OC.db.from("produtos").delete().eq("id", produto.id);
    if (error) fail("Erro ao excluir o produto", error);
    await OC.db.storage.from(BUCKET_PRODUTOS).remove([produto.imagem_path]);
    forgetCached([publicUrl(BUCKET_PRODUTOS, produto.imagem_path)]);
  }

  /* ---------- Templates ---------- */

  async function listTemplates() {
    const { data, error } = await OC.db
      .from("templates")
      .select("id, nome, imagem_path, layout, created_at")
      .order("created_at", { ascending: false });
    if (error) fail("Erro ao carregar templates", error);
    return data.map((t) => ({ ...t, imagem_url: publicUrl(BUCKET_TEMPLATES, t.imagem_path) }));
  }

  async function getTemplate(id) {
    const { data, error } = await OC.db
      .from("templates")
      .select("id, nome, imagem_path, layout, created_at")
      .eq("id", id)
      .maybeSingle();
    if (error) fail("Erro ao carregar o template", error);
    return data && { ...data, imagem_url: publicUrl(BUCKET_TEMPLATES, data.imagem_path) };
  }

  async function createTemplate({ nome, file, layout }) {
    const clean = (nome || "").trim();
    if (!clean) throw new Error("Dê um nome ao template.");
    const body = await prepareTemplateImage(file);
    const ext = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }[body.type] || "png";
    const path = newPath(ext);
    const up = await OC.db.storage
      .from(BUCKET_TEMPLATES)
      .upload(path, body, { contentType: body.type, cacheControl: CACHE_SECONDS });
    if (up.error) fail("Erro ao enviar o template", up.error);

    const { data, error } = await OC.db
      .from("templates")
      .insert({ nome: clean, imagem_path: path, layout })
      .select("id")
      .single();
    if (error) {
      await OC.db.storage.from(BUCKET_TEMPLATES).remove([path]);
      fail("Erro ao salvar o template", error);
    }
    return data.id;
  }

  async function updateTemplate(id, { nome, layout }) {
    const clean = (nome || "").trim();
    if (!clean) throw new Error("Dê um nome ao template.");
    const { error } = await OC.db.from("templates").update({ nome: clean, layout }).eq("id", id);
    if (error) fail("Erro ao atualizar o template", error);
  }

  async function deleteTemplate(template) {
    const { error } = await OC.db.from("templates").delete().eq("id", template.id);
    if (error) fail("Erro ao excluir o template", error);
    await OC.db.storage.from(BUCKET_TEMPLATES).remove([template.imagem_path]);
    forgetCached([publicUrl(BUCKET_TEMPLATES, template.imagem_path)]);
  }

  OC.data = {
    ART_W,
    ART_H,
    loadImageFromFile,
    toPngFile,
    fetchImageFromUrl,
    checkTemplateImage,
    prepareTemplateImage,
    listCategorias,
    createCategoria,
    listProdutos,
    createProduto,
    updateProduto,
    deleteProduto,
    listTemplates,
    getTemplate,
    createTemplate,
    updateTemplate,
    deleteTemplate,
  };
})();
