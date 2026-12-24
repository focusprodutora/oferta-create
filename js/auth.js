/* Cliente Supabase + login da equipe (e-mail e senha). */
(function () {
  const OC = (window.OC = window.OC || {});

  function createClient() {
    if (OC.config.problem) return null;
    if (window.__ocSupabaseLibMissing || !window.supabase) return null;
    return window.supabase.createClient(OC.config.url, OC.config.key, {
      auth: { persistSession: true, autoRefreshToken: true },
    });
  }

  OC.db = createClient();

  async function getSession() {
    if (!OC.db) return null;
    const { data, error } = await OC.db.auth.getSession();
    if (error) throw error;
    return data.session;
  }

  async function login(email, password) {
    const { data, error } = await OC.db.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data.session;
  }

  async function logout() {
    if (!OC.db) return;
    // "local": sai só deste navegador. O padrão ("global") derrubaria todos que usam o mesmo login.
    const { error } = await OC.db.auth.signOut({ scope: "local" });
    if (error) throw error;
  }

  function onChange(callback) {
    if (!OC.db) return;
    OC.db.auth.onAuthStateChange((_event, session) => callback(session));
  }

  OC.auth = { getSession, login, logout, onChange };
})();
