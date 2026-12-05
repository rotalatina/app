/* ============================================================
   PAINEL ADMINISTRATIVO — Navegação Global Compartilhada v2.2
   Drawer Mobile e Abas Expansíveis em Acordeão (OS Nº 27)
   Rota Latina / Bachatas do Caribe 2027
   ============================================================ */
(function (global) {
  'use strict';

  var AdminNav = {
    init: function () {
      var sidebar = document.getElementById('admin-sidebar') || document.querySelector('.admin-sidebar');
      var backdrop = document.getElementById('admin-drawer-backdrop');
      var toggleBtn = document.getElementById('btn-drawer-toggle');
      var closeBtn = document.getElementById('btn-drawer-close');

      function openDrawer() {
        if (sidebar) sidebar.classList.add('drawer-open');
        if (backdrop) backdrop.classList.add('active');
        document.body.style.overflow = 'hidden';
      }

      function closeDrawer() {
        if (sidebar) sidebar.classList.remove('drawer-open');
        if (backdrop) backdrop.classList.remove('active');
        document.body.style.overflow = '';
      }

      if (toggleBtn) toggleBtn.addEventListener('click', openDrawer);
      if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
      if (backdrop) backdrop.addEventListener('click', closeDrawer);

      // Fecha drawer com tecla Escape
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') closeDrawer();
      });

      // Acordeão de Abas com Subabas no Mobile
      document.querySelectorAll('.nav-accordion-item').forEach(function (accItem) {
        var toggle = accItem.querySelector('.nav-accordion-toggle');
        var mainTab = accItem.querySelector('.nav-tab');

        if (toggle) {
          toggle.addEventListener('click', function (e) {
            e.stopPropagation();
            accItem.classList.toggle('is-open');
          });
        }

        // Subabas dentro do acordeão
        accItem.querySelectorAll('.nav-subtab').forEach(function (subBtn) {
          subBtn.addEventListener('click', function (e) {
            e.stopPropagation();

            // Ativa visualmente a subaba no drawer
            accItem.querySelectorAll('.nav-subtab').forEach(function (b) { b.classList.remove('active'); });
            subBtn.classList.add('active');

            // 1. Ativa a aba pai principal se não estiver ativa
            if (mainTab && !mainTab.classList.contains('active')) {
              mainTab.click();
            }

            // 2. Dispara a subaba correspondente no conteúdo
            var targetId = subBtn.getAttribute('data-subtab-target');
            if (targetId) {
              var btnEl = document.getElementById(targetId);
              if (btnEl) btnEl.click();
            }

            var partnerSub = subBtn.getAttribute('data-partner-subtab');
            if (partnerSub) {
              var pBtn = document.querySelector('.partners-subtab-btn[data-subtab="' + partnerSub + '"]');
              if (pBtn) pBtn.click();
            }

            // No mobile fecha o drawer após a seleção
            if (window.innerWidth <= 900) {
              closeDrawer();
            }
          });
        });
      });

      // Fecha drawer ao clicar em aba sem subabas (ex.: Status & Contrato)
      document.querySelectorAll('.sidebar-nav > .nav-tab').forEach(function (tab) {
        tab.addEventListener('click', function () {
          if (window.innerWidth <= 900) {
            closeDrawer();
          }
        });
      });
    }
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', AdminNav.init);
    } else {
      AdminNav.init();
    }
  }

  global.AdminNav = AdminNav;
})(typeof window !== 'undefined' ? window : globalThis);
