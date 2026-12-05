/* ============================================================
   GESTÃO DE PARCEIROS — Cliente Supabase Auth (Chave Pública)
   ============================================================ */
(function (global) {
  'use strict';

  var SUPABASE_URL =
    (global.ADMIN_CONFIG && global.ADMIN_CONFIG.SUPABASE_URL) ||
    'https://dsiyqphktrpjohzpixyx.supabase.co';
  var SUPABASE_ANON_KEY =
    (global.ADMIN_CONFIG && global.ADMIN_CONFIG.SUPABASE_ANON_KEY) ||
    'sb_publishable_KoLJpHHpQj7aQA5HUw3Zzg_fR64b77F';

  var clientInstance = null;

  function getClient() {
    if (clientInstance) return clientInstance;
    if (!global.supabase || typeof global.supabase.createClient !== 'function') {
      return null;
    }
    clientInstance = global.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        storageKey: 'sb-bdc2027-partner-auth-token',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    });
    return clientInstance;
  }

  function resetClientForTest() {
    clientInstance = null;
  }

  global.GPAuth = {
    SUPABASE_URL: SUPABASE_URL,
    SUPABASE_ANON_KEY: SUPABASE_ANON_KEY,
    getClient: getClient,
    resetClientForTest: resetClientForTest
  };
})(typeof window !== 'undefined' ? window : globalThis);
