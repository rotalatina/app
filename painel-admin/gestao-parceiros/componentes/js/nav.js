/* ============================================================
   GESTÃO DE PARCEIROS — Navegação Compartilhada (Logo + Menu Mobile)
   ============================================================ */
(function (global) {
  'use strict';

  function initHeader() {
    var root = document.getElementById('gp-header-root');
    if (!root) return;

    var active = root.getAttribute('data-active') || 'criar-conta';
    var mode = root.getAttribute('data-mode') || 'public';
    var homeHref = root.getAttribute('data-home-href') || '../criar-conta/index.html';
    var basePrefix = root.getAttribute('data-base-prefix') || '';
    var logoSrc = root.getAttribute('data-logo-src') || '../../../img-videos/logos/logo-rota-latina-emblema.png';

    var navHtml = '';
    if (mode === 'portal') {
      navHtml =
        '<button type="button" class="gp-menu-toggle" id="gp-menu-toggle" aria-expanded="false" aria-controls="gp-portal-nav" aria-label="Abrir menu">☰</button>' +
        '<nav class="gp-nav gp-portal-nav" id="gp-portal-nav" aria-label="Navegação do portal de parceiros">' +
          '<a class="gp-nav-link' + (active === 'dashboard' ? ' is-active' : '') + '" href="' + basePrefix + 'index.html">Dashboard</a>' +
          '<a class="gp-nav-link' + (active === 'estabelecimentos' ? ' is-active' : '') + '" href="' + basePrefix + 'index.html#meus-estabelecimentos">Estabelecimentos</a>' +
          '<a class="gp-nav-link' + (active === 'mensagens' ? ' is-active' : '') + '" href="' + basePrefix + 'index.html#caixa-entrada">Caixa de Entrada <span id="nav-inbox-badge" class="gp-nav-badge" style="display:none;background:#F59E0B;color:#0F172A;font-weight:700;font-size:0.75rem;padding:2px 6px;border-radius:10px;margin-left:4px;">0</span></a>' +
          '<a class="gp-nav-link' + (active === 'lixeira' ? ' is-active' : '') + '" href="' + basePrefix + 'index.html#lixeira">Lixeira <span id="nav-trash-badge" class="gp-nav-badge" style="display:none;background:#EF4444;color:#FFFFFF;font-weight:700;font-size:0.75rem;padding:2px 6px;border-radius:10px;margin-left:4px;">0</span></a>' +
          '<a class="gp-nav-link' + (active === 'minha-conta' ? ' is-active' : '') + '" href="' + basePrefix + 'minha-conta/index.html">Minha Conta</a>' +
          '<button type="button" class="gp-btn gp-btn-ghost gp-nav-logout" id="gp-nav-logout">Sair</button>' +
        '</nav>';
    } else {
      navHtml = '';
    }

    root.innerHTML =
      '<header class="gp-header">' +
        '<div class="gp-header-inner">' +
          '<a class="gp-brand" href="' + homeHref + '" aria-label="Gestão de Parceiros Rota Latina">' +
            '<img class="gp-brand-logo" src="' + logoSrc + '" alt="Rota Latina">' +
            '<span>' +
              '<span class="gp-brand-title">Gestão de Parceiros</span>' +
              '<span class="gp-brand-sub">Rota Latina • Bachatas do Caribe 2027</span>' +
            '</span>' +
          '</a>' +
          navHtml +
        '</div>' +
      '</header>';

    var toggleBtn = document.getElementById('gp-menu-toggle');
    var navEl = document.getElementById('gp-portal-nav');
    if (toggleBtn && navEl) {
      toggleBtn.addEventListener('click', function () {
        var open = navEl.classList.toggle('is-open');
        toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    }

    var logoutBtn = document.getElementById('gp-nav-logout');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async function () {
        logoutBtn.disabled = true;
        var client = global.GPAuth && global.GPAuth.getClient();
        if (client && client.auth && typeof client.auth.signOut === 'function') {
          try { await client.auth.signOut({ scope: 'local' }); } catch (_) {}
        }
        try {
          if (global.localStorage) {
            global.localStorage.removeItem('sb-bdc2027-partner-auth-token');
          }
          if (global.sessionStorage) {
            global.sessionStorage.clear();
          }
        } catch (_) {}
        if (global.GPAuth && typeof global.GPAuth.resetClientForTest === 'function') {
          global.GPAuth.resetClientForTest();
        }
        var loginHref = root.getAttribute('data-login-href') || (basePrefix ? '../../criar-conta/index.html' : '../criar-conta/index.html');
        global.location.replace(loginHref);
      });
    }
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initHeader);
    } else {
      initHeader();
    }
  }

  global.GPNav = { initHeader: initHeader };
})(typeof window !== 'undefined' ? window : globalThis);
