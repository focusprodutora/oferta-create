/*
 * Oferta Create — cache das imagens do Supabase Storage no navegador.
 *
 * Por que: o plano gratuito do Supabase tem limite de tráfego (egress). Cada
 * arquivo dos buckets "produtos" e "templates" tem nome único (UUID) e nunca é
 * sobrescrito, então dá para guardar a cópia local para sempre: cada imagem é
 * baixada do Supabase uma única vez por navegador.
 *
 * Só intercepta imagens públicas do Storage. HTML, JS, CSS e as chamadas do
 * banco/login passam direto, sem cache (nada de versão velha do app).
 */
const CACHE = "oc-imagens-v1";
const STORAGE_RE = /\/storage\/v1\/object\/public\/(produtos|templates)\//;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith("oc-imagens-") && k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || !STORAGE_RE.test(req.url)) return;
  event.respondWith(fromCache(req.url));
});

async function fromCache(url) {
  const key = url.split("?")[0];
  let cache = null;
  try {
    cache = await caches.open(CACHE);
    const hit = await cache.match(key);
    if (hit) return hit;
  } catch (_) {
    /* cache bloqueado ou disco cheio: segue pela rede */
  }
  // Sempre em modo CORS: a resposta serve tanto para <img> quanto para o canvas da arte.
  const res = await fetch(key, { mode: "cors", credentials: "omit" });
  if (res.ok && cache) cache.put(key, res.clone()).catch(() => {});
  return res;
}

// O app avisa quando um arquivo é excluído, para liberar espaço.
self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "oc-esquecer" && Array.isArray(data.urls)) {
    event.waitUntil(caches.open(CACHE).then((c) => Promise.all(data.urls.map((u) => c.delete(String(u).split("?")[0])))));
  }
});
