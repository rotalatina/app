/* ============================================================
   CORREÇÃO DE NAVEGAÇÃO E MÍDIA GLOBAL — vendas-bc-2027
   ------------------------------------------------------------
   1) O nav-global.js institucional gera o cabeçalho e o drawer com
      caminhos relativos à RAIZ do site (home.html, bc.html,
      galeria-bc.html, bc.html#depoimentos). Carregado de dentro da
      pasta vendas-bc-2027/, esses mesmos caminhos apontariam para
      vendas-bc-2027/bc.html etc. — que não existem (404).

   2) A logo injetada usa "./img-videos/logos/...", relativo à página.
      De dentro de vendas-bc-2027/ isso cairia em uma cópia local de
      imagens. Este arquivo aponta a logo para a pasta central
      img-videos, na raiz do projeto.

   3) O fallback onerror do nav-global.js aponta para "./img/logo.png",
      que não existe em nenhum nível. É removido junto com a correção.

   Este arquivo reescreve APENAS os links e imagens da navegação
   global injetada (cabeçalho, drawer e rodapé) e corrige o handler
   de "Bachatas do Caribe", que fazia window.location.href = 'bc.html'
   relativo à pasta atual.

   Não altera o visual do cabeçalho nem do drawer.
   ============================================================ */
(function () {
  'use strict';

  var FLAG = 'data-navfix';

  /* --- URL absoluta da raiz do site, derivada do próprio nav-global.js ---
     Usar a URL do script como referência evita qualquer contagem de
     níveis de pasta: funciona igual em http://, em subpasta e em
     file:// (abrir o HTML direto pelo Explorer). */
  function siteRootUrl() {
    var tag = document.querySelector('script[src*="nav-global.js"]');
    if (!tag || !tag.src) return null;
    try {
      return new URL('.', new URL(tag.src, window.location.href));
    } catch (e) {
      return null;
    }
  }

  /* --- Caminho relativo de um arquivo da raiz até a página atual --- */
  function toRoot(target) {
    var root = siteRootUrl();
    if (!root) return target;
    try {
      var rootPath = root.pathname;
      var pageDir = window.location.pathname.replace(/[^/]*$/, '');
      if (pageDir.indexOf(rootPath) !== 0) return target;
      var levels = pageDir.slice(rootPath.length).split('/').filter(Boolean).length;
      return '../'.repeat(levels) + target;
    } catch (e) {
      return target;
    }
  }

  /* --- URL absoluta de um arquivo dentro da pasta central img-videos --- */
  function toMedia(rel) {
    var root = siteRootUrl();
    if (!root) return rel;
    try {
      return new URL('img-videos/' + rel.replace(/^(\.\.\/)+/, '').replace(/^\.\//, ''), root).href;
    } catch (e) {
      return rel;
    }
  }

  /* ------------------------------------------------------------
     Patch de injeção: antes de o cabeçalho/rodapé entrarem no DOM,
     troca os caminhos de mídia que ainda são relativos à pasta local
     pela URL absoluta da pasta central, e remove o fallback onerror
     que aponta para um "./img/logo.png" inexistente.
     Sem isso o navegador dispara um 404 na URL antiga antes de a
     correção agir.
     ------------------------------------------------------------ */
  function patchInjection() {
    if (Element.prototype.__rlInjected) return;
    Element.prototype.__rlInjected = true;

    var original = Element.prototype.insertAdjacentHTML;
    Element.prototype.insertAdjacentHTML = function (position, html) {
      if (typeof html === 'string' && html.indexOf('img-videos') > -1) {
        html = html.replace(
          /(['"])\.\/img-videos\/([^'"]+)\1/g,
          function (_, q, file) { return q + toMedia(file) + q; }
        );
        /* Remove o fallback para "./img/logo.png" (inexistente). */
        html = html.replace(/\s+onerror="[^"]*"\s*/g, ' ');
      }
      return original.call(this, position, html);
    };
  }

  /* --- Reescreve as imagens da navegação global (logo do cabeçalho) ---
     Rede de segurança: se alguma imagem já tiver sido injetada antes
     do patch, seu src é corrigido aqui. */
  function fixImages() {
    var scope = document.querySelectorAll(
      '.capsule-header-wrapper img[src], .drawer-overlay img[src], .site-global-footer img[src]'
    );

    Array.prototype.forEach.call(scope, function (img) {
      if (img.hasAttribute(FLAG)) return;

      var src = img.getAttribute('src');
      if (!src) return;
      if (/^(data:|blob:)/i.test(src)) return;

      var m = src.match(/img-videos\/(.+)$/);
      if (!m) return;

      img.setAttribute('src', toMedia(m[1]));
      /* A imagem já vem da pasta central: o fallback local deixa de existir. */
      img.removeAttribute('onerror');
      img.setAttribute(FLAG, '1');
    });
  }

  /* --- Reescreve os links da navegação global --- */
  function fixLinks() {
    var scope = document.querySelectorAll(
      '.capsule-header-wrapper a[href], .drawer-overlay a[href], .site-global-footer a[href]'
    );

    Array.prototype.forEach.call(scope, function (a) {
      /* Cada link é resolvido uma única vez: reescrever o mesmo link
         várias vezes acumularia "../" indevidamente. */
      if (a.hasAttribute(FLAG)) return;

      var href = a.getAttribute('href');
      if (!href) return;
      if (/^(https?:|mailto:|tel:|javascript:|#)/i.test(href)) return;
      /* Já aponta para a própria aplicação de vendas: o nav-global.js
         calcula esse caminho corretamente. Mantém como está. */
      if (href.indexOf('vendas-bc-2027') > -1) return;

      a.setAttribute('href', toRoot(href));
      a.setAttribute(FLAG, '1');
    });
  }

  /* --- Handler do menu "Bachatas do Caribe" (desktop e drawer) --- */
  function fixGoToBcHero() {
    window.goToBcHero = function (e) {
      if (e) e.preventDefault();
      var currentPath = window.location.pathname.split('?')[0].split('#')[0];
      var isAlreadyOnBc = /(?:^|\/)bc\.html$/i.test(currentPath);
      if (isAlreadyOnBc) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        if (history.pushState) history.pushState(null, null, 'bc.html');
      } else {
        window.location.href = toRoot('bc.html');
      }
      var dd = document.querySelector('.nav-dropdown-wrapper');
      if (dd) dd.classList.remove('is-open');
    };
  }

  function apply() {
    fixLinks();
    fixImages();
    fixGoToBcHero();
  }

  /* O patch de injeção precisa estar ativo ANTES do nav-global.js
     injetar o cabeçalho: por isso este script vem antes dele. */
  patchInjection();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', apply);
  } else {
    apply();
  }
  window.setTimeout(apply, 50);
  window.setTimeout(apply, 200);
  window.setTimeout(apply, 500);

  /* O cabeçalho é injetado pelo nav-global.js; vigia para reaplicar. */
  if (window.MutationObserver) {
    var observer = new MutationObserver(function () { apply(); });
    observer.observe(document.body, { childList: true, subtree: true });
    window.setTimeout(function () { observer.disconnect(); }, 3000);
  }
})();
