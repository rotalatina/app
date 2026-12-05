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

  function formatBRL(val) {
    if (val === null || val === undefined || isNaN(val)) return 'R$ 0,00';
    return Number(val).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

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
      var badgeHtml = pkg.badge ? `<span class="badge badge--gold">${pkg.badge}</span>` : '';
      var lodgingHtml = pkg.includes_lodging
        ? `<span class="pill pill--blue">Hospedagem Inclusa</span>`
        : `<span class="pill pill--gray">Sem Hospedagem</span>`;

      // Inclusões deste pacote pela fonte única
      var activeItems = window.AdminStore.getPackageItems(pkg.code).filter(it => it.included);

      var inclusionsHtml = activeItems.map(function (s) {
        var priceTag = s.price ? `<span class="pill pill--gold" style="font-size: 0.7rem; margin-left: auto;">+ ${formatBRL(s.price)}</span>` : '';
        return `<li class="inc-item" style="display: flex; align-items: center; justify-content: space-between;"><span style="display: flex; align-items: center; gap: 0.4rem;"><span class="inc-check">✓</span> <span>${s.label}</span></span> ${priceTag}</li>`;
      }).join('');

      var imgHtml = pkg.image_url ? `
        <div class="package-card__thumb" style="height: 120px; border-radius: 8px; overflow: hidden; margin-bottom: 0.85rem; background: #070B14;">
          <img src="${pkg.image_url}" alt="${pkg.name}" style="width: 100%; height: 100%; object-fit: cover;" onerror="this.parentElement.style.display='none'">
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
          <div style="font-size: 0.78rem; color: var(--text-muted); margin-top: 0.4rem;">
            Status: <strong style="color: var(--success);">Ativo na Vitrine</strong>
          </div>
        </div>

        <div class="package-card__footer" onclick="event.stopPropagation();">
          <div class="btn-group-reorder">
            <button type="button" class="btn btn--icon btn--sm btn-move-up" data-id="${pkg.id}" ${index === 0 ? 'disabled' : ''} title="Mover para cima">↑</button>
            <button type="button" class="btn btn--icon btn--sm btn-move-down" data-id="${pkg.id}" ${index === pkgs.length - 1 ? 'disabled' : ''} title="Mover para baixo">↓</button>
          </div>
          <button type="button" class="btn btn--primary btn--sm btn-edit-package" data-id="${pkg.id}">
            <span class="btn__icon">✏</span> Editar Pacote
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
      originNote.textContent = origin === 'preview'
        ? 'Modo Preview: itens e preços exibidos vêm de dados locais, não do catálogo ao vivo.'
        : (origin === 'supabase-somente-leitura'
          ? 'Fonte: catálogo oficial ao vivo (somente leitura).'
          : (origin === 'supabase-leitura-escrita' ? 'Fonte: catálogo oficial ao vivo (leitura e escrita).' : ''));
    }

    if (srvs.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-secondary); padding: 2rem;">Nenhum item administrável no catálogo.</td></tr>`;
      return;
    }

    srvs.forEach(function (srv) {
      var tr = document.createElement('tr');
      var isActive = srv.is_active !== false;
      var showOnSite = srv.show_on_site === true;
      var published = isActive && showOnSite;
      tr.className = 'matrix-row' + (isActive ? '' : ' matrix-row--inactive');
      tr.setAttribute('draggable', 'true');
      tr.dataset.id = srv.id;

      var isPackageItemOnly = srv.source === 'package_item' || srv.entity_type === 'package_item';
      var priceHtml = (srv.price !== null && srv.price !== undefined && Number(srv.price) > 0)
        ? `<strong style="color: var(--gold-primary);">${formatBRL(srv.price)}</strong>`
        : `<span style="color: var(--text-muted); font-size: 0.8rem;">Sem preço avulso</span>`;
      if (isPackageItemOnly) priceHtml += `<div style="font-size:0.72rem;color:var(--text-muted);">Não vendável</div>`;

      /* OS 84691 — os dois controles continuam disponíveis para TODOS os itens. */
      var statusHtml = isActive
        ? `<button type="button" class="btn-toggle-srv-active" data-id="${srv.id}" title="Clique para desativar" style="border: none; background: rgba(34, 197, 94, 0.15); color: #22c55e; padding: 3px 8px; border-radius: 12px; font-size: 0.75rem; font-weight: 600; cursor: pointer;">Ativo</button>`
        : `<button type="button" class="btn-toggle-srv-active" data-id="${srv.id}" title="Clique para ativar" style="border: none; background: rgba(148, 163, 184, 0.15); color: #94a3b8; padding: 3px 8px; border-radius: 12px; font-size: 0.75rem; font-weight: 600; cursor: pointer;">Inativo</button>`;
      var siteHtml = showOnSite
        ? `<button type="button" class="btn-toggle-srv-site" data-id="${srv.id}" title="Clique para remover do site" style="border: none; background: rgba(212,175,55,0.16); color: #F4C400; padding: 3px 8px; border-radius: 12px; font-size: 0.75rem; font-weight: 600; cursor: pointer;">Sim</button>`
        : `<button type="button" class="btn-toggle-srv-site" data-id="${srv.id}" title="Clique para publicar no site" style="border: none; background: rgba(148, 163, 184, 0.15); color: #94a3b8; padding: 3px 8px; border-radius: 12px; font-size: 0.75rem; font-weight: 600; cursor: pointer;">Não</button>`;

      var publicationHtml = '';
      if (showOnSite && !isActive) {
        publicationHtml = `<div style="margin-top:6px;font-size:0.72rem;color:#fca5a5;font-weight:600;">Site marcado, mas o item NÃO está publicado (Item Ativo desligado).</div>`;
      } else if (published) {
        publicationHtml = `<div style="margin-top:6px;font-size:0.72rem;color:#22c55e;">Publicado no site</div>`;
      }

      var pkgBadges = pkgs.map(function (pkg) {
        var isInc = window.AdminStore.isServiceIncludedInPackage(pkg.code, srv.name);
        if (isInc) {
          return `<span class="pill pill--blue" style="font-size: 0.72rem; margin-right: 4px; margin-bottom: 2px;">${pkg.name}</span>`;
        }
        return '';
      }).filter(Boolean).join('');

      var formattedName = (srv.name || '').replace(/\n/g, '<br>');
      var thumbHtml = srv.image_url
        ? `<img src="${srv.image_url}" alt="" style="width:36px;height:36px;object-fit:cover;border-radius:6px;border:1px solid rgba(255,255,255,0.15);flex-shrink:0;" onerror="this.style.display='none'">`
        : '';

      tr.innerHTML = `
        <td class="services-sticky-name">
          <div style="display: flex; align-items: flex-start; gap: 0.5rem;">
            <span class="drag-handle" title="Arrastar e soltar para reordenar">⠿</span>
            ${thumbHtml}
            <div style="flex: 1; min-width: 0;">
              <div class="srv-name-clickable" data-id="${srv.id}" title="Toque ou clique para editar" style="font-weight: 600; color: #FFF; line-height: 1.35; cursor: pointer;">${formattedName}</div>
              ${srv.description ? `<div style="font-size: 0.78rem; color: var(--text-secondary); margin-top: 2px;">${srv.description.replace(/\n/g, '<br>')}</div>` : ''}
            </div>
          </div>
        </td>
        <td><span class="badge badge--category badge--cat-${srv.category}">${srv.category}</span></td>
        <td>${priceHtml}</td>
        <td style="text-align: center;">${statusHtml}<div style="margin-top:4px;">${siteHtml}</div>${publicationHtml}</td>
        <td>${isPackageItemOnly ? '<span class="pill" style="font-size: 0.72rem; color: #F59E0B; border: 1px solid rgba(245,158,11,0.35); background: rgba(245,158,11,0.08);">Não vendável</span>' : (pkgBadges || '<span class="pill" style="font-size: 0.72rem; color: #94a3b8; border: 1px dashed #475569; background: rgba(255,255,255,0.03);">Avulso / Catálogo</span>')}</td>
        <td style="text-align: right; white-space: nowrap;">
          <button type="button" class="btn btn--ghost btn--sm btn-del-srv-central" data-id="${srv.id}" data-name="${srv.name}" title="Desativar e ocultar do site" style="color: #EF4444;">🗑</button>
          <button type="button" class="btn btn--ghost btn--sm btn-edit-srv-central" data-id="${srv.id}" title="Editar item">✏</button>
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

    document.querySelectorAll('.btn-toggle-srv-active').forEach(function (btn) {
      btn.addEventListener('click', async function (e) {
        e.stopPropagation();
        var id = this.dataset.id;
        try {
          await window.AdminStore.toggleServiceActive(id);
          showToast('Status do item atualizado!', 'success');
          renderPackages();
          renderServicesCentral();
        } catch (err) {
          showToast('Erro ao alternar status: ' + err.message, 'error');
        }
      });
    });

    document.querySelectorAll('.btn-toggle-srv-site').forEach(function (btn) {
      btn.addEventListener('click', async function (e) {
        e.stopPropagation();
        var id = this.dataset.id;
        try {
          if (!window.AdminStore.toggleServiceSite) throw new Error('Publicação de site indisponível.');
          await window.AdminStore.toggleServiceSite(id);
          showToast('Publicação no site atualizada!', 'success');
          renderPackages();
          renderServicesCentral();
        } catch (err) {
          showToast('Erro ao alternar publicação no site: ' + err.message, 'error');
        }
      });
    });

    document.querySelectorAll('.btn-edit-srv-central').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openServiceModal(this.dataset.id);
      });
    });

    document.querySelectorAll('.btn-del-srv-central').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var id = this.dataset.id;
        var name = this.dataset.name;
        if (confirm(`Deseja realmente desativar "${name}" e ocultá-lo do site? Os vínculos históricos serão preservados.`)) {
          try {
            await window.AdminStore.deleteService(id);
            showToast(`Serviço "${name}" desativado e oculto do site.`, 'success');
            renderPackages();
            renderServicesCentral();
          } catch (err) {
            showToast('Erro ao excluir serviço: ' + err.message, 'error');
          }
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
      if (title) title.textContent = `Editar Pacote: ${pkg.name}`;
      if (submitBtn) submitBtn.textContent = 'Salvar Alterações';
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
      label.style.cssText = 'display: flex; align-items: center; gap: 0.4rem; font-size: 0.85rem; cursor: pointer;';
      label.innerHTML = `
        <input type="checkbox" class="modal-srv-pkg-cb" value="${pkg.code}" ${isChecked ? 'checked' : ''}>
        <span>${pkg.name}</span>
      `;
      container.appendChild(label);
    });
  }

  function openServiceModal(serviceId) {
    var srv = window.AdminStore.services.find(s => s.id === serviceId);
    if (!srv) return;

    currentEditingServiceId = serviceId;
    var title = document.getElementById('modal-srv-title');
    if (title) title.textContent = 'Editar Item';

    document.getElementById('modal-srv-name').value = srv.name || '';
    document.getElementById('modal-srv-desc').value = srv.description || '';
    document.getElementById('modal-srv-category').value = srv.category || 'experiencia';
    document.getElementById('modal-srv-price').value = (srv.price !== null && srv.price !== undefined) ? srv.price : '';
    var saleModeInput = document.getElementById('modal-srv-sale-mode');
    if (saleModeInput) saleModeInput.value = srv.sale_mode === 'incluso' ? 'incluso' : 'avulso';
    var activeInput = document.getElementById('modal-srv-active');
    if (activeInput) activeInput.checked = srv.is_active !== false;
    var siteInput = document.getElementById('modal-srv-site');
    if (siteInput) siteInput.checked = srv.show_on_site === true;
    /* OS 84691 — nenhum campo é bloqueado por exclusão ou classificação. */
    ['modal-srv-name', 'modal-srv-desc', 'modal-srv-price', 'modal-srv-category', 'modal-srv-sale-mode', 'modal-srv-active', 'modal-srv-site'].forEach(function (id) {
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

    var modal = document.getElementById('modal-service-edit');
    if (modal) modal.classList.add('modal--open');
  }

  function openNewServiceModal(preSelectedPkgCode) {
    currentEditingServiceId = null;
    var title = document.getElementById('modal-srv-title');
    if (title) title.textContent = '+ Novo Benefício / Serviço';

    document.getElementById('modal-srv-name').value = '';
    document.getElementById('modal-srv-desc').value = '';
    document.getElementById('modal-srv-category').value = 'experiencia';
    document.getElementById('modal-srv-price').value = '';
    var saleModeInputNew = document.getElementById('modal-srv-sale-mode');
    if (saleModeInputNew) saleModeInputNew.value = 'avulso';
    var activeInput = document.getElementById('modal-srv-active');
    if (activeInput) activeInput.checked = true;
    var siteInputNew = document.getElementById('modal-srv-site');
    if (siteInputNew) siteInputNew.checked = false;
    var submitModalNew = document.getElementById('btn-submit-srv-modal');
    if (submitModalNew) submitModalNew.disabled = false;
    ['modal-srv-name', 'modal-srv-desc', 'modal-srv-price', 'modal-srv-category', 'modal-srv-sale-mode', 'modal-srv-active', 'modal-srv-site'].forEach(function (id) {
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

    var modal = document.getElementById('modal-service-edit');
    if (modal) modal.classList.add('modal--open');
  }

  function closeServiceModal() {
    var modal = document.getElementById('modal-service-edit');
    if (modal) modal.classList.remove('modal--open');
    if (servicePreviewObjectUrl) {
      URL.revokeObjectURL(servicePreviewObjectUrl);
      servicePreviewObjectUrl = null;
    }
    currentEditingServiceId = null;
  }

  /* ------------------------------------------------------------
     OS 84719 — Pagamentos e parcelas nas telas existentes
     Integração somente com RPCs oficiais; permissões e auditoria
     continuam sendo aplicadas no backend.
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
    setupSubtabs();
    initPaymentAdminPanel();

    // 1. Navegação por abas principais
    document.querySelectorAll('.nav-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (this.classList.contains('nav-tab--disabled') || this.getAttribute('aria-disabled') === 'true') {
          return;
        }

        document.querySelectorAll('.nav-tab').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

        this.classList.add('active');
        var targetId = this.dataset.tab;
        var targetContent = document.getElementById(targetId);
        if (targetContent) targetContent.classList.add('active');
        saveNavigationState();
      });
    });
    restoreNavigationState();

    // 2. Login Demo e Supabase
    var btnDemo = document.getElementById('btn-login-demo');
    if (btnDemo) {
      btnDemo.addEventListener('click', function () {
        window.AdminAuth.loginDemo();
        showToast('Acesso em modo de demonstração ativado.', 'info');
      });
    }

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
          await window.AdminAuth.login(email, password);
          showToast('Login realizado com sucesso!', 'success');
        } catch (err) {
          showToast(err.message || 'Erro ao realizar login.', 'error');
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Acessar Painel';
        }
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
            submitBtn.textContent = currentEditingPackageId ? 'Salvar Alterações' : 'Criar Pacote';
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
        setServiceImageStatus('Prévia pronta. Salve o item para enviar a imagem.', false);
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
        setServiceImageStatus('Foto marcada para remoção. Salve para confirmar.', false);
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
        var saleModeInputValue = document.getElementById('modal-srv-sale-mode');
        var saleMode = saleModeInputValue && saleModeInputValue.value === 'incluso' ? 'incluso' : 'avulso';
        var rawServicePrice = document.getElementById('modal-srv-price').value.trim();
        var price = rawServicePrice === '' ? null : parseFloat(rawServicePrice);
        var activeInput = document.getElementById('modal-srv-active');
        var isActive = activeInput ? activeInput.checked : true;
        var siteInputSubmit = document.getElementById('modal-srv-site');
        var showOnSite = siteInputSubmit ? siteInputSubmit.checked : false;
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
        initPaymentAdminPanel();
      });
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
