/* ============================================================
   APP — Bachatas do Caribe 2027
   ------------------------------------------------------------
   Mantém o helper de mídia (mid / MEDIA_BASE) que resolve a pasta
   central img-videos na raiz do projeto e aplica encodeURI — nomes
   de arquivo com acento ou espaço funcionam sem tratamento extra.
   ============================================================ */

/* Biblioteca central de midia: <raiz do projeto>/img-videos.
   Calculada a partir da localizacao deste script (vendas-bc-2027/js/app.js)
   para funcionar em qualquer pagina ou subpagina da aplicacao. */
var MEDIA_BASE = window.MEDIA_BASE || (function () {
  var s = (document.currentScript && document.currentScript.src) || '';
  try { return new URL('../../img-videos/', s).href; } catch (e) { return '../img-videos/'; }
})();
function mid(p) {
  var src = String(p == null ? '' : p);
  if (/^(https?:)?\/\//i.test(src) || /^(data|blob):/i.test(src)) return src;
  if (src.charAt(0) === '/') return src;
  return MEDIA_BASE + encodeURI(src);
}
window.MEDIA_BASE = MEDIA_BASE;
window.mid = mid;

function brl(n) { return 'R$ ' + Number(n || 0).toLocaleString('pt-BR'); }

/* ---------------------------------------------------------
   PAGINA 2 — selecao de pacote (marcador de posicao).
   A montagem completa do pacote e o checkout ficam na etapa
   seguinte; aqui existe apenas o esqueleto honesto.
   --------------------------------------------------------- */
function pacotes() {
  var c = window.Catalog;
  var dados = c && c.dados ? c.dados : null;

  var lista;
  if (!dados) {
    lista = '<div class="empty-state"><h3>Catálogo indisponível</h3><p>Não foi possível carregar os formatos agora. Tente novamente em instantes.</p></div>';
  } else {
    lista = dados.formatos.map(function (f) {
      var link = c.linkPagina2(f.codigo);
      return '<div class="card' + (f.destaque ? ' is-destaque' : '') + '">' +
        (f.badge ? '<span class="badge">' + f.badge + '</span>' : '') +
        '<h3>' + f.nome + '</h3>' +
        '<p class="card-tagline">' + (f.tagline || '') + '</p>' +
        '<div class="price">' + c.preco(f) + '<span class="price-unit"> /pessoa</span></div>' +
        '<a class="btn btn-gold" href="' + link + '">Escolher ' + f.nome + '</a>' +
        '</div>';
    }).join('');
  }

  return '<section class="section"><div class="container">' +
    '<span class="eyebrow">Página 2</span>' +
    '<h1 class="section-title">Escolha e monte seu pacote</h1>' +
    '<p class="lead">Selecione hospedagem, transporte, refeições e adicionais, confira a composição e finalize.</p>' +
    '<div class="grid grid-2">' + lista + '</div>' +
    '<p class="note"><a href="./index.html">← Voltar para a apresentação da experiência</a></p>' +
    '</div></section>';
}

function pacote() {
  var c = window.Catalog;
  var code = new URLSearchParams(location.search).get('pacote') || new URLSearchParams(location.search).get('code');
  var f = c && c.dados ? c.formato(code) : null;

  if (!f) {
    return '<section class="section"><div class="container">' +
      '<h1>Formato não encontrado</h1>' +
      '<a class="btn btn-gold" href="./pacotes.html">Ver formatos</a>' +
      '</div></section>';
  }

  var itens = c.matriz().filter(function (l) {
    return l.colunas[f.codigo] && l.colunas[f.codigo].estado === 'incluso';
  }).map(function (l) {
    return '<li class="tick">✓ ' + l.item.rotulo + '</li>';
  }).join('');

  var avulsos = c.matriz().filter(function (l) {
    return l.colunas[f.codigo] && l.colunas[f.codigo].estado === 'opcional';
  }).map(function (l) {
    return '<li class="tick muted">+ ' + l.item.rotulo + ' <em>' + l.colunas[f.codigo].texto + '</em></li>';
  }).join('');

  return '<section class="section"><div class="container">' +
    '<a href="./pacotes.html" class="back-link">← Voltar</a>' +
    '<span class="eyebrow">' + (f.badge || 'Formato') + '</span>' +
    '<h1 class="section-title">' + f.nome + '</h1>' +
    '<p class="lead">' + (f.descricao || f.tagline || '') + '</p>' +
    '<div class="price price-lg">' + c.preco(f) + '<span class="price-unit"> /pessoa</span></div>' +
    '<div class="grid grid-2 detail-grid">' +
      '<div class="card"><h3>Incluído neste formato</h3><ul class="list">' + itens + '</ul></div>' +
      '<div class="card"><h3>Pode incluir</h3><ul class="list">' + (avulsos || '<li class="muted">Nada adicional</li>') + '</ul></div>' +
    '</div>' +
    '<div class="cta-row"><a class="btn btn-gold" href="' + c.linkPagina2(f.codigo) + '">Montar e finalizar</a></div>' +
    '</div></section>';
}

/* ---------------------------------------------------------
   Bootstrap
   --------------------------------------------------------- */
if (typeof history !== 'undefined' && 'scrollRestoration' in history) {
  history.scrollRestoration = 'manual';
}

function bootApp() {
  var page = document.body.dataset.page;
  var root = document.getElementById('app');
  if (!root) return;

  if (page === 'pacotes') {
    window.Catalog.carregar().then(function () { root.innerHTML = pacotes(); });
    return;
  }
  if (page === 'pacote') {
    window.Catalog.carregar().then(function () { root.innerHTML = pacote(); });
    return;
  }
  if (page === 'home' && window.Home && window.Home.render) {
    if (!root.hasChildNodes()) {
      window.Home.render(root);
    }
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootApp);
} else {
  bootApp();
}
