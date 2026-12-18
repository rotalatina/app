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

      document.addEventListener('click', function (e) {
        var closeTop = e.target.closest('[data-modal-close-cancel]');
        if (!closeTop) return;
        var cancel = document.getElementById(closeTop.getAttribute('data-modal-close-cancel'));
        if (cancel) cancel.click();
      });

      // X parado no canto do modal: a caixa não rola; só o conteúdo
      // dentro de .modal-scroll-content rola, sem arrastar o botão.
      function fixModalClose(closeBtn, box) {
        if (!closeBtn || !box || box.dataset.modalCloseFixed) return;
        box.dataset.modalCloseFixed = '1';
        closeBtn.classList.add('modal-close-top');
        var gap = window.getComputedStyle(box).rowGap;
        var scroll = document.createElement('div');
        scroll.className = 'modal-scroll-content';
        if (gap && gap !== 'normal') scroll.style.rowGap = gap;
        Array.prototype.slice.call(box.childNodes).forEach(function (node) {
          if (node !== closeBtn) scroll.appendChild(node);
        });
        box.classList.add('modal-box-fixed-close');
        box.appendChild(scroll);
        box.appendChild(closeBtn);
      }
      function fixModalCloses(root) {
        (root || document).querySelectorAll('.modal-close-top').forEach(function (btn) {
          fixModalClose(btn, btn.parentElement);
        });
        var security = document.getElementById('btn-admin-security-close');
        if (security) fixModalClose(security, security.closest('.admin-security-box'));
        document.querySelectorAll('.team-cost-modal-head [data-team-cost-modal-close]').forEach(function (btn) {
          fixModalClose(btn, btn.closest('form'));
        });
        var partner = document.querySelector('#modal-partner-account .modal-header [data-close-modal]');
        if (partner) fixModalClose(partner, partner.closest('.modal-dialog'));
      }
      fixModalCloses(document);
      if (window.MutationObserver) {
        new MutationObserver(function () { fixModalCloses(document); })
          .observe(document.body, { childList: true, subtree: true });
      }
      if (toggleBtn) toggleBtn.addEventListener('click', openDrawer);
      if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
      if (backdrop) backdrop.addEventListener('click', closeDrawer);

      // Fecha drawer com tecla Escape
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') closeDrawer();
      });

      // Acordeão do menu: setinha abre as subabas ali mesmo
      // (desktop e mobile). Clicar numa opção abre a aba pai e a
      // subaba certa no conteúdo, pelo botão real da tela.
      function setOpen(accItem, open) {
        accItem.classList.toggle('is-open', open);
        var t = accItem.querySelector('.nav-accordion-toggle');
        if (t) t.setAttribute('aria-expanded', open ? 'true' : 'false');
      }
      function syncSubtab(navBtn) {
        var accItem = navBtn.closest('.nav-accordion-item');
        if (!accItem) return;
        accItem.querySelectorAll('.nav-subtab').forEach(function (b) {
          b.classList.toggle('active', b === navBtn);
        });
      }
      document.querySelectorAll('.nav-accordion-item').forEach(function (accItem) {
        var toggle = accItem.querySelector('.nav-accordion-toggle');
        var mainTab = accItem.querySelector('.nav-tab');

        if (toggle) {
          toggle.addEventListener('click', function (e) {
            e.stopPropagation();
            setOpen(accItem, !accItem.classList.contains('is-open'));
          });
        }
        if (mainTab) {
          mainTab.addEventListener('click', function () {
            setOpen(accItem, true);
            if (window.innerWidth <= 900) closeDrawer();
          });
        }

        accItem.querySelectorAll('.nav-subtab').forEach(function (subBtn) {
          subBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            syncSubtab(subBtn);
            if (mainTab && !mainTab.classList.contains('active')) {
              mainTab.click();
            }
            var selector = subBtn.getAttribute('data-nav-target');
            if (selector) {
              var target = document.querySelector(selector);
              if (target) target.click();
            }
            if (window.innerWidth <= 900) closeDrawer();
          });
        });
      });

      // Subaba trocada dentro da tela reflete no menu.
      document.addEventListener('click', function (e) {
        var contentBtn = e.target.closest(
          '.subtab-btn, .partners-subtab-btn, .lodging-subtab-btn');
        if (!contentBtn || contentBtn.closest('.sidebar-nav')) return;
        document.querySelectorAll('.nav-subtab[data-nav-target]').forEach(function (navBtn) {
          var target = null;
          try { target = document.querySelector(navBtn.getAttribute('data-nav-target')); } catch (err) {}
          if (target === contentBtn) syncSubtab(navBtn);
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

  AdminNav.confirmAction = function (options) {
    options = options || {};
    return new Promise(function (resolve) {
      var modal = document.getElementById('admin-confirm-modal');
      var title = document.getElementById('admin-confirm-title');
      var desc = document.getElementById('admin-confirm-desc');
      var ok = document.getElementById('admin-confirm-ok');
      var cancel = document.getElementById('admin-confirm-cancel');
      if (!modal || !title || !desc || !ok || !cancel) {
        resolve(false);
        return;
      }
      var previousFocus = document.activeElement;
      var previousOverflow = document.body.style.overflow;
      title.textContent = options.title || 'Tem certeza?';
      desc.textContent = options.description || '';
      ok.textContent = options.confirmLabel || 'Sim, excluir';
      modal.hidden = false;
      document.body.style.overflow = 'hidden';

      function cleanup(value) {
        modal.hidden = true;
        document.body.style.overflow = previousOverflow;
        ok.removeEventListener('click', onOk);
        cancel.removeEventListener('click', onCancel);
        modal.removeEventListener('click', onBackdrop);
        document.removeEventListener('keydown', onKey, true);
        if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus();
        resolve(value);
      }
      function onOk() { cleanup(true); }
      function onCancel() { cleanup(false); }
      function onBackdrop(e) { if (e.target === modal) cleanup(false); }
      function onKey(e) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          cleanup(false);
        }
      }
      ok.addEventListener('click', onOk);
      cancel.addEventListener('click', onCancel);
      modal.addEventListener('click', onBackdrop);
      document.addEventListener('keydown', onKey, true);
      cancel.focus();
    });
  };

  global.AdminNav = AdminNav;
})(typeof window !== 'undefined' ? window : globalThis);
