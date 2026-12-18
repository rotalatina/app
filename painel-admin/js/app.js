/* ============================================================
   PAINEL ADMINISTRATIVO — Lógica da Interface (UI Controller)
   Bachatas do Caribe 2027 (adm.rotalatina.com.br)
   ============================================================ */
(function () {
  'use strict';

  var currentEditingPackageId = null;
  var currentEditingServiceId = null;
  var packagePreviewObjectUrl = null;
  var NAV_STATE_KEY = 'painel-admin-navigation-v1';

  function saveNavigationState() {
    var activeTab = document.querySelector('.nav-tab.active');
    var activeSubtab = document.querySelector('.subtab-btn.active');
    try {
      sessionStorage.setItem(NAV_STATE_KEY, JSON.stringify({
        tab: activeTab ? activeTab.dataset.tab : 'tab-packages',
        subtab: activeSubtab ? activeSubtab.dataset.subtab : 'subtab-pkgs'
      }));
    } catch (err) { /* storage may be unavailable in restricted browser contexts */ }
  }

  function restoreNavigationState() {
    var saved;
    try { saved = JSON.parse(sessionStorage.getItem(NAV_STATE_KEY) || 'null'); } catch (err) { saved = null; }
    var tabButton = saved && document.querySelector('.nav-tab[data-tab="' + saved.tab + '"]');
    if (tabButton) tabButton.click();
    var subtabButton = saved && document.querySelector('.subtab-btn[data-subtab="' + saved.subtab + '"]');
    if (subtabButton) subtabButton.click();
  }

  /* Cabecalho unico da aba ativa: eyebrow = area, titulo =
     subaba quando existe. Sem repetir titulo dentro do conteudo.
     So texto/aria/document.title; navegacao, sino, status e
     drawer nao mudam. */
  var ADMIN_HEADER_AREAS = {
    'tab-packages': 'Gestão de Pacotes',
    'tab-status': 'Painel admin',
    'tab-partners': 'Gestão de Parceiros',
    'tab-lodging': 'Central de Hospedagens',
    'tab-customers': 'Clientes',
    'tab-listing': 'Listagem',
    'tab-finance': 'Financeiro',
    'tab-simulator': 'Simulador',
    'tab-team': 'Equipe',
    'tab-communications': 'Painel admin'
  };
  var ADMIN_HEADER_TITLES = {
    'tab-status': 'Status & Contrato',
    'tab-communications': 'Comunicações',
    'tab-team': 'Equipe'
  };

  function cleanHeaderLabel(el) {
    return el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
  }

  function updateAdminHeader() {
    var eyebrow = document.getElementById('admin-header-eyebrow');
    var title = document.getElementById('admin-header-title');
    var activeTab = document.querySelector('.nav-tab.active');
    if (!eyebrow || !title || !activeTab) return;

    var tabId = activeTab.dataset.tab;
    var area = ADMIN_HEADER_AREAS[tabId] || cleanHeaderLabel(activeTab);
    var heading = ADMIN_HEADER_TITLES[tabId] || area;
    var section = document.getElementById(tabId);

    if (section) {
      var activeSubtab = section.querySelector(
        '.subtab-btn.active, .partners-subtab-btn.active, .lodging-subtab-btn.active, .listing-subtab-btn.active, ' +
        '.partners-subtab-btn[aria-selected="true"]'
      );
      var subtabLabel = cleanHeaderLabel(activeSubtab)
        .replace(/^[^A-Za-zÀ-ÿ]+/, '')
        .replace(/^Interface de Alocação de Hóspedes$/, 'Alocação de Hóspedes');
      if (subtabLabel) heading = subtabLabel;
    }

    eyebrow.textContent = area + ' · Bachatas do Caribe 2027';
    title.textContent = heading;
    document.title = heading + ' · Painel Admin — Bachatas do Caribe 2027';
    document.querySelectorAll('.nav-tab').forEach(function (btn) {
      if (btn === activeTab) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
  }

  function formatBRL(val) {
    if (val === null || val === undefined || isNaN(val)) return 'R$ 0,00';
    return Number(val).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  /* Nome curto só da lista (apresentação): o nome completo continua
     intacto no cadastro/modal e é ele que vai para o site. */
  function shortServiceName(name) {
    var full = String(name || '').replace(/\s+/g, ' ').trim();
    var norm = full.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    var known = [
      [/^onibus\b/, 'Ônibus'],
      [/^flexboat\b/, 'Flexboat'],
      [/^hospedagem\b/, 'Hospedagem'],
      [/^(passeio de )?escuna\b/, 'Escuna'],
      [/^water bike\b/, 'Water Bike'],
      [/^aulas?\b/, 'Aulas'],
      [/^(bailes?|festas?)\b/, 'Bailes'],
      [/^cafe da manha\b/, 'Café da manhã']
    ];
    for (var i = 0; i < known.length; i++) if (known[i][0].test(norm)) return known[i][1];
    var cut = full.replace(/\s*\([^)]*\)\s*/g, ' ').split(/\s+[—–-]\s+|:/)[0].trim();
    return cut.length > 30 ? cut.slice(0, 29).trim() + '…' : cut;
  }


  /* Sanfona própria dos selects dos modais de pacote/item.
     O <select> original continua no DOM (mesmo ID, valor e
     validações); ele só sai da tela. Quem aparece é botão +
     lista opaca no padrão da casa — nada de lista nativa do
     sistema vazando o fundo. */
  var ADM_CUSTOM_SELECT_IDS = ['modal-srv-category', 'partner-acc-status', 'partner-est-type', 'partner-est-status', 'lodging-sold-mode', 'lodging-sold-status', 'alloc-inn-select', 'alloc-mode-select', 'alloc-unit-select', 'customer-form-status', 'cfr-doc-type', 'cfr-previous', 'cfr-referred', 'cfr-has-ticket', 'cfr-image-auth', 'cfr-status', 'customer-ticket-status', 'customer-ticket-action-credit', 'customer-ticket-action-establishment', 'comm-status', 'comm-type'];

  function admCustomSelectParts(select) {
    var wrap = select.closest ? select.closest('.adm-cselect') : null;
    if (!wrap) return null;
    return {
      wrap: wrap,
      button: wrap.querySelector('.adm-cselect-btn'),
      value: wrap.querySelector('.adm-cselect-value'),
      panel: wrap.querySelector('.adm-cselect-panel'),
      options: Array.prototype.slice.call(wrap.querySelectorAll('.adm-cselect-option'))
    };
  }

  function rebuildAdmCustomSelectOptions(select) {
    var parts = admCustomSelectParts(select);
    if (!parts || !parts.panel) return;
    var current = Array.prototype.map.call(select.options, function (o) { return o.value + '\u0001' + o.textContent + '\u0001' + (o.disabled?'1':'0'); }).join('\u0002');
    if (parts.panel.dataset.optionsKey === current) return;
    parts.panel.dataset.optionsKey = current;
    parts.panel.innerHTML = '';
    Array.prototype.forEach.call(select.options, function (option) {
      var optionBtn = document.createElement('button');
      optionBtn.type = 'button';
      optionBtn.className = 'adm-cselect-option';
      optionBtn.setAttribute('role', 'option');
      optionBtn.setAttribute('data-value', option.value);
      optionBtn.disabled = Boolean(option.disabled);
      optionBtn.innerHTML = '<span></span><span class="adm-cselect-check" aria-hidden="true">✓</span>';
      optionBtn.firstChild.textContent = option.textContent;
      optionBtn.addEventListener('click', function () { chooseAdmCustomSelect(select, option.value); });
      optionBtn.addEventListener('keydown', function (event) {
        var pp = admCustomSelectParts(select); var index = pp.options.indexOf(optionBtn);
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); var next = event.key === 'ArrowDown' ? pp.options[Math.min(index + 1, pp.options.length - 1)] : pp.options[Math.max(index - 1, 0)]; if (next) next.focus(); }
        else if (event.key === 'Home' || event.key === 'End') { event.preventDefault(); var edge = event.key === 'Home' ? pp.options[0] : pp.options[pp.options.length - 1]; if (edge) edge.focus(); }
        else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); chooseAdmCustomSelect(select, option.value); }
        else if (event.key === 'Escape') { event.preventDefault(); closeAdmCustomSelect(select, true); }
        else if (event.key === 'Tab') closeAdmCustomSelect(select, false);
      });
      parts.panel.appendChild(optionBtn);
    });
  }

  function syncAdmCustomSelect(select) {
    if (!select) return;
    var parts = admCustomSelectParts(select);
    if (!parts) return;
    rebuildAdmCustomSelectOptions(select);
    parts = admCustomSelectParts(select);
    var selected = select.options[select.selectedIndex] || select.options[0];
    if (parts.value) parts.value.textContent = selected ? selected.textContent : '';
    if (parts.button) parts.button.disabled = Boolean(select.disabled);
    parts.options.forEach(function (optionBtn) {
      var isSelected = optionBtn.getAttribute('data-value') === select.value;
      optionBtn.classList.toggle('is-selected', isSelected);
      optionBtn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
    });
  }

  function syncAdmCustomSelects() {
    ADM_CUSTOM_SELECT_IDS.forEach(function (id) {
      syncAdmCustomSelect(document.getElementById(id));
    });
  }

  function closeAdmCustomSelect(select, focusButton) {
    var parts = select && admCustomSelectParts(select);
    if (!parts) return;
    parts.wrap.classList.remove('is-open');
    if (parts.button) parts.button.setAttribute('aria-expanded', 'false');
    if (parts.panel) parts.panel.hidden = true;
    if (focusButton && parts.button) parts.button.focus();
  }

  function closeAllAdmCustomSelects(except) {
    ADM_CUSTOM_SELECT_IDS.forEach(function (id) {
      var select = document.getElementById(id);
      if (select && select !== except) closeAdmCustomSelect(select, false);
    });
  }

  function openAdmCustomSelect(select, focusSelected) {
    var parts = admCustomSelectParts(select);
    if (!parts || select.disabled) return;
    closeAllAdmCustomSelects(select);
    syncAdmCustomSelect(select);
    parts.wrap.classList.add('is-open');
    if (parts.button) parts.button.setAttribute('aria-expanded', 'true');
    if (parts.panel) parts.panel.hidden = false;
    if (focusSelected) {
      var target = parts.options.filter(function (o) { return o.classList.contains('is-selected'); })[0] || parts.options[0];
      if (target) target.focus();
    }
  }

  function chooseAdmCustomSelect(select, value) {
    if (!select || select.disabled) return;
    var changed = select.value !== value;
    select.value = value;
    syncAdmCustomSelect(select);
    closeAdmCustomSelect(select, true);
    if (changed) {
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  function setupAdmCustomSelect(select) {
    if (!select || select.dataset.admCselectReady === '1') return;
    select.dataset.admCselectReady = '1';

    var wrap = document.createElement('div');
    wrap.className = 'adm-cselect';
    select.parentNode.insertBefore(wrap, select);
    wrap.appendChild(select);
    select.classList.add('adm-cselect-native');
    select.setAttribute('aria-hidden', 'true');
    select.tabIndex = -1;

    var label = document.querySelector('label[for="' + select.id + '"]');
    var labelText = label ? label.textContent.trim() : (select.getAttribute('aria-label') || select.id);
    var panelId = select.id + '-panel';

    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'adm-cselect-btn';
    button.setAttribute('aria-haspopup', 'listbox');
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', panelId);
    button.setAttribute('aria-label', labelText);
    button.innerHTML = '<span class="adm-cselect-value"></span>' +
      '<svg class="adm-cselect-chevron" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
    wrap.appendChild(button);

    var panel = document.createElement('div');
    panel.className = 'adm-cselect-panel';
    panel.id = panelId;
    panel.setAttribute('role', 'listbox');
    panel.setAttribute('aria-label', labelText);
    panel.hidden = true;
    Array.prototype.forEach.call(select.options, function (option) {
      var optionBtn = document.createElement('button');
      optionBtn.type = 'button';
      optionBtn.className = 'adm-cselect-option';
      optionBtn.setAttribute('role', 'option');
      optionBtn.setAttribute('data-value', option.value);
      optionBtn.innerHTML = '<span></span><span class="adm-cselect-check" aria-hidden="true">✓</span>';
      optionBtn.firstChild.textContent = option.textContent;
      optionBtn.addEventListener('click', function () {
        chooseAdmCustomSelect(select, option.value);
      });
      optionBtn.addEventListener('keydown', function (event) {
        var parts = admCustomSelectParts(select);
        var index = parts.options.indexOf(optionBtn);
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          var next = event.key === 'ArrowDown'
            ? parts.options[Math.min(index + 1, parts.options.length - 1)]
            : parts.options[Math.max(index - 1, 0)];
          if (next) next.focus();
        } else if (event.key === 'Home' || event.key === 'End') {
          event.preventDefault();
          var edge = event.key === 'Home' ? parts.options[0] : parts.options[parts.options.length - 1];
          if (edge) edge.focus();
        } else if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          chooseAdmCustomSelect(select, option.value);
        } else if (event.key === 'Escape') {
          event.preventDefault();
          closeAdmCustomSelect(select, true);
        } else if (event.key === 'Tab') {
          closeAdmCustomSelect(select, false);
        }
      });
      panel.appendChild(optionBtn);
    });
    wrap.appendChild(panel);

    button.addEventListener('click', function () {
      if (wrap.classList.contains('is-open')) closeAdmCustomSelect(select, false);
      else openAdmCustomSelect(select, false);
    });
    button.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        openAdmCustomSelect(select, true);
      } else if (event.key === 'Escape') {
        closeAdmCustomSelect(select, false);
      }
    });
    select.addEventListener('change', function () { syncAdmCustomSelect(select); });
    if (label) {
      label.addEventListener('click', function (event) {
        event.preventDefault();
        button.focus();
      });
    }
    syncAdmCustomSelect(select);
  }

  function setupAdmCustomSelects() {
    ADM_CUSTOM_SELECT_IDS.forEach(function (id) {
      setupAdmCustomSelect(document.getElementById(id));
    });
    if (document.documentElement.dataset.admCselectObserver !== '1' && window.MutationObserver) {
      document.documentElement.dataset.admCselectObserver = '1';
      new MutationObserver(function (mutations) {
        mutations.forEach(function (m) {
          var sel = m.target && m.target.closest ? m.target.closest('select.adm-cselect-native') : null;
          if (sel) syncAdmCustomSelect(sel);
        });
      }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });
    }
    if (document.documentElement.dataset.admCselectOutside !== '1') {
      document.documentElement.dataset.admCselectOutside = '1';
      document.addEventListener('click', function (event) {
        if (!event.target.closest || !event.target.closest('.adm-cselect')) {
          closeAllAdmCustomSelects(null);
        }
      });
    }
  }

  window.BDC_ADM_CSELECT = {
    setup: function (select) { if (select && select.id && ADM_CUSTOM_SELECT_IDS.indexOf(select.id)===-1) ADM_CUSTOM_SELECT_IDS.push(select.id); setupAdmCustomSelect(select); syncAdmCustomSelect(select); },
    setupAll: function (rootEl) { (rootEl || document).querySelectorAll('select').forEach(function (sel) { window.BDC_ADM_CSELECT.setup(sel); }); },
    sync: syncAdmCustomSelect
  };

  function setPackageImagePreview(src) {
    var preview = document.getElementById('modal-pkg-image-preview');
    if (!preview) return;
    preview.src = src || '';
    preview.style.display = src ? 'block' : 'none';
    updateRemovePackagePhotoVisibility();
  }

  function updateRemovePackagePhotoVisibility() {
    var btn = document.getElementById('btn-remove-pkg-image');
    var imgInput = document.getElementById('modal-pkg-image');
    var preview = document.getElementById('modal-pkg-image-preview');
    if (!btn) return;
    var hasImage = Boolean((imgInput && imgInput.value) || (preview && preview.getAttribute('src')));
    btn.style.display = hasImage ? 'inline-flex' : 'none';
  }

  var servicePreviewObjectUrl = null;
  var ALLOWED_SERVICE_IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
  var MAX_SERVICE_IMAGE_BYTES = 5 * 1024 * 1024;

  function setServiceImageStatus(msg, isError) {
    var statusEl = document.getElementById('modal-srv-image-status');
    if (!statusEl) return;
    statusEl.textContent = msg || '';
    statusEl.style.color = isError ? '#f87171' : 'var(--text-muted)';
  }

  function setServiceImagePreview(src) {
    var preview = document.getElementById('modal-srv-image-preview');
    if (!preview) return;
    preview.src = src || '';
    preview.style.display = src ? 'block' : 'none';
    updateRemoveServicePhotoVisibility();
  }

  function updateRemoveServicePhotoVisibility() {
    var btn = document.getElementById('btn-remove-srv-image');
    var imgInput = document.getElementById('modal-srv-image');
    var preview = document.getElementById('modal-srv-image-preview');
    var fileInput = document.getElementById('modal-srv-image-file');
    if (!btn) return;
    var isDisabled = Boolean(fileInput && fileInput.disabled);
    var hasImage = Boolean((imgInput && imgInput.value) || (preview && preview.getAttribute('src')));
    btn.style.display = (!isDisabled && hasImage) ? 'inline-flex' : 'none';
  }

  function extractEventMediaPath(publicUrl) {
    if (!publicUrl || typeof publicUrl !== 'string') return null;
    var marker = '/storage/v1/object/public/event-media/';
    var idx = publicUrl.indexOf(marker);
    if (idx === -1) return null;
    return decodeURIComponent(publicUrl.slice(idx + marker.length).split('?')[0]);
  }

  function showToast(msg, type) {
    type = type || 'success';
    var container = document.getElementById('toast-container');
    if (!container) return;

    var toast = document.createElement('div');
    toast.className = 'toast toast--' + type;
    toast.innerHTML = `
      <span class="toast__icon">${type === 'success' ? '✓' : type === 'error' ? '✕' : 'ℹ'}</span>
      <span class="toast__msg">${msg}</span>
    `;
    container.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('toast--visible');
    }, 10);

    setTimeout(() => {
      toast.classList.remove('toast--visible');
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  }

  /* ------------------------------------------------------------
     Navegação das Sub-Áreas de Gestão de Pacotes
     ------------------------------------------------------------ */
  function setupSubtabs() {
    var btnPkgs = document.getElementById('btn-subtab-pkgs');
    var btnServices = document.getElementById('btn-subtab-services');
    var viewPkgs = document.getElementById('subtab-pkgs');
    var viewServices = document.getElementById('subtab-services');

    if (!btnPkgs || !btnServices) return;

    btnPkgs.addEventListener('click', function () {
      btnPkgs.classList.add('active');
      btnPkgs.classList.remove('btn--ghost');
      btnServices.classList.remove('active');
      btnServices.classList.add('btn--ghost');

      if (viewPkgs) viewPkgs.style.display = 'block';
      if (viewServices) viewServices.style.display = 'none';
      saveNavigationState();
      renderPackages();
    });

    btnServices.addEventListener('click', function () {
      btnServices.classList.add('active');
      btnServices.classList.remove('btn--ghost');
      btnPkgs.classList.remove('active');
      btnPkgs.classList.add('btn--ghost');

      if (viewServices) viewServices.style.display = 'block';
      if (viewPkgs) viewPkgs.style.display = 'none';
      saveNavigationState();
      renderServicesCentral();
    });
  }

  /* OS 84693 — não existe vista alternativa de excluídos. O Store remove
     registros excluídos antes de qualquer renderização; aqui apenas se
     aplica um filtro defensivo final. */
  function isServiceExcluded(service) {
    return Boolean(service && (
      service.is_excluded === true ||
      service.excluded_at ||
      (window.AdminStore && typeof window.AdminStore.isServiceExcluded === 'function' && window.AdminStore.isServiceExcluded(service))
    ));
  }

  /* ------------------------------------------------------------
     Sub-área A: Renderização dos Cards de Pacotes
     ------------------------------------------------------------ */
  function renderPackages() {
    var container = document.getElementById('packages-grid');
    if (!container || !window.AdminStore) return;

    var pkgs = window.AdminStore.packages || [];
    container.innerHTML = '';

    pkgs.forEach(function (pkg, index) {
      var card = document.createElement('div');
      card.className = 'package-card';
      card.dataset.id = pkg.id;
      card.style.cursor = 'pointer';

      var prefixHtml = pkg.price_prefix ? `<span class="package-card__prefix">${pkg.price_prefix}</span> ` : '';
      var badgeHtml = pkg.badge ? `<span class="pkg-badge-text"><span class="adm-dot adm-dot--gold"></span>${pkg.badge}</span>` : '';
      var lodgingHtml = pkg.includes_lodging
        ? `<span class="pkg-meta-line"><span class="adm-dot adm-dot--teal"></span>Hospedagem inclusa</span>`
        : `<span class="pkg-meta-line"><span class="adm-dot adm-dot--muted"></span>Sem hospedagem</span>`;
      var statusHtml = pkg.is_active !== false
        ? `<span class="pkg-meta-line"><span class="adm-dot adm-dot--green"></span>Ativo na vitrine</span>`
        : `<span class="pkg-meta-line"><span class="adm-dot adm-dot--muted"></span>Inativo</span>`;

      var includedCount = (window.AdminStore.services || []).filter(function (srv) {
        return !isServiceExcluded(srv) && window.AdminStore.isServiceIncludedInPackage(pkg.code, srv.name);
      }).length;
      var includedHtml = `<span class="pkg-meta-line"><span class="adm-dot adm-dot--gold"></span>${includedCount} ${includedCount === 1 ? 'item incluso' : 'itens inclusos'}</span>`;

      var imgHtml = pkg.image_url ? `
        <div class="package-card__thumb">
          <img src="${pkg.image_url}" alt="${pkg.name}" onerror="this.parentElement.style.display='none'">
        </div>
      ` : '';

      card.innerHTML = `
        <div class="package-card__header">
          <div class="package-card__order-badge">#${index + 1}</div>
          <div class="package-card__badges">${badgeHtml}</div>
        </div>

        <div class="package-card__body">
          ${imgHtml}
          <h3 class="package-card__title">${pkg.name}</h3>
          <div class="package-card__price-box">
            ${prefixHtml}
            <span class="package-card__price">${formatBRL(pkg.base_price)}</span>
            <span class="package-card__price-sub">/ por pessoa</span>
          </div>
          <div class="pkg-meta">${statusHtml}${lodgingHtml}${includedHtml}</div>
        </div>

        <div class="package-card__footer" onclick="event.stopPropagation();">
          <div class="btn-group-reorder">
            <button type="button" class="btn btn--icon btn--sm btn-move-up" data-id="${pkg.id}" ${index === 0 ? 'disabled' : ''} title="Mover para cima">↑</button>
            <button type="button" class="btn btn--icon btn--sm btn-move-down" data-id="${pkg.id}" ${index === pkgs.length - 1 ? 'disabled' : ''} title="Mover para baixo">↓</button>
          </div>
          <button type="button" class="btn btn--primary btn--sm btn-edit-package" data-id="${pkg.id}">
Editar
          </button>
        </div>
      `;

      // Clique direto no card abre o modal
      card.addEventListener('click', function (e) {
        if (e.target.closest('.package-card__footer')) return;
        openPackageModal(pkg.id);
      });

      container.appendChild(card);
    });

    attachPackageEvents();
  }

  function attachPackageEvents() {
    // Mover para cima
    document.querySelectorAll('.btn-move-up').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = this.dataset.id;
        var pkgs = window.AdminStore.packages.slice();
        var idx = pkgs.findIndex(p => p.id === id);
        if (idx > 0) {
          var temp = pkgs[idx];
          pkgs[idx] = pkgs[idx - 1];
          pkgs[idx - 1] = temp;
          window.AdminStore.reorderPackages(pkgs.map(p => p.id)).then(() => {
            showToast('Ordem dos pacotes atualizada.', 'success');
          });
        }
      });
    });

    // Mover para baixo
    document.querySelectorAll('.btn-move-down').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = this.dataset.id;
        var pkgs = window.AdminStore.packages.slice();
        var idx = pkgs.findIndex(p => p.id === id);
        if (idx < pkgs.length - 1) {
          var temp = pkgs[idx];
          pkgs[idx] = pkgs[idx + 1];
          pkgs[idx + 1] = temp;
          window.AdminStore.reorderPackages(pkgs.map(p => p.id)).then(() => {
            showToast('Ordem dos pacotes atualizada.', 'success');
          });
        }
      });
    });

    // Botão explícito de editar pacote
    document.querySelectorAll('.btn-edit-package').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        openPackageModal(this.dataset.id);
      });
    });
  }

  /* ------------------------------------------------------------
     Drag and Drop na Tabela Central de Serviços
     ------------------------------------------------------------ */
  function setupServicesDragAndDrop(tbody) {
    var draggedRow = null;

    tbody.querySelectorAll('.matrix-row').forEach(function (row) {
      row.addEventListener('dragstart', function (e) {
        draggedRow = this;
        this.classList.add('is-dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', this.dataset.id);
      });

      row.addEventListener('dragend', function () {
        this.classList.remove('is-dragging');
        tbody.querySelectorAll('.matrix-row').forEach(r => {
          r.classList.remove('drag-over-top', 'drag-over-bottom');
        });
        draggedRow = null;
      });

      row.addEventListener('dragover', function (e) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (!draggedRow || draggedRow === this) return;

        var rect = this.getBoundingClientRect();
        var midY = rect.top + rect.height / 2;
        if (e.clientY < midY) {
          this.classList.add('drag-over-top');
          this.classList.remove('drag-over-bottom');
        } else {
          this.classList.add('drag-over-bottom');
          this.classList.remove('drag-over-top');
        }
      });

      row.addEventListener('dragleave', function () {
        this.classList.remove('drag-over-top', 'drag-over-bottom');
      });

      row.addEventListener('drop', async function (e) {
        e.preventDefault();
        this.classList.remove('drag-over-top', 'drag-over-bottom');
        if (!draggedRow || draggedRow === this) return;

        var rect = this.getBoundingClientRect();
        var midY = rect.top + rect.height / 2;
        if (e.clientY < midY) {
          tbody.insertBefore(draggedRow, this);
        } else {
          tbody.insertBefore(draggedRow, this.nextSibling);
        }

        var newOrderIds = Array.from(tbody.querySelectorAll('.matrix-row')).map(r => r.dataset.id);
        try {
          await window.AdminStore.reorderServices(newOrderIds);
          showToast('Ordem salva com sucesso!', 'success');
        } catch (err) {
          showToast('Erro ao salvar nova ordem: ' + err.message, 'error');
        }
      });
    });
  }

  /* ------------------------------------------------------------
     Sub-área B: Tabela Centralizada de Itens e Serviços
     ------------------------------------------------------------ */
  function renderServicesCentral() {
    var tbody = document.getElementById('services-tbody');
    if (!tbody || !window.AdminStore) return;

    var allServices = window.AdminStore.services || [];
    var pkgs = window.AdminStore.packages || [];
    /* Desativado sai do site, mas continua nesta tabela para
       Reativar ou Excluir. Só item já excluído não aparece. */
    var srvs = allServices.filter(function (service) { return !isServiceExcluded(service); });
    tbody.innerHTML = '';

    var originNote = document.getElementById('services-data-origin-note');
    if (!originNote) {
      var banner = document.querySelector('#subtab-services .section-banner > div');
      if (banner) {
        originNote = document.createElement('p');
        originNote.id = 'services-data-origin-note';
        originNote.style.cssText = 'font-size:0.8rem;color:var(--text-muted);margin-top:0.35rem;';
        banner.appendChild(originNote);
      }
    }
    if (originNote) {
      var origin = window.AdminStore.backendStatus;
      originNote.textContent = (origin === 'supabase-somente-leitura'
          ? 'Fonte: catálogo oficial ao vivo (somente leitura).'
          : (origin === 'supabase-leitura-escrita' ? 'Fonte: catálogo oficial ao vivo (leitura e escrita).' : ''));
    }

    if (srvs.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-secondary); padding: 2rem;">Nenhum item administrável no catálogo.</td></tr>`;
      return;
    }

    srvs.forEach(function (srv) {
      var tr = document.createElement('tr');
      var published = srv.is_active !== false && srv.show_on_site === true;
      var inAddons = srv.sale_mode !== 'incluso';
      tr.className = 'matrix-row' + (published ? '' : ' matrix-row--inactive');
      tr.setAttribute('draggable', 'true');
      tr.dataset.id = srv.id;

      var isPackageItemOnly = srv.source === 'package_item' || srv.entity_type === 'package_item';
      var priceHtml = !inAddons
        ? `<span style="color: var(--text-muted); font-size: 0.85rem;">Incluso</span>`
        : ((srv.price !== null && srv.price !== undefined && Number(srv.price) > 0)
          ? `<strong style="color: var(--gold-primary);">${formatBRL(srv.price)}</strong>`
          : `<span style="color: #FCA5A5; font-size: 0.85rem;">Sem preço</span>`);

      var pkgBadges = pkgs.map(function (pkg) {
        var isInc = window.AdminStore.isServiceIncludedInPackage(pkg.code, srv.name);
        if (isInc) {
          return pkg.name;
        }
        return '';
      }).filter(Boolean).join(' · ');

      var destinationHtml = !published
        ? '<span class="srv-destination srv-destination--off"><span class="adm-dot adm-dot--muted"></span>Desativado</span>'
        : (pkgBadges && inAddons
          ? '<span class="srv-destination"><span class="adm-dot adm-dot--green"></span>Pacotes + Adicionais</span>'
          : (pkgBadges
            ? '<span class="srv-destination"><span class="adm-dot adm-dot--green"></span>Só pacotes</span>'
            : '<span class="srv-destination"><span class="adm-dot adm-dot--gold"></span>Só adicionais</span>'));
      var formattedName = shortServiceName(srv.name);
      var fullNameAttr = String(srv.name || '').replace(/"/g, '&quot;');
      var thumbHtml = srv.image_url
        ? `<img class="srv-thumb" src="${srv.image_url}" alt="" onerror="this.style.display='none'">`
        : '<span class="srv-thumb srv-thumb--empty" aria-hidden="true"></span>';

      tr.innerHTML = `
        <td class="services-sticky-name">
          <div class="srv-item-cell">
            <span class="srv-thumb-wrap">
              <span class="drag-handle" title="Arrastar e soltar para reordenar" aria-hidden="true">⠿</span>
              ${thumbHtml}
            </span>
            <div class="srv-item-main">
              <div class="srv-name-clickable" data-id="${srv.id}" title="${fullNameAttr} — toque ou clique para editar">${formattedName}</div>
            </div>
          </div>
        </td>
        <td class="srv-col-category"><span class="srv-category">${srv.category}</span></td>
        <td class="srv-col-price">${priceHtml}</td>
        <td class="srv-col-status">${destinationHtml}</td>
        <td class="srv-col-packages"><span class="srv-packages">${pkgBadges || '—'}</span></td>
        <td class="srv-col-actions">
          ${published
            ? `<button type="button" class="srv-action btn-deactivate-srv-central" data-id="${srv.id}" data-name="${fullNameAttr}" title="Desativar sem excluir">Desativar</button>`
            : `<button type="button" class="srv-action btn-reactivate-srv-central" data-id="${srv.id}" data-name="${fullNameAttr}" title="Reativar no destino salvo">Reativar</button>`}
          <button type="button" class="srv-action btn-edit-srv-central" data-id="${srv.id}" title="Editar item">Editar</button>
          <button type="button" class="srv-action btn-delete-srv-central" data-id="${srv.id}" data-name="${fullNameAttr}" title="Excluir definitivamente">Excluir</button>
        </td>
      `;

      tbody.appendChild(tr);
    });

    setupServicesDragAndDrop(tbody);

    // Eventos da tabela central
    document.querySelectorAll('.srv-name-clickable').forEach(function (el) {
      el.addEventListener('click', function () {
        openServiceModal(this.dataset.id);
      });
    });

    document.querySelectorAll('.btn-edit-srv-central').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openServiceModal(this.dataset.id);
      });
    });

    document.querySelectorAll('.btn-deactivate-srv-central').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var id = this.dataset.id;
        var name = this.dataset.name;
        var confirmed = window.AdminNav && typeof window.AdminNav.confirmAction === 'function'
          ? await window.AdminNav.confirmAction({
              title: 'Desativar item?',
              description: '"' + name + '" sai dos pacotes e de Adicionais, sem ser excluído.',
              confirmLabel: 'Sim, desativar'
            })
          : false;
        if (!confirmed) return;
        try {
          await window.AdminStore.deactivateService(id);
          showToast('Item desativado.', 'success');
          renderPackages();
          renderServicesCentral();
        } catch (err) {
          showToast('Erro ao desativar: ' + err.message, 'error');
        }
      });
    });

    document.querySelectorAll('.btn-reactivate-srv-central').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var id = this.dataset.id;
        try {
          await window.AdminStore.reactivateService(id);
          showToast('Item reativado.', 'success');
          renderPackages();
          renderServicesCentral();
        } catch (err) {
          showToast(err.message, 'error');
          openServiceModal(id);
        }
      });
    });

    document.querySelectorAll('.btn-delete-srv-central').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var id = this.dataset.id;
        var name = this.dataset.name;
        var confirmed = window.AdminNav && typeof window.AdminNav.confirmAction === 'function'
          ? await window.AdminNav.confirmAction({
              title: 'Excluir item?',
              description: '"' + name + '" será apagado definitivamente.',
              confirmLabel: 'Sim, excluir'
            })
          : false;
        if (!confirmed) return;
        try {
          await window.AdminStore.deleteService(id);
          renderPackages();
          renderServicesCentral();
        } catch (err) {
          showToast('Erro ao excluir: ' + err.message, 'error');
        }
      });
    });
  }

  /* ------------------------------------------------------------
     Modal de Edição / Criação de Pacote
     ------------------------------------------------------------ */
  function openPackageModal(pkgId) {
    var title = document.getElementById('modal-pkg-header-title');
    var submitBtn = document.querySelector('#form-package-edit button[type="submit"]');
    var imgInput = document.getElementById('modal-pkg-image');
    var fileInput = document.getElementById('modal-pkg-image-file');

    if (!pkgId) {
      currentEditingPackageId = null;
      return;
    } else {
      var pkg = window.AdminStore.packages.find(p => p.id === pkgId);
      if (!pkg) return;

      currentEditingPackageId = pkgId;
      if (title) title.textContent = pkg.name || 'Editar pacote';
      if (submitBtn) submitBtn.textContent = 'Salvar';
      document.getElementById('modal-pkg-name').value = pkg.name || '';
      document.getElementById('modal-pkg-price').value = pkg.base_price || 0;
      if (imgInput) imgInput.value = pkg.image_url || '';
      if (fileInput) fileInput.value = '';
      setPackageImagePreview(pkg.image_url || '');
    }

    var modal = document.getElementById('modal-package-edit');
    if (modal) modal.classList.add('modal--open');
  }

  function closePackageModal() {
    var modal = document.getElementById('modal-package-edit');
    if (modal) modal.classList.remove('modal--open');
    var fileInput = document.getElementById('modal-pkg-image-file');
    if (fileInput) fileInput.value = '';
    if (packagePreviewObjectUrl) URL.revokeObjectURL(packagePreviewObjectUrl);
    packagePreviewObjectUrl = null;
    currentEditingPackageId = null;
  }

  /* ------------------------------------------------------------
     Modal Inteligente de Item / Serviço Canônico (Dinâmico)
     ------------------------------------------------------------ */
  function renderServicePackageCheckboxes(selectedPkgCodes) {
    var container = document.getElementById('modal-srv-packages-container');
    if (!container || !window.AdminStore) return;
    container.innerHTML = '';

    var pkgs = window.AdminStore.packages || [];
    pkgs.forEach(function (pkg) {
      var isChecked = false;
      if (Array.isArray(selectedPkgCodes)) {
        isChecked = selectedPkgCodes.includes(pkg.code) || selectedPkgCodes.includes(pkg.id);
      }
      var label = document.createElement('label');
      label.className = 'adm-package-option';
      label.innerHTML = `
        <input type="checkbox" class="modal-srv-pkg-cb" value="${pkg.code}" ${isChecked ? 'checked' : ''}>
        <span>${pkg.name}</span>
      `;
      container.appendChild(label);
    });
    container.querySelectorAll('.modal-srv-pkg-cb').forEach(function (cb) {
      cb.addEventListener('change', syncServiceDestination);
    });
    syncServiceDestination();
  }

  function syncServiceDestination() {
    var addons = document.getElementById('modal-srv-addons');
    var summary = document.getElementById('modal-srv-destination-summary');
    var price = document.getElementById('modal-srv-price');
    if (!addons || !summary) return;
    var selected = document.querySelectorAll('.modal-srv-pkg-cb:checked').length;
    var inAddons = addons.checked;
    var editing = currentEditingServiceId && window.AdminStore
      ? window.AdminStore.services.find(function (srv) { return srv.id === currentEditingServiceId; })
      : null;
    var prefix = editing && !(editing.is_active !== false && editing.show_on_site === true)
      ? 'Desativado. Salvar publica: '
      : '';
    summary.textContent = prefix + (selected > 0 && inAddons
      ? 'Nos pacotes marcados e em Adicionais'
      : (selected > 0
        ? 'Só nos pacotes marcados'
        : (inAddons ? 'Só em Adicionais' : 'Escolha um pacote ou Adicionais')));
    if (price) {
      price.disabled = !inAddons;
      price.required = inAddons;
      price.title = inAddons ? '' : 'Preço só vale em Adicionais.';
    }
  }

  function openServiceModal(serviceId) {
    var srv = window.AdminStore.services.find(s => s.id === serviceId);
    if (!srv) return;

    currentEditingServiceId = serviceId;
    var title = document.getElementById('modal-srv-title');
    if (title) title.textContent = 'Editar item';

    document.getElementById('modal-srv-name').value = srv.name || '';
    document.getElementById('modal-srv-desc').value = srv.description || '';
    document.getElementById('modal-srv-category').value = srv.category || 'experiencia';
    document.getElementById('modal-srv-price').value = (srv.price !== null && srv.price !== undefined) ? srv.price : '';
    var addonsInput = document.getElementById('modal-srv-addons');
    if (addonsInput) addonsInput.checked = srv.sale_mode !== 'incluso';
    var deleteBtn = document.getElementById('btn-delete-srv-modal');
    if (deleteBtn) deleteBtn.hidden = false;
    ['modal-srv-name', 'modal-srv-desc', 'modal-srv-price', 'modal-srv-category', 'modal-srv-addons'].forEach(function (id) {
      var field = document.getElementById(id);
      if (field) { field.disabled = false; field.title = ''; }
    });
    var submitModal = document.getElementById('btn-submit-srv-modal');
    if (submitModal) submitModal.disabled = false;

    var includedCodes = (window.AdminStore.packages || []).filter(function (pkg) {
      return window.AdminStore.isServiceIncludedInPackage(pkg.code, srv.name);
    }).map(p => p.code);
    renderServicePackageCheckboxes(includedCodes);

    var srvImgInput = document.getElementById('modal-srv-image');
    var srvFileInput = document.getElementById('modal-srv-image-file');
    var srvDropzone = document.getElementById('modal-srv-image-dropzone');
    var srvPkgNotice = document.getElementById('modal-srv-image-package-notice');
    if (servicePreviewObjectUrl) {
      URL.revokeObjectURL(servicePreviewObjectUrl);
      servicePreviewObjectUrl = null;
    }
    if (srvFileInput) srvFileInput.value = '';
    if (srvImgInput) srvImgInput.value = srv.image_url || '';
    /* OS 84691 — qualquer item aceita foto própria, inclusive Aulas/Festa. */
    if (srvFileInput) srvFileInput.disabled = false;
    if (srvDropzone) srvDropzone.style.opacity = '1';
    if (srvPkgNotice) srvPkgNotice.style.display = 'none';
    setServiceImageStatus('', false);
    setServiceImagePreview(srv.image_url || '');

    closeAllAdmCustomSelects(null);
    syncAdmCustomSelects();
    var modal = document.getElementById('modal-service-edit');
    if (modal) modal.classList.add('modal--open');
  }

  function openNewServiceModal(preSelectedPkgCode) {
    currentEditingServiceId = null;
    var title = document.getElementById('modal-srv-title');
    if (title) title.textContent = 'Novo item';

    document.getElementById('modal-srv-name').value = '';
    document.getElementById('modal-srv-desc').value = '';
    document.getElementById('modal-srv-category').value = 'experiencia';
    document.getElementById('modal-srv-price').value = '';
    var addonsInputNew = document.getElementById('modal-srv-addons');
    if (addonsInputNew) addonsInputNew.checked = !preSelectedPkgCode;
    var deleteBtnNew = document.getElementById('btn-delete-srv-modal');
    if (deleteBtnNew) deleteBtnNew.hidden = true;
    var submitModalNew = document.getElementById('btn-submit-srv-modal');
    if (submitModalNew) submitModalNew.disabled = false;
    ['modal-srv-name', 'modal-srv-desc', 'modal-srv-price', 'modal-srv-category', 'modal-srv-addons'].forEach(function (id) {
      var field = document.getElementById(id);
      if (field) { field.disabled = false; field.title = ''; }
    });

    var srvImgInput = document.getElementById('modal-srv-image');
    var srvFileInput = document.getElementById('modal-srv-image-file');
    var srvDropzone = document.getElementById('modal-srv-image-dropzone');
    var srvPkgNotice = document.getElementById('modal-srv-image-package-notice');
    if (servicePreviewObjectUrl) {
      URL.revokeObjectURL(servicePreviewObjectUrl);
      servicePreviewObjectUrl = null;
    }
    if (srvFileInput) { srvFileInput.value = ''; srvFileInput.disabled = false; }
    if (srvDropzone) srvDropzone.style.opacity = '1';
    if (srvPkgNotice) srvPkgNotice.style.display = 'none';
    if (srvImgInput) srvImgInput.value = '';
    setServiceImageStatus('', false);
    setServiceImagePreview('');

    renderServicePackageCheckboxes(preSelectedPkgCode ? [preSelectedPkgCode] : []);

    closeAllAdmCustomSelects(null);
    syncAdmCustomSelects();
    var modal = document.getElementById('modal-service-edit');
    if (modal) modal.classList.add('modal--open');
  }

  function closeServiceModal() {
    closeAllAdmCustomSelects(null);
    var modal = document.getElementById('modal-service-edit');
    if (modal) modal.classList.remove('modal--open');
    if (servicePreviewObjectUrl) {
      URL.revokeObjectURL(servicePreviewObjectUrl);
      servicePreviewObjectUrl = null;
    }
    currentEditingServiceId = null;
  }

  /* ------------------------------------------------------------
     Pagamentos e parcelas — pertence à futura aba Financeiro
     (Max, 15/12/2026): saiu da aba Status & Contrato e NÃO é
     montado em tela nenhuma até o Financeiro ser criado.
     Funções e RPCs oficiais preservadas para reaproveitar lá;
     permissões e auditoria continuam no backend. Não chamar
     initPaymentAdminPanel fora da aba Financeiro.
     ------------------------------------------------------------ */
  var PAYMENT_ADMIN_RPCS = {
    overview: 'bdc2027_admin_payment_overview',
    details: 'bdc2027_admin_payment_details',
    history: 'bdc2027_admin_payment_history',
    adjust: 'bdc2027_admin_adjust_installment'
  };
  var PAYMENT_ADMIN_BUSY = false;
  var PAYMENT_ADMIN_ROWS = [];
  var PAYMENT_ADMIN_ORDER_ID = null;

  function adminEscape(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function adminClient() {
    if (window.AdminAuth && typeof window.AdminAuth.getClient === 'function') {
      return window.AdminAuth.getClient();
    }
    return window.sbClient || null;
  }

  async function adminRpc(name, params) {
    var client = adminClient();
    if (!client || typeof client.rpc !== 'function') {
      throw new Error('Sessão administrativa indisponível. Entre novamente para consultar pagamentos.');
    }
    var res = await client.rpc(name, params || {});
    if (res && res.error) {
      throw new Error(res.error.message || 'O servidor recusou a consulta de pagamentos.');
    }
    return (res && res.data) || null;
  }

  function adminPaymentStatus(message, isError) {
    var node = document.getElementById('admin-payment-status');
    if (!node) return;
    node.textContent = message || '';
    node.style.color = isError ? '#f87171' : 'var(--text-muted)';
  }

  function adminPaymentPanel() {
    var host = document.getElementById('tab-status');
    if (!host) return null;
    var panel = document.getElementById('admin-payments-panel');
    if (panel) return panel;

    panel = document.createElement('div');
    panel.id = 'admin-payments-panel';
    panel.className = 'status-card';
    panel.style.marginTop = '1.5rem';
    panel.innerHTML =
      '<h3>Pagamentos e Parcelas</h3>' +
      '<p style="font-size:0.85rem;color:var(--text-muted);margin-top:-0.5rem;">Consulta integrada às RPCs oficiais. Correções exigem justificativa e são auditadas no servidor.</p>' +
      '<div style="display:flex;gap:0.5rem;flex-wrap:wrap;margin:1rem 0;">' +
        '<input id="admin-payment-order-code" type="search" placeholder="Código ou ID do pedido (opcional)" style="flex:1;min-width:220px;background:#08131f;border:1px solid var(--border-subtle);border-radius:8px;color:#fff;padding:0.6rem 0.75rem;">' +
        '<button type="button" id="admin-payment-search" class="btn btn-primary" data-payment-action="search">Consultar</button>' +
        '<button type="button" id="admin-payment-reload" class="btn btn-secondary" data-payment-action="reload">Recarregar</button>' +
      '</div>' +
      '<div id="admin-payment-status" role="status" aria-live="polite" style="font-size:0.82rem;margin-bottom:0.75rem;"></div>' +
      '<div id="admin-payment-overview"></div>' +
      '<div id="admin-payment-details" style="margin-top:1.25rem;"></div>' +
      '<div id="admin-payment-history" style="margin-top:1.25rem;"></div>' +
      '<form id="admin-payment-adjust-form" style="display:none;margin-top:1.25rem;padding:1rem;border-radius:12px;background:rgba(8,19,31,0.8);border:1px solid var(--border-subtle);">' +
        '<h4 style="margin:0 0 0.75rem;font-size:0.95rem;">Correção administrativa de parcela</h4>' +
        '<input type="hidden" id="admin-adjust-installment-id">' +
        '<input type="hidden" id="admin-adjust-order-id">' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:0.75rem;">' +
          '<label style="font-size:0.78rem;color:var(--text-muted);">Novo valor<input id="admin-adjust-amount" type="number" step="0.01" min="0.01" style="display:block;width:100%;margin-top:0.25rem;background:#040c16;border:1px solid var(--border-subtle);border-radius:8px;color:#fff;padding:0.5rem;"></label>' +
          '<label style="font-size:0.78rem;color:var(--text-muted);">Novo vencimento<input id="admin-adjust-due-date" type="date" style="display:block;width:100%;margin-top:0.25rem;background:#040c16;border:1px solid var(--border-subtle);border-radius:8px;color:#fff;padding:0.5rem;"></label>' +
          '<label style="font-size:0.78rem;color:var(--text-muted);">Novo status<select id="admin-adjust-status" style="display:block;width:100%;margin-top:0.25rem;background:#040c16;border:1px solid var(--border-subtle);border-radius:8px;color:#fff;padding:0.5rem;"><option value="">Não alterar</option><option value="pending">Pendente</option><option value="overdue">Em atraso</option><option value="cancelled">Cancelada</option><option value="awaiting">Aguardando</option></select></label>' +
        '</div>' +
        '<label style="display:block;font-size:0.78rem;color:var(--text-muted);margin-top:0.75rem;">Justificativa (mínimo 5 caracteres)<textarea id="admin-adjust-reason" rows="3" required style="display:block;width:100%;margin-top:0.25rem;background:#040c16;border:1px solid var(--border-subtle);border-radius:8px;color:#fff;padding:0.5rem;"></textarea></label>' +
        '<div style="display:flex;gap:0.5rem;margin-top:0.75rem;">' +
          '<button type="submit" class="btn btn-primary" id="admin-adjust-submit">Aplicar ajuste auditado</button>' +
          '<button type="button" class="btn btn-secondary" data-payment-action="cancel-adjust">Cancelar</button>' +
        '</div>' +
      '</form>';

    panel.addEventListener('click', function (event) {
      var target = event.target && event.target.closest ? event.target.closest('[data-payment-action]') : null;
      if (!target) return;
      var action = target.getAttribute('data-payment-action');
      if (action === 'search') {
        searchPaymentOrder();
      } else if (action === 'reload') {
        reloadPaymentAdmin();
      } else if (action === 'details') {
        selectPaymentOrder(target.getAttribute('data-order-id'));
      } else if (action === 'adjust') {
        openPaymentAdjustForm({
          installmentId: target.getAttribute('data-installment-id'),
          orderId: target.getAttribute('data-order-id'),
          sequence: target.getAttribute('data-sequence'),
          amount: target.getAttribute('data-amount'),
          dueDate: target.getAttribute('data-due-date'),
          status: target.getAttribute('data-status')
        });
      } else if (action === 'cancel-adjust') {
        document.getElementById('admin-payment-adjust-form').style.display = 'none';
      }
    });

    panel.addEventListener('submit', function (event) {
      if (event.target && event.target.id === 'admin-payment-adjust-form') {
        event.preventDefault();
        applyPaymentAdjustment();
      }
    });

    host.appendChild(panel);
    return panel;
  }

  function renderPaymentOverview() {
    var container = document.getElementById('admin-payment-overview');
    if (!container) return;
    var input = document.getElementById('admin-payment-order-code');
    var term = input ? input.value.trim().toLowerCase() : '';
    var rows = PAYMENT_ADMIN_ROWS.filter(function (row) {
      if (!term) return true;
      return String(row.order_code || '').toLowerCase().indexOf(term) >= 0 ||
             String(row.order_id || '').toLowerCase().indexOf(term) >= 0;
    });

    if (!rows.length) {
      container.innerHTML = '<p style="font-size:0.82rem;color:var(--text-muted);">Nenhum pedido com pagamento registrado para o filtro informado.</p>';
      return;
    }

    container.innerHTML =
      '<div style="overflow-x:auto;">' +
        '<table style="width:100%;border-collapse:collapse;font-size:0.78rem;">' +
          '<thead><tr style="text-align:left;color:var(--text-muted);border-bottom:1px solid var(--border-subtle);">' +
            '<th style="padding:0.5rem;">Pedido</th><th style="padding:0.5rem;">Status</th><th style="padding:0.5rem;">Total</th>' +
            '<th style="padding:0.5rem;">Pago</th><th style="padding:0.5rem;">Saldo</th><th style="padding:0.5rem;">Parcelas</th>' +
            '<th style="padding:0.5rem;">Divergências</th><th style="padding:0.5rem;"></th>' +
          '</tr></thead><tbody>' +
          rows.map(function (row) {
            var divergences = (row.divergences || []).filter(Boolean);
            return '<tr style="border-bottom:1px solid rgba(255,255,255,0.05);">' +
              '<td style="padding:0.5rem;color:#fff;">' + adminEscape(row.order_code || row.order_id) + '</td>' +
              '<td style="padding:0.5rem;">' + adminEscape(row.order_status) + '</td>' +
              '<td style="padding:0.5rem;">' + formatBRL(row.total) + '</td>' +
              '<td style="padding:0.5rem;">' + formatBRL(row.paid_amount) + '</td>' +
              '<td style="padding:0.5rem;color:var(--gold);">' + formatBRL(row.balance) + '</td>' +
              '<td style="padding:0.5rem;">' + Number(row.paid_installments || 0) + ' pagas / ' + Number(row.open_installments || 0) + ' em aberto</td>' +
              '<td style="padding:0.5rem;color:' + (divergences.length ? '#f87171' : 'inherit') + ';">' + (divergences.length ? adminEscape(divergences.join(', ')) : '—') + '</td>' +
              '<td style="padding:0.5rem;"><button type="button" class="btn btn-secondary" data-payment-action="details" data-order-id="' + adminEscape(row.order_id) + '">Detalhes</button></td>' +
            '</tr>';
          }).join('') +
          '</tbody></table>' +
      '</div>';
  }

  function renderPaymentDetails(details) {
    var container = document.getElementById('admin-payment-details');
    if (!container) return;
    if (!details) {
      container.innerHTML = '';
      return;
    }
    var plan = details.plan || {};
    var installments = Array.isArray(details.installments) ? details.installments : [];
    var divergences = (details.divergences || []).filter(Boolean);

    container.innerHTML =
      '<h4 style="font-size:0.95rem;">Detalhes do pedido ' + adminEscape(details.order_code || '') + '</h4>' +
      '<div style="font-size:0.8rem;color:var(--text-muted);line-height:1.7;margin-bottom:0.75rem;">' +
        'Status: <strong style="color:#fff;">' + adminEscape(details.order_status) + '</strong>' +
        ' • Total: ' + formatBRL(details.total) +
        ' • Pago: ' + formatBRL(details.paid_total) +
        ' • Saldo: ' + formatBRL(details.balance) +
        '<br>Plano: ' + adminEscape(plan.method || 'não configurado') +
        (plan.installments ? ' • ' + Number(plan.installments) + ' parcela(s)' : '') +
        ' • Eventos: ' + Number(details.approved_events || 0) + ' aprovados, ' + Number(details.failed_events || 0) + ' falhos, ' + Number(details.refunded_events || 0) + ' estornados' +
        (divergences.length ? '<br><span style="color:#f87171;">Divergências: ' + adminEscape(divergences.join(', ')) + '</span>' : '') +
      '</div>' +
      (installments.length ? (
        '<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;font-size:0.78rem;">' +
          '<thead><tr style="text-align:left;color:var(--text-muted);border-bottom:1px solid var(--border-subtle);">' +
          '<th style="padding:0.5rem;">#</th><th style="padding:0.5rem;">Valor</th><th style="padding:0.5rem;">Vencimento</th>' +
          '<th style="padding:0.5rem;">Status</th><th style="padding:0.5rem;">Método</th><th style="padding:0.5rem;">Referência</th><th style="padding:0.5rem;"></th></tr></thead><tbody>' +
          installments.map(function (inst) {
            return '<tr style="border-bottom:1px solid rgba(255,255,255,0.05);">' +
              '<td style="padding:0.5rem;">' + Number(inst.sequence || 0) + '</td>' +
              '<td style="padding:0.5rem;">' + formatBRL(inst.amount) + '</td>' +
              '<td style="padding:0.5rem;">' + adminEscape(inst.due_date) + '</td>' +
              '<td style="padding:0.5rem;">' + adminEscape(inst.status) + '</td>' +
              '<td style="padding:0.5rem;">' + adminEscape(inst.method) + '</td>' +
              '<td style="padding:0.5rem;">' + adminEscape(inst.gateway_reference || '—') + '</td>' +
              '<td style="padding:0.5rem;"><button type="button" class="btn btn-secondary" data-payment-action="adjust" data-installment-id="' + adminEscape(inst.installment_id) + '" data-order-id="' + adminEscape(details.order_id) + '" data-sequence="' + Number(inst.sequence || 0) + '" data-amount="' + adminEscape(inst.amount) + '" data-due-date="' + adminEscape(inst.due_date) + '" data-status="' + adminEscape(inst.status) + '">Ajustar</button></td>' +
            '</tr>';
          }).join('') +
          '</tbody></table></div>'
      ) : '<p style="font-size:0.8rem;color:var(--text-muted);">Sem parcelas registradas.</p>');
  }

  function renderPaymentHistory(history) {
    var container = document.getElementById('admin-payment-history');
    if (!container) return;
    var events = Array.isArray(history) ? history : [];
    container.innerHTML =
      '<h4 style="font-size:0.95rem;">Histórico de eventos</h4>' +
      (events.length ? (
        '<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;font-size:0.78rem;">' +
          '<thead><tr style="text-align:left;color:var(--text-muted);border-bottom:1px solid var(--border-subtle);">' +
          '<th style="padding:0.5rem;">Data</th><th style="padding:0.5rem;">Evento</th><th style="padding:0.5rem;">Valor</th>' +
          '<th style="padding:0.5rem;">Gateway</th><th style="padding:0.5rem;">Referência</th><th style="padding:0.5rem;">Ator</th></tr></thead><tbody>' +
          events.map(function (event) {
            return '<tr style="border-bottom:1px solid rgba(255,255,255,0.05);">' +
              '<td style="padding:0.5rem;">' + adminEscape(event.created_at) + '</td>' +
              '<td style="padding:0.5rem;">' + adminEscape(event.event_type) + '</td>' +
              '<td style="padding:0.5rem;">' + formatBRL(event.amount) + '</td>' +
              '<td style="padding:0.5rem;">' + adminEscape(event.gateway || '—') + '</td>' +
              '<td style="padding:0.5rem;">' + adminEscape(event.gateway_reference || '—') + '</td>' +
              '<td style="padding:0.5rem;">' + adminEscape(event.actor_user_id || '—') + '</td>' +
            '</tr>';
          }).join('') +
          '</tbody></table></div>'
      ) : '<p style="font-size:0.8rem;color:var(--text-muted);">Nenhum evento registrado.</p>');
  }

  function openPaymentAdjustForm(data) {
    var form = document.getElementById('admin-payment-adjust-form');
    if (!form) return;
    document.getElementById('admin-adjust-installment-id').value = data.installmentId || '';
    document.getElementById('admin-adjust-order-id').value = data.orderId || '';
    document.getElementById('admin-adjust-amount').value = data.amount == null ? '' : data.amount;
    document.getElementById('admin-adjust-due-date').value = data.dueDate || '';
    document.getElementById('admin-adjust-status').value = data.status === 'paid' || data.status === 'refunded' ? '' : (data.status || '');
    document.getElementById('admin-adjust-reason').value = '';
    form.style.display = 'block';
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  async function applyPaymentAdjustment() {
    if (PAYMENT_ADMIN_BUSY) return;
    var reason = document.getElementById('admin-adjust-reason').value.trim();
    var installmentId = document.getElementById('admin-adjust-installment-id').value;
    if (!installmentId) {
      showToast('Selecione uma parcela para ajustar.', 'error');
      return;
    }
    if (reason.length < 5) {
      showToast('Informe uma justificativa de ao menos 5 caracteres.', 'error');
      return;
    }
    PAYMENT_ADMIN_BUSY = true;
    var submit = document.getElementById('admin-adjust-submit');
    if (submit) submit.disabled = true;
    try {
      var amountRaw = document.getElementById('admin-adjust-amount').value;
      var dueDateRaw = document.getElementById('admin-adjust-due-date').value;
      var statusRaw = document.getElementById('admin-adjust-status').value;
      var result = await adminRpc(PAYMENT_ADMIN_RPCS.adjust, {
        p_installment_id: installmentId,
        p_amount: amountRaw === '' ? null : Number(amountRaw),
        p_due_date: dueDateRaw || null,
        p_status: statusRaw || null,
        p_reason: reason
      });
      if (result && result.audited !== true) {
        throw new Error('O servidor não confirmou o registro de auditoria da correção.');
      }
      showToast('Correção aplicada e auditada no servidor.', 'success');
      await reloadPaymentAdmin();
      var form = document.getElementById('admin-payment-adjust-form');
      if (form) form.style.display = 'none';
    } catch (err) {
      showToast('Erro ao ajustar parcela: ' + (err && err.message ? err.message : 'falha desconhecida'), 'error');
    } finally {
      PAYMENT_ADMIN_BUSY = false;
      if (submit) submit.disabled = false;
    }
  }

  async function loadPaymentOverview() {
    var rows = await adminRpc(PAYMENT_ADMIN_RPCS.overview, { p_order_id: null });
    PAYMENT_ADMIN_ROWS = Array.isArray(rows) ? rows : [];
    renderPaymentOverview();
    return PAYMENT_ADMIN_ROWS;
  }

  async function selectPaymentOrder(orderId) {
    if (!orderId) return;
    PAYMENT_ADMIN_ORDER_ID = orderId;
    adminPaymentStatus('Consultando detalhes e histórico no servidor…', false);
    try {
      var detailsRes = await adminRpc(PAYMENT_ADMIN_RPCS.details, { p_order_id: orderId });
      var historyRes = await adminRpc(PAYMENT_ADMIN_RPCS.history, { p_order_id: orderId });
      renderPaymentDetails(detailsRes);
      renderPaymentHistory(historyRes);
      adminPaymentStatus('Detalhes carregados do servidor.', false);
    } catch (err) {
      renderPaymentDetails(null);
      renderPaymentHistory(null);
      adminPaymentStatus((err && err.message) ? err.message : 'Não foi possível consultar os detalhes.', true);
    }
  }

  async function searchPaymentOrder() {
    var input = document.getElementById('admin-payment-order-code');
    var term = input ? input.value.trim() : '';
    if (!term) {
      PAYMENT_ADMIN_ORDER_ID = null;
      renderPaymentDetails(null);
      renderPaymentHistory(null);
      var form = document.getElementById('admin-payment-adjust-form');
      if (form) form.style.display = 'none';
      adminPaymentStatus('Filtro limpo. Visão geral recarregada.', false);
      return;
    }
    try {
      if (!PAYMENT_ADMIN_ROWS.length) await loadPaymentOverview();
      var needle = term.toLowerCase();
      var match = PAYMENT_ADMIN_ROWS.find(function (row) {
        return String(row.order_code || '').toLowerCase() === needle ||
               String(row.order_id || '').toLowerCase() === needle;
      });
      if (!match) {
        adminPaymentStatus('Nenhum pedido encontrado para este código ou ID.', true);
        return;
      }
      await selectPaymentOrder(match.order_id);
    } catch (err) {
      adminPaymentStatus((err && err.message) ? err.message : 'Não foi possível consultar pagamentos.', true);
    }
  }

  async function reloadPaymentAdmin() {
    adminPaymentStatus('Carregando visão geral de pagamentos…', false);
    try {
      await loadPaymentOverview();
      if (PAYMENT_ADMIN_ORDER_ID) await selectPaymentOrder(PAYMENT_ADMIN_ORDER_ID);
      else adminPaymentStatus('Visão geral carregada do servidor.', false);
    } catch (err) {
      adminPaymentStatus((err && err.message) ? err.message : 'Não foi possível carregar pagamentos.', true);
    }
  }

  function initPaymentAdminPanel() {
    if (!adminPaymentPanel()) return;
    if (window.AdminAuth && window.AdminAuth.isAuthenticated() === false) {
      adminPaymentStatus('Entre com uma conta administrativa para consultar pagamentos.', true);
      return;
    }
    reloadPaymentAdmin();
  }

  /* ------------------------------------------------------------
     Inicialização Global e Event Listeners
     ------------------------------------------------------------ */
  function init() {
    setupAdmCustomSelects();
    setupSubtabs();
    // Pagamentos/parcelas: sem montagem aqui — é da futura aba
    // Financeiro (Max, 15/12/2026). Ver bloco acima.

    // 1. Navegação por abas principais
    document.querySelectorAll('.nav-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (this.hidden || this.classList.contains('nav-tab--disabled') || this.getAttribute('aria-disabled') === 'true') {
          return;
        }

        document.querySelectorAll('.nav-tab').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

        this.classList.add('active');
        var targetId = this.dataset.tab;
        var targetContent = document.getElementById(targetId);
        if (targetContent) targetContent.classList.add('active');
        saveNavigationState();
        updateAdminHeader();
      });
    });
    document.addEventListener('click', function (event) {
      if (event.target.closest('.subtab-btn, .partners-subtab-btn, .lodging-subtab-btn, .nav-subtab')) {
        window.setTimeout(updateAdminHeader, 0);
      }
    });
    restoreNavigationState();
    updateAdminHeader();

    // 2. Login Supabase + MFA

    var formLogin = document.getElementById('form-login');
    if (formLogin) {
      formLogin.addEventListener('submit', async function (e) {
        e.preventDefault();
        var email = document.getElementById('login-email').value;
        var password = document.getElementById('login-password').value;
        var submitBtn = document.getElementById('btn-login-submit');

        try {
          submitBtn.disabled = true;
          submitBtn.textContent = 'Autenticando...';
          var loginResult = await window.AdminAuth.login(email, password);
          if (!loginResult.mfaRequired) showToast('Login realizado com sucesso!', 'success');
        } catch (err) {
          showToast(err.message || 'Erro ao realizar login.', 'error');
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Acessar Painel';
        }
      });
    }

    var formLoginMfa = document.getElementById('form-login-mfa');
    if (formLoginMfa) {
      formLoginMfa.addEventListener('submit', async function (e) {
        e.preventDefault();
        var code = document.getElementById('login-mfa-code').value;
        var submitBtn = document.getElementById('btn-login-mfa-submit');
        try {
          submitBtn.disabled = true;
          submitBtn.textContent = 'Confirmando...';
          await window.AdminAuth.verifyMfa(code);
          document.getElementById('login-mfa-code').value = '';
          showToast('Login realizado com sucesso!', 'success');
        } catch (err) {
          showToast(err.message || 'Código incorreto.', 'error');
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Confirmar código';
        }
      });
      document.getElementById('btn-login-mfa-cancel').addEventListener('click', function () {
        window.AdminAuth.logout();
      });
    }

    // 3. Logout
    var btnLogout = document.getElementById('btn-logout');
    if (btnLogout) {
      btnLogout.addEventListener('click', function () {
        if (confirm('Deseja realmente sair do painel administrativo?')) {
          window.AdminAuth.logout();
          showToast('Sessão encerrada.', 'info');
        }
      });
    }

    // 4. Salvar / Criar Pacote (Modal)
    var btnAddPkg = document.getElementById('btn-add-package');
    if (btnAddPkg) {
      btnAddPkg.addEventListener('click', function () {
        showToast('A criação de novos pacotes está suspensa.', 'info');
      });
    }

    var packageImageFile = document.getElementById('modal-pkg-image-file');
    if (packageImageFile) {
      packageImageFile.addEventListener('change', function () {
        var file = this.files && this.files[0];
        if (packagePreviewObjectUrl) URL.revokeObjectURL(packagePreviewObjectUrl);
        packagePreviewObjectUrl = file ? URL.createObjectURL(file) : null;
        setPackageImagePreview(packagePreviewObjectUrl);
      });
    }

    var btnRemovePkgImage = document.getElementById('btn-remove-pkg-image');
    if (btnRemovePkgImage) {
      btnRemovePkgImage.addEventListener('click', function () {
        var imgInput = document.getElementById('modal-pkg-image');
        var fileInput = document.getElementById('modal-pkg-image-file');
        var preview = document.getElementById('modal-pkg-image-preview');
        if (packagePreviewObjectUrl) {
          URL.revokeObjectURL(packagePreviewObjectUrl);
          packagePreviewObjectUrl = null;
        }
        if (imgInput) imgInput.value = '';
        if (fileInput) fileInput.value = '';
        if (preview) {
          preview.removeAttribute('src');
          preview.src = '';
          preview.style.display = 'none';
        }
        updateRemovePackagePhotoVisibility();
        showToast('Foto removida. Salve o pacote para confirmar.', 'info');
      });
    }

    var formPkg = document.getElementById('form-package-edit');
    if (formPkg) {
      formPkg.addEventListener('submit', async function (e) {
        e.preventDefault();

        var submitBtn = formPkg.querySelector('button[type="submit"]');
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = 'Salvando...';
        }

        var imgInput = document.getElementById('modal-pkg-image');
        var imageFileInput = document.getElementById('modal-pkg-image-file');
        var updates = {
          name: document.getElementById('modal-pkg-name').value.trim(),
          image_url: imgInput ? imgInput.value.trim() : ''
        };
        var editingPackage = currentEditingPackageId && window.AdminStore.packages.find(function (pkg) {
          return pkg.id === currentEditingPackageId;
        });
        var submittedPrice = parseFloat(document.getElementById('modal-pkg-price').value) || 0;
        if (editingPackage && Number(editingPackage.base_price) !== submittedPrice) {
          updates.base_price = submittedPrice;
        }

        try {
          if (currentEditingPackageId) {
            var imageFile = imageFileInput && imageFileInput.files && imageFileInput.files[0];
            if (imageFile) {
              if (!imageFile.type || !imageFile.type.startsWith('image/')) throw new Error('Selecione um arquivo de imagem válido.');
              if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(currentEditingPackageId)) {
                throw new Error('O pacote não possui UUID válido para armazenar a imagem.');
              }
              var storageClient = window.AdminAuth && window.AdminAuth.getClient();
              var authSession = window.AdminAuth && window.AdminAuth.session;
              if (!storageClient || !authSession || !authSession.user) throw new Error('É necessário autenticar uma sessão para enviar a imagem.');
              var extension = (imageFile.name.split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '');
              var allowedExtensions = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'];
              if (!allowedExtensions.includes(extension)) throw new Error('Use uma imagem JPG, PNG, WebP, GIF ou AVIF.');
              var imagePath = 'pacotes/' + currentEditingPackageId + '-' + Date.now() + '.' + extension;
              var uploadResult = await storageClient.storage.from('event-media').upload(imagePath, imageFile, { upsert: true });
              if (uploadResult.error) throw new Error('Falha ao enviar imagem: ' + uploadResult.error.message);
              var publicUrlResult = storageClient.storage.from('event-media').getPublicUrl(imagePath);
              var publicUrl = publicUrlResult && publicUrlResult.data && publicUrlResult.data.publicUrl;
              if (!publicUrl) throw new Error('O Storage não retornou a URL pública da imagem.');
              updates.image_url = publicUrl;
              if (imgInput) imgInput.value = publicUrl;
            }
            await window.AdminStore.updatePackage(currentEditingPackageId, updates);
            showToast('Pacote atualizado com sucesso!', 'success');
          } else throw new Error('A criação de novos pacotes está suspensa.');
          closePackageModal();
          renderPackages();
          renderServicesCentral();
        } catch (err) {
          showToast('Erro ao salvar pacote: ' + err.message, 'error');
        } finally {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Salvar';
          }
        }
      });
    }

    var btnClosePkgModal = document.getElementById('btn-close-pkg-modal');
    if (btnClosePkgModal) btnClosePkgModal.addEventListener('click', closePackageModal);
    var btnCancelPkgModal = document.getElementById('btn-cancel-pkg-modal');
    if (btnCancelPkgModal) btnCancelPkgModal.addEventListener('click', closePackageModal);

    // 5. Salvar / Criar Serviço Central
    var btnAddSrv = document.getElementById('btn-add-service');
    if (btnAddSrv) {
      btnAddSrv.addEventListener('click', function () {
        openNewServiceModal();
      });
    }

    var serviceImageFile = document.getElementById('modal-srv-image-file');
    if (serviceImageFile) {
      serviceImageFile.addEventListener('change', function () {
        var file = this.files && this.files[0];
        if (servicePreviewObjectUrl) {
          URL.revokeObjectURL(servicePreviewObjectUrl);
          servicePreviewObjectUrl = null;
        }
        if (!file) {
          var currentUrl = document.getElementById('modal-srv-image');
          setServiceImagePreview(currentUrl ? currentUrl.value : '');
          setServiceImageStatus('', false);
          return;
        }
        if (!file.type || ALLOWED_SERVICE_IMAGE_MIMES.indexOf(file.type.toLowerCase()) === -1) {
          this.value = '';
          setServiceImageStatus('Formato inválido. Use JPG, PNG, WebP, GIF ou AVIF.', true);
          showToast('Formato inválido. Use JPG, PNG, WebP, GIF ou AVIF.', 'error');
          return;
        }
        if (file.size > MAX_SERVICE_IMAGE_BYTES) {
          this.value = '';
          setServiceImageStatus('Arquivo excede o limite máximo de 5 MB.', true);
          showToast('A imagem deve ter no máximo 5 MB.', 'error');
          return;
        }
        servicePreviewObjectUrl = URL.createObjectURL(file);
        setServiceImagePreview(servicePreviewObjectUrl);
        setServiceImageStatus('', false);
      });
    }

    var btnRemoveSrvImage = document.getElementById('btn-remove-srv-image');
    if (btnRemoveSrvImage) {
      btnRemoveSrvImage.addEventListener('click', function () {
        var imgInput = document.getElementById('modal-srv-image');
        var fileInput = document.getElementById('modal-srv-image-file');
        var preview = document.getElementById('modal-srv-image-preview');
        if (servicePreviewObjectUrl) {
          URL.revokeObjectURL(servicePreviewObjectUrl);
          servicePreviewObjectUrl = null;
        }
        if (imgInput) imgInput.value = '';
        if (fileInput) fileInput.value = '';
        if (preview) {
          preview.removeAttribute('src');
          preview.src = '';
          preview.style.display = 'none';
        }
        updateRemoveServicePhotoVisibility();
        setServiceImageStatus('', false);
        showToast('Foto removida. Salve o item para confirmar.', 'info');
      });
    }

    var formSrv = document.getElementById('form-service-edit');
    if (formSrv) {
      formSrv.addEventListener('submit', async function (e) {
        e.preventDefault();

        var submitBtn = document.getElementById('btn-submit-srv-modal');
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = 'Salvando...';
        }

        var name = document.getElementById('modal-srv-name').value.trim();
        var desc = document.getElementById('modal-srv-desc').value.trim();
        var category = document.getElementById('modal-srv-category').value;
        var rawServicePrice = document.getElementById('modal-srv-price').value.trim();
        var price = rawServicePrice === '' ? null : parseFloat(rawServicePrice);
        var addonsInputSubmit = document.getElementById('modal-srv-addons');
        var inAddons = addonsInputSubmit ? addonsInputSubmit.checked : false;
        var srvImgInput = document.getElementById('modal-srv-image');
        var srvFileInput = document.getElementById('modal-srv-image-file');
        var imageFile = srvFileInput && srvFileInput.files && srvFileInput.files[0];
        var desiredImageUrl = srvImgInput && srvImgInput.value ? srvImgInput.value.trim() : null;

        var selectedPkgs = [];
        document.querySelectorAll('.modal-srv-pkg-cb:checked').forEach(function (cb) {
          selectedPkgs.push(cb.value);
        });
        // Fallback defensivo para checkboxes estáticas se houver
        if (selectedPkgs.length === 0) {
          ['experience', 'confort', 'essencial', 'monte'].forEach(function (code) {
            var cb = document.getElementById('modal-srv-pkg-' + code);
            if (cb && cb.checked) selectedPkgs.push(code);
          });
        }

        try {
          var editingSrv = currentEditingServiceId
            ? window.AdminStore.services.find(function (s) { return s.id === currentEditingServiceId; })
            : null;
          if (selectedPkgs.length === 0 && !inAddons) {
            throw new Error('Escolha um pacote ou Adicionais.');
          }
          if (inAddons && (price === null || !Number.isFinite(price) || price <= 0)) {
            throw new Error('Informe o preço em Adicionais.');
          }
          var saleMode = inAddons ? 'avulso' : 'incluso';
          var isActive = true;
          var showOnSite = true;
          var oldImageUrl = editingSrv && editingSrv.image_url ? editingSrv.image_url : null;

          if (imageFile) {
            if (!imageFile.type || ALLOWED_SERVICE_IMAGE_MIMES.indexOf(imageFile.type.toLowerCase()) === -1) {
              throw new Error('Formato de imagem inválido. Use JPG, PNG, WebP, GIF ou AVIF.');
            }
            if (imageFile.size > MAX_SERVICE_IMAGE_BYTES) {
              throw new Error('A imagem excede o limite máximo de 5 MB.');
            }
          }

          var targetAddonId = currentEditingServiceId;
          var isDemo = window.AdminAuth && window.AdminAuth.isDemo;

          if (!targetAddonId) {
            var order = window.AdminStore.services.length + 1;
            var createdSrv = await window.AdminStore.addService(name, category, order, selectedPkgs, price, false, desc, isActive, null, showOnSite, saleMode);
            targetAddonId = createdSrv && createdSrv.id;
          }

          var newUploadedPath = null;
          var newPublicUrl = desiredImageUrl;

          if (imageFile) {
            if (isDemo) {
              newPublicUrl = servicePreviewObjectUrl || '';
            } else {
              if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(targetAddonId || '')) {
                throw new Error('O item não possui UUID válido para armazenar a imagem.');
              }
              var storageClient = window.AdminAuth && window.AdminAuth.getClient();
              var authSession = window.AdminAuth && window.AdminAuth.session;
              if (!storageClient || !authSession || !authSession.user) {
                throw new Error('É necessário autenticar uma sessão para enviar a imagem.');
              }
              var extension = (imageFile.name.split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '');
              var allowedExts = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'];
              if (allowedExts.indexOf(extension) === -1) {
                throw new Error('Use uma imagem JPG, PNG, WebP, GIF ou AVIF.');
              }
              newUploadedPath = 'addons/' + targetAddonId + '-' + Date.now() + '.' + extension;
              var uploadRes = await storageClient.storage.from('event-media').upload(newUploadedPath, imageFile, {
                upsert: false,
                contentType: imageFile.type
              });
              if (uploadRes.error) {
                throw new Error('Falha ao enviar imagem: ' + uploadRes.error.message);
              }
              var urlRes = storageClient.storage.from('event-media').getPublicUrl(newUploadedPath);
              newPublicUrl = urlRes && urlRes.data && urlRes.data.publicUrl;
              if (!newPublicUrl) {
                try {
                  var rFail = await storageClient.storage.from('event-media').remove([newUploadedPath]);
                  if (rFail && rFail.error) console.error('[ORPHAN_CLEANUP_FAIL]', newUploadedPath, new Date().toISOString(), rFail.error);
                } catch (orphanErr) {
                  console.error('[ORPHAN_CLEANUP_FAIL]', newUploadedPath, new Date().toISOString(), orphanErr);
                }
                throw new Error('O Storage não retornou a URL pública da imagem.');
              }
            }
          }

          var updates = {
            name: name,
            description: desc,
            category: category
          };
          updates.is_active = isActive;
          updates.show_on_site = showOnSite;
          updates.sale_mode = saleMode;
          updates.price = price;
          updates.image_url = newPublicUrl || null;

          try {
            if (currentEditingServiceId) {
              await window.AdminStore.updateService(currentEditingServiceId, updates, selectedPkgs);
            } else if (newPublicUrl) {
              await window.AdminStore.updateService(targetAddonId, { image_url: newPublicUrl });
            }
          } catch (dbErr) {
            // Ajuste 2: Limpeza imediata de arquivo órfão no Storage se o UPDATE no banco falhar
            if (newUploadedPath && !isDemo) {
              try {
                var scOrphan = window.AdminAuth && window.AdminAuth.getClient();
                if (scOrphan) {
                  var rmOrphan = await scOrphan.storage.from('event-media').remove([newUploadedPath]);
                  if (rmOrphan && rmOrphan.error) {
                    console.error('[ORPHAN_CLEANUP_FAIL]', newUploadedPath, new Date().toISOString(), rmOrphan.error);
                  }
                }
              } catch (cleanupOrphanErr) {
                console.error('[ORPHAN_CLEANUP_FAIL]', newUploadedPath, new Date().toISOString(), cleanupOrphanErr);
              }
            }
            throw dbErr;
          }

          // Condição 1 + Ajuste 3 + Condição 2: Remoção segura da imagem antiga somente após confirmação no banco
          var expectedDbUrl = newPublicUrl || null;
          if (!isDemo && oldImageUrl && oldImageUrl !== expectedDbUrl) {
            var oldPath = extractEventMediaPath(oldImageUrl);
            if (oldPath && oldPath !== newUploadedPath) {
              try {
                var scClean = window.AdminAuth && window.AdminAuth.getClient();
                if (scClean) {
                  var confirmedService = (window.AdminStore.services || []).find(function (service) { return service.id === targetAddonId; });
                  if (confirmedService && (confirmedService.image_url || null) === expectedDbUrl) {
                    var rmOldRes = await scClean.storage.from('event-media').remove([oldPath]);
                    if (rmOldRes && rmOldRes.error) {
                      console.error('[OLD_IMAGE_CLEANUP_FAIL]', oldPath, new Date().toISOString(), rmOldRes.error);
                    }
                  }
                }
              } catch (oldCleanupErr) {
                console.error('[OLD_IMAGE_CLEANUP_FAIL]', oldPath, new Date().toISOString(), oldCleanupErr);
              }
            }
          }

          showToast(currentEditingServiceId ? 'Serviço atualizado com sucesso!' : 'Serviço cadastrado com sucesso!', 'success');

          closeServiceModal();
          renderPackages();
          renderServicesCentral();
        } catch (err) {
          showToast('Erro ao salvar serviço: ' + err.message, 'error');
        } finally {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Salvar e Confirmar';
          }
        }
      });
    }

    var btnCloseSrvModal = document.getElementById('btn-close-srv-modal');
    if (btnCloseSrvModal) btnCloseSrvModal.addEventListener('click', closeServiceModal);
    var btnCancelSrvModal = document.getElementById('btn-cancel-srv-modal');
    if (btnCancelSrvModal) btnCancelSrvModal.addEventListener('click', closeServiceModal);
    var addonsDestination = document.getElementById('modal-srv-addons');
    if (addonsDestination) addonsDestination.addEventListener('change', syncServiceDestination);
    var btnDeleteSrvModal = document.getElementById('btn-delete-srv-modal');
    if (btnDeleteSrvModal) {
      btnDeleteSrvModal.addEventListener('click', async function () {
        if (!currentEditingServiceId) return;
        var srv = window.AdminStore.services.find(function (item) { return item.id === currentEditingServiceId; });
        var name = srv ? srv.name : 'este item';
        var confirmed = window.AdminNav && typeof window.AdminNav.confirmAction === 'function'
          ? await window.AdminNav.confirmAction({
              title: 'Excluir item?',
              description: '"' + name + '" sai do sistema de vez e o nome fica livre. Para só tirar do site, use Desativar.',
              confirmLabel: 'Sim, excluir'
            })
          : false;
        if (!confirmed) return;
        try {
          await window.AdminStore.deleteService(currentEditingServiceId);
          showToast('Item excluído.', 'success');
          closeServiceModal();
          renderPackages();
          renderServicesCentral();
        } catch (err) {
          showToast('Erro ao excluir: ' + err.message, 'error');
        }
      });
    }

    // 6. Atualização Automática quando Store mudar
    if (window.AdminStore) {
      window.AdminStore.subscribe(function () {
        renderPackages();
        renderServicesCentral();
      });
    }

    // 7. Inicializar Auth e primeiro render
    if (window.AdminAuth) {
      window.AdminAuth.init().then(() => {
        renderPackages();
        renderServicesCentral();
        // Pagamentos/parcelas não montam aqui: futura aba Financeiro.
      });
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
