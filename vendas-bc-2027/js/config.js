/* Configuração de acesso ao catálogo (somente leitura pública).
   Chave publishable: pública por desenho, protegida pelas políticas RLS do projeto.
   Nunca colocar aqui a chave secret (sb_secret_) nem service_role. */
window.SUPABASE_URL = 'https://dsiyqphktrpjohzpixyx.supabase.co';
window.SUPABASE_ANON_KEY = 'sb_publishable_KoLJpHHpQj7aQA5HUw3Zzg_fR64b77F';

/* Resolução global de caminhos de mídia central (img-videos) */
window.MEDIA_BASE = (function () {
  var s = (document.currentScript && document.currentScript.src) || '';
  try { return new URL('../../img-videos/', s).href; } catch (e) { return '../img-videos/'; }
})();
window.mid = function (p) {
  var src = String(p == null ? '' : p);
  if (/^(https?:)?\/\//i.test(src) || /^(data|blob):/i.test(src)) return src;
  if (src.charAt(0) === '/') return src;
  return window.MEDIA_BASE + encodeURI(src);
};

