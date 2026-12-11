/*
 * Lê o config.local.js (window.OFERTA_CREATE_CONFIG) e diz se está utilizável.
 * Nunca lança erro: a página sempre carrega e mostra um aviso se faltar algo.
 */
(function () {
  const OC = (window.OC = window.OC || {});
  const raw = window.OFERTA_CREATE_CONFIG;

  // Aceita a URL com caminho extra (ex.: ".../rest/v1/") e usa só a origem.
  let url = raw && typeof raw.SUPABASE_URL === "string" ? raw.SUPABASE_URL.trim() : "";
  try {
    if (url) url = new URL(url).origin;
  } catch (_) {
    /* URL inválida: tratada abaixo como "invalid-url" */
  }
  const key = raw && typeof raw.SUPABASE_ANON_KEY === "string" ? raw.SUPABASE_ANON_KEY.trim() : "";

  let problem = null;
  if (window.__ocConfigFileMissing || !raw) problem = "missing";
  else if (!url || !key) problem = "empty";
  else if (!/^https:\/\//i.test(url)) problem = "invalid-url";

  OC.config = { url, key, problem };
})();
