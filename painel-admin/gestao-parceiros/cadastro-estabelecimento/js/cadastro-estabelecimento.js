/* ============================================================
   CADASTRO DE ESTABELECIMENTO — V2.2
   Pousadas: Triagem Sistema de Hospedagem, Horários 11h/16h,
   Tabela Geral de Preços, Acomodações e Quartos com Fotos e Duplicação,
   Unidades Físicas Automáticas e Salvamento de Rascunho
   ============================================================ */
(function (global) {
  'use strict';

  var roomCounter = 0;
  var selectedPhotos = [];
  var ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];
  var MAX_PHOTO_BYTES = 5 * 1024 * 1024;
  var MAX_ROOM_PHOTOS = 8;
  var MAX_UNIT_PHOTOS = 8;
  var MAX_GENERAL_PHOTOS = 12;
  var MIN_EXTERNAL_PHOTOS = 3;

  function photoLimitMessage(limit) {
    return 'Máximo de ' + limit + ' fotos aqui. Remova o excesso para continuar.';
  }
  function addPhotosWithLimit(list, files, limit, boxEl) {
    var rejected = 0;
    Array.from(files || []).forEach(function (file) {
      var check = validatePhotoFile(file);
      if (!check.valid) { rejected++; return; }
      if (list.length >= limit) { rejected++; return; }
      list.push(file);
    });
    if (boxEl) {
      var msg = boxEl.querySelector('.gp-photo-limit-msg');
      if (!msg) {
        msg = document.createElement('p');
        msg.className = 'gp-photo-limit-msg';
        msg.setAttribute('role', 'alert');
        boxEl.appendChild(msg);
      }
      if (rejected > 0 || list.length > limit) {
        msg.textContent = photoLimitMessage(limit) + ' Agora: ' + list.length + '.';
        msg.style.display = 'block';
        boxEl.classList.add('gp-photo-box-invalid');
      } else {
        msg.textContent = list.length + ' de ' + limit + ' fotos.';
        msg.style.display = 'block';
        boxEl.classList.remove('gp-photo-box-invalid');
      }
    }
    return rejected;
  }
  function roomBedLogic(roomDiv) {
    var capEl = roomDiv.querySelector('.gp-room-capacity-select') || roomDiv.querySelector('.gp-room-capacity-input');
    var cap = parseInt((capEl || {}).value || '0', 10) || 0;
    var sleeps = 0, beds = 0;
    // Cada linha é UMA cama (sem campo Qtd): soma linha a linha.
    roomDiv.querySelectorAll('.gp-bed-row').forEach(function (row) {
      var sel = row.querySelector('.gp-bed-type-select');
      if (sel && BED_SLEEPS[sel.value]) { sleeps += BED_SLEEPS[sel.value]; beds += 1; }
    });
    return { cap: cap, sleeps: sleeps, beds: beds, valid: beds > 0 && cap > 0 && sleeps === cap, capEl: capEl };
  }
  function markRoomLogic(roomDiv) {
    var logic = roomBedLogic(roomDiv);
    var alertEl = roomDiv.querySelector('.gp-capacity-alert');
    var bedsBox = roomDiv.querySelector('.gp-beds-builder');
    if (!logic.valid) {
      roomDiv.classList.add('gp-room-logic-invalid');
      if (logic.capEl) { logic.capEl.classList.add('gp-is-invalid'); logic.capEl.setAttribute('aria-invalid','true'); }
      if (bedsBox) bedsBox.classList.add('gp-beds-invalid');
      roomDiv.querySelectorAll('.gp-bed-type-select').forEach(function (sel) { sel.classList.add('gp-is-invalid'); sel.setAttribute('aria-invalid','true'); });
      if (alertEl) {
        alertEl.style.display = 'block';
        alertEl.textContent = logic.beds === 0
          ? 'Adicione camas: a capacidade é ' + logic.cap + ' e não há cama cadastrada.'
          : 'Não fecha: capacidade ' + logic.cap + ', camas para ' + logic.sleeps + '. Corrija para finalizar.';
      }
    } else {
      roomDiv.classList.remove('gp-room-logic-invalid');
      if (logic.capEl) { logic.capEl.classList.remove('gp-is-invalid'); logic.capEl.removeAttribute('aria-invalid'); }
      if (bedsBox) bedsBox.classList.remove('gp-beds-invalid');
      roomDiv.querySelectorAll('.gp-bed-type-select').forEach(function (sel) { sel.classList.remove('gp-is-invalid'); sel.removeAttribute('aria-invalid'); });
      if (alertEl) { alertEl.style.display = 'none'; alertEl.textContent = ''; }
    }
    return logic;
  }

  var photoScope = {};
  function previewUrl(photo) {
    return global.GPRoomInventory.imageUrl(photoScope.client, photoScope.id, photo);
  }

  function offerReattachment(thumb, photos, index, refresh) {
    var ref = photos[index];
    var name = typeof ref === 'string' ? ref : ref && (ref.path || ref.name);
    if (!name || previewUrl(ref)) return;
    var label = document.createElement('label');
    label.textContent = 'Selecionar original: ' + name;
    var picker = document.createElement('input');
    picker.type = 'file';
    picker.accept = 'image/jpeg,image/png,image/webp';
    picker.addEventListener('change', function () {
      var file = picker.files[0];
      if (!file) return;
      var check = validatePhotoFile(file);
      if (!check.valid || file.name !== name.split('/').pop()) {
        picker.setCustomValidity(check.error || 'Selecione o arquivo com o nome indicado.');
        picker.reportValidity();
        return;
      }
      photos[index] = file;
      refresh();
    });
    label.appendChild(picker);
    thumb.appendChild(label);
  }

  function validatePhotoFile(file) {
    if (!file) return { valid: false, error: 'Arquivo inválido.' };
    if (ALLOWED_MIME.indexOf(file.type) === -1) {
      return { valid: false, error: 'Formato não suportado. Use JPG, PNG ou WebP.' };
    }
    if (file.size > MAX_PHOTO_BYTES) {
      return { valid: false, error: 'Arquivo excede o limite de 5MB.' };
    }
    return { valid: true };
  }

  // ============================================================
  // CUSTOM DROPDOWNS MODERNOS (OS Nº 14)
  // Encapsulamento acessível, 4 cantos arredondados (8px),
  // contenção estrita, rolagem suave e posicionamento inteligente
  // ============================================================
  function closeAllCustomSelects(exceptWrapper) {
    if (typeof document === 'undefined') return;
    var openWrappers = document.querySelectorAll('.gp-custom-select-wrapper.is-open');
    openWrappers.forEach(function (w) {
      if (exceptWrapper && w === exceptWrapper) return;
      w.classList.remove('is-open');
      w.classList.remove('is-dropup');
      var tr = w.querySelector('.gp-custom-select-trigger');
      if (tr) tr.setAttribute('aria-expanded', 'false');
      var items = w.querySelectorAll('.gp-custom-select-option');
      items.forEach(function (it) { it.classList.remove('is-focused'); });
    });
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('click', function (e) {
      if (!e.target.closest || !e.target.closest('.gp-custom-select-wrapper')) {
        closeAllCustomSelects();
      }
    });

    window.addEventListener('resize', function () {
      closeAllCustomSelects();
    }, { passive: true });
  }

  function initCustomSelect(selectEl) {
    if (!selectEl || typeof document === 'undefined') return;
    if (selectEl.dataset && selectEl.dataset.customized === 'true') return;
    if (selectEl.parentNode && selectEl.parentNode.classList && selectEl.parentNode.classList.contains('gp-custom-select-wrapper')) return;

    var parent = selectEl.parentNode;
    if (!parent) return;

    selectEl.dataset.customized = 'true';

    // 1. Criar Wrapper Contenedor
    var wrapper = document.createElement('div');
    wrapper.className = 'gp-custom-select-wrapper';
    if (selectEl.id) {
      wrapper.classList.add('gp-wrapper-' + selectEl.id);
    }
    if (selectEl.classList.contains('gp-room-units-select')) {
      wrapper.classList.add('gp-wrapper-room-units-select');
    }

    // Inserir wrapper no DOM e mover o select para dentro dele
    parent.insertBefore(wrapper, selectEl);
    wrapper.appendChild(selectEl);

    // 2. Ocultar o select nativo com segurança acessível
    selectEl.classList.add('gp-custom-select-native');
    selectEl.setAttribute('tabindex', '-1');
    selectEl.setAttribute('aria-hidden', 'true');

    // 3. Criar o Gatilho Visível (Trigger Button)
    var trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'gp-custom-select-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');

    var triggerText = document.createElement('span');
    triggerText.className = 'gp-custom-select-trigger-text';

    var arrow = document.createElement('span');
    arrow.className = 'gp-custom-select-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.innerHTML = '▾';

    trigger.appendChild(triggerText);
    trigger.appendChild(arrow);
    wrapper.appendChild(trigger);

    // 4. Criar o Menu Dropdown Aberto (Quinas 8px nos 4 cantos e rolagem)
    var menu = document.createElement('div');
    menu.className = 'gp-custom-select-menu';
    menu.setAttribute('role', 'listbox');
    menu.setAttribute('tabindex', '-1');
    wrapper.appendChild(menu);

    var focusedIndex = -1;

    // Renderiza as opções do menu customizado a partir dos <option> nativos
    function renderCustomOptions() {
      menu.innerHTML = '';
      var options = selectEl.options || [];
      var selectedIndex = selectEl.selectedIndex >= 0 ? selectEl.selectedIndex : 0;
      var selectedOpt = options[selectedIndex] || null;
      triggerText.textContent = selectedOpt ? selectedOpt.text : 'Selecione...';

      for (var i = 0; i < options.length; i++) {
        (function (opt, idx) {
          var item = document.createElement('div');
          item.className = 'gp-custom-select-option';
          item.setAttribute('role', 'option');
          item.setAttribute('data-value', opt.value);

          var isSelected = (opt.selected || selectEl.value === opt.value);
          if (isSelected) {
            item.classList.add('is-selected');
            item.setAttribute('aria-selected', 'true');
          } else {
            item.setAttribute('aria-selected', 'false');
          }

          var labelSpan = document.createElement('span');
          labelSpan.className = 'gp-custom-select-option-label';
          labelSpan.textContent = opt.text;
          item.appendChild(labelSpan);

          if (isSelected) {
            var checkIcon = document.createElement('span');
            checkIcon.className = 'gp-custom-select-option-check';
            checkIcon.textContent = '✓';
            item.appendChild(checkIcon);
          }

          item.addEventListener('click', function (e) {
            e.stopPropagation();
            selectValue(opt.value);
          });

          menu.appendChild(item);
        })(options[i], i);
      }
    }

    // Sincroniza o texto do trigger e o item ativo a partir do select nativo
    function syncFromNative() {
      var options = selectEl.options || [];
      var selectedIndex = selectEl.selectedIndex >= 0 ? selectEl.selectedIndex : 0;
      var selectedOpt = options[selectedIndex] || null;
      triggerText.textContent = selectedOpt ? selectedOpt.text : 'Selecione...';

      var items = menu.querySelectorAll('.gp-custom-select-option');
      items.forEach(function (it) {
        var isThis = it.getAttribute('data-value') === selectEl.value;
        it.classList.toggle('is-selected', isThis);
        it.setAttribute('aria-selected', isThis ? 'true' : 'false');
        var chk = it.querySelector('.gp-custom-select-option-check');
        if (isThis) {
          if (!chk) {
            var newChk = document.createElement('span');
            newChk.className = 'gp-custom-select-option-check';
            newChk.textContent = '✓';
            it.appendChild(newChk);
          }
        } else if (chk) {
          chk.remove();
        }
      });
    }

    // Posicionamento inteligente (detecta falta de espaço abaixo e abre para cima)
    function adjustPosition() {
      var rect = wrapper.getBoundingClientRect();
      var menuHeight = menu.offsetHeight || 220;
      var windowHeight = window.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 600;
      var spaceBelow = windowHeight - rect.bottom;
      var spaceAbove = rect.top;

      if (spaceBelow < menuHeight && spaceAbove > spaceBelow) {
        wrapper.classList.add('is-dropup');
      } else {
        wrapper.classList.remove('is-dropup');
      }
    }

    function openDropdown() {
      closeAllCustomSelects(wrapper);
      renderCustomOptions();
      wrapper.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
      adjustPosition();
      focusedIndex = -1;

      var selItem = menu.querySelector('.gp-custom-select-option.is-selected');
      if (selItem && selItem.scrollIntoView) {
        selItem.scrollIntoView({ block: 'nearest' });
      }
    }

    function closeDropdown() {
      wrapper.classList.remove('is-open');
      wrapper.classList.remove('is-dropup');
      trigger.setAttribute('aria-expanded', 'false');
      focusedIndex = -1;
      var items = menu.querySelectorAll('.gp-custom-select-option');
      items.forEach(function (it) { it.classList.remove('is-focused'); });
    }

    function toggleDropdown() {
      if (wrapper.classList.contains('is-open')) {
        closeDropdown();
      } else {
        openDropdown();
      }
    }

    function selectValue(val) {
      if (selectEl.value !== val) {
        selectEl.value = val;
      }
      syncFromNative();
      selectEl.dispatchEvent(new Event('change', { bubbles: true }));
      selectEl.dispatchEvent(new Event('input', { bubbles: true }));
      closeDropdown();
      trigger.focus();
    }

    // Clique no gatilho
    trigger.addEventListener('click', function (e) {
      e.stopPropagation();
      toggleDropdown();
    });

    // Foco direcionado ao gatilho se o label associado for clicado
    selectEl.addEventListener('focus', function () {
      trigger.focus();
    });

    // Navegação completa por teclado (Acessibilidade)
    trigger.addEventListener('keydown', function (e) {
      var items = menu.querySelectorAll('.gp-custom-select-option');
      if (e.key === 'ArrowDown' || e.key === 'Down') {
        e.preventDefault();
        if (!wrapper.classList.contains('is-open')) {
          openDropdown();
        }
        focusedIndex = Math.min(items.length - 1, focusedIndex + 1);
        highlightFocused(items);
      } else if (e.key === 'ArrowUp' || e.key === 'Up') {
        e.preventDefault();
        if (!wrapper.classList.contains('is-open')) {
          openDropdown();
        }
        focusedIndex = Math.max(0, focusedIndex - 1);
        highlightFocused(items);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (wrapper.classList.contains('is-open')) {
          if (focusedIndex >= 0 && items[focusedIndex]) {
            selectValue(items[focusedIndex].getAttribute('data-value'));
          } else {
            closeDropdown();
          }
        } else {
          openDropdown();
        }
      } else if (e.key === 'Escape' || e.key === 'Esc') {
        if (wrapper.classList.contains('is-open')) {
          e.preventDefault();
          closeDropdown();
        }
      } else if (e.key === 'Tab') {
        if (wrapper.classList.contains('is-open')) {
          closeDropdown();
        }
      }
    });

    function highlightFocused(items) {
      items.forEach(function (it, idx) {
        if (idx === focusedIndex) {
          it.classList.add('is-focused');
          if (it.scrollIntoView) it.scrollIntoView({ block: 'nearest' });
        } else {
          it.classList.remove('is-focused');
        }
      });
    }

    // Interceptação reativa do setter 'value' para sincronização automática
    try {
      if (typeof HTMLSelectElement !== 'undefined') {
        var protoDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
        if (protoDesc && protoDesc.set) {
          Object.defineProperty(selectEl, 'value', {
            get: function () {
              return protoDesc.get.call(this);
            },
            set: function (newVal) {
              protoDesc.set.call(this, newVal);
              syncFromNative();
            },
            configurable: true
          });
        }
      }
    } catch (eDesc) {
      // fallback silencioso
    }

    selectEl.addEventListener('change', function () {
      syncFromNative();
    });

    selectEl._syncCustomSelect = syncFromNative;
    selectEl._renderCustomSelect = renderCustomOptions;

    renderCustomOptions();
  }

  function initAllCustomSelects(container) {
    if (typeof document === 'undefined') return;
    var root = container || document;
    var selectors = [
      '#est-type-select',
      '#est-cadastur-status',
      '#est-cep-select',
      '#flex-vessel-type',
      '.gp-room-capacity-select',
      '.gp-room-bath-select',
      '.gp-room-units-select',
      '.gp-bed-type-select'
    ];
    var list = root.querySelectorAll(selectors.join(', '));
    list.forEach(function (s) {
      initCustomSelect(s);
    });
  }

  var BED_SLEEPS = {
    solteiro: 1,
    casal: 2,
    queen: 2,
    king: 2,
    beliche: 2,
    sofa_cama: 1,
    colchao_adicional: 1,
    outros: 1
  };

  function updateRoomCapacity(roomDiv) {
    var capInput = roomDiv.querySelector('.gp-room-capacity-select') || roomDiv.querySelector('.gp-room-capacity-input');
    var alertEl = roomDiv.querySelector('.gp-capacity-alert');
    if (!capInput) return;

    var totalSleeps = 0;
    var bedRows = roomDiv.querySelectorAll('.gp-bed-row');
    bedRows.forEach(function (row) {
      var sel = row.querySelector('.gp-bed-type-select');
      var bedType = sel ? sel.value : 'casal';
      totalSleeps += BED_SLEEPS[bedType] || 1;
    });

    if (totalSleeps > 0 && (!capInput.value || capInput.dataset.manual !== 'true')) {
      var targetVal = String(totalSleeps);
      var optionExists = capInput.querySelector('option[value="' + targetVal + '"]');
      if (!optionExists && totalSleeps > 6) {
        var newOpt = document.createElement('option');
        newOpt.value = targetVal;
        newOpt.textContent = targetVal + ' hóspedes';
        capInput.appendChild(newOpt);
      }
      if (capInput.querySelector('option[value="' + targetVal + '"]')) {
        capInput.value = targetVal;
      }
    }

    markRoomLogic(roomDiv);
  }

  function addBedRow(bedsList, roomDiv, initialType, savedCapacity) {
    // Legado queen/king (opções retiradas): mostra como casal (2 pessoas).
    if (initialType === 'queen' || initialType === 'king') initialType = 'casal';
    // Legado outros (opção retirada): mapeia pela capacidade salva
    // do quarto (2+ -> casal, 1 -> solteiro), sem inventar quantidade.
    if (initialType === 'outros') {
      initialType = (parseInt(savedCapacity || 0, 10) || 0) >= 2 ? 'casal' : 'solteiro';
    }
    var row = document.createElement('div');
    row.className = 'gp-bed-row';
    row.innerHTML =
      '<select class="gp-input gp-bed-type-select" name="roomBedType[]">' +
        '<option value="casal"' + (initialType === 'casal' ? ' selected' : '') + '>Cama de Casal (2 pessoas)</option>' +
        '<option value="solteiro"' + (initialType === 'solteiro' ? ' selected' : '') + '>Cama de Solteiro (1 pessoa)</option>' +
        '<option value="beliche"' + (initialType === 'beliche' ? ' selected' : '') + '>Beliche (2 pessoas)</option>' +
        '<option value="sofa_cama"' + (initialType === 'sofa_cama' ? ' selected' : '') + '>Sofá-cama (1 pessoa)</option>' +
        '<option value="colchao_adicional"' + (initialType === 'colchao_adicional' ? ' selected' : '') + '>Colchão adicional (1 pessoa)</option>' +
      '</select>' +
      '<button type="button" class="gp-bed-remove-btn" title="Remover cama" aria-label="Remover cama">✕</button>';

    row.querySelector('.gp-bed-remove-btn').addEventListener('click', function () {
      if (bedsList.querySelectorAll('.gp-bed-row').length > 1) {
        row.parentNode.removeChild(row);
        updateRoomCapacity(roomDiv);
        if (typeof updateSummaryPanel === 'function') updateSummaryPanel();
      }
    });

    row.querySelector('.gp-bed-type-select').addEventListener('change', function () {
      updateRoomCapacity(roomDiv);
      if (typeof updateSummaryPanel === 'function') updateSummaryPanel();
    });
    bedsList.appendChild(row);
    var bedSel = row.querySelector('.gp-bed-type-select');
    if (bedSel && typeof initCustomSelect === 'function') {
      initCustomSelect(bedSel);
    }
  }

  function generatePhysicalUnits(roomName, unitsCount, existingUnits) {
    var count = Math.max(1, parseInt(unitsCount || '1', 10));
    var units = [];
    var baseName = (roomName || 'Acomodação').trim();
    var existing = Array.isArray(existingUnits) ? existingUnits : [];

    for (var i = 1; i <= count; i++) {
      if (existing[i - 1]) {
        // Preserva a unidade física existente (idempotência e identificador estável)
        var unit = Object.assign({}, existing[i - 1]);
        unit.unit_index = i;
        if (!unit.unit_id) {
          unit.unit_id = 'unit_' + Date.now() + '_' + i;
        }
        if (!unit.unit_code) {
          unit.unit_code = String(i);
        }
        if (!unit.name) {
          unit.name = (baseName || 'Acomodação') + ' - Quarto ' + i;
        }
        if (!unit.status) {
          unit.status = 'available';
        }
        units.push(unit);
      } else {
        // Nova unidade física acrescentada
        units.push({
          unit_id: 'unit_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7) + '_' + i,
          unit_index: i,
          unit_code: String(i),
          name: (baseName || 'Acomodação') + ' - Quarto ' + i,
          status: 'available'
        });
      }
    }
    return units;
  }

  // ============================================================
  // MODAL DE CONFIRMAÇÃO DE EXCLUSÃO DE UNIDADE FÍSICA
  // ============================================================
  function showRemoveUnitModal(unit, index, onConfirm) {
    // Regra 8: Proteção de unidades com reservas confirmadas ou compromissos
    if (unit.has_reservations || unit.status === 'reserved' || (unit.reserved_count && unit.reserved_count > 0)) {
      showProtectedUnitNotice(unit, index);
      return;
    }

    var existing = document.getElementById('gp-modal-remove-unit');
    if (existing) existing.remove();

    var overlay = document.createElement('div');
    overlay.id = 'gp-modal-remove-unit';
    overlay.className = 'gp-modal-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'gp-modal-title');

    overlay.innerHTML =
      '<div class="gp-modal-card">' +
        '<div class="gp-modal-header">' +
          '<h3 id="gp-modal-title" class="gp-modal-title">Excluir esta unidade?</h3>' +
          '<button type="button" class="gp-modal-close" aria-label="Fechar modal">✕</button>' +
        '</div>' +
        '<div class="gp-modal-body">' +
          '<p class="gp-modal-text">' +
            'Só esta unidade sai do sistema ao salvar. Com reserva ou histórico, a exclusão é recusada.' +
          '</p>' +
        '</div>' +
        '<div class="gp-modal-actions">' +
          '<button type="button" class="gp-btn gp-btn-ghost gp-modal-cancel">Cancelar</button>' +
          '<button type="button" class="gp-btn gp-btn-danger gp-modal-confirm">Sim, excluir</button>' +
        '</div>' +
      '</div>';

    function closeModal() {
      overlay.classList.remove('is-active');
      setTimeout(function () { overlay.remove(); }, 200);
    }

    overlay.querySelector('.gp-modal-close').addEventListener('click', closeModal);
    overlay.querySelector('.gp-modal-cancel').addEventListener('click', closeModal);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });

    overlay.querySelector('.gp-modal-confirm').addEventListener('click', function () {
      closeModal();
      if (typeof onConfirm === 'function') onConfirm();
    });

    document.body.appendChild(overlay);
    requestAnimationFrame(function () {
      overlay.classList.add('is-active');
    });
  }

  function showProtectedUnitNotice(unit, index) {
    var existing = document.getElementById('gp-modal-protected-unit');
    if (existing) existing.remove();

    var overlay = document.createElement('div');
    overlay.id = 'gp-modal-protected-unit';
    overlay.className = 'gp-modal-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');

    overlay.innerHTML =
      '<div class="gp-modal-card gp-modal-card-warning">' +
        '<div class="gp-modal-header">' +
          '<h3 class="gp-modal-title gp-modal-title--warning">Unidade com reservas</h3>' +
          '<button type="button" class="gp-modal-close" aria-label="Fechar">✕</button>' +
        '</div>' +
        '<div class="gp-modal-body">' +
          '<p class="gp-modal-text">' +
            'Esta unidade tem reservas do evento e não pode ser excluída. ' +
            'Fale com a administração do festival.' +
          '</p>' +
        '</div>' +
        '<div class="gp-modal-actions">' +
          '<button type="button" class="gp-btn gp-btn-primary gp-modal-close-btn">Entendido</button>' +
        '</div>' +
      '</div>';

    function closeModal() {
      overlay.classList.remove('is-active');
      setTimeout(function () { overlay.remove(); }, 200);
    }

    overlay.querySelector('.gp-modal-close').addEventListener('click', closeModal);
    overlay.querySelector('.gp-modal-close-btn').addEventListener('click', closeModal);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });

    document.body.appendChild(overlay);
    requestAnimationFrame(function () {
      overlay.classList.add('is-active');
    });
  }

  // ============================================================
  // CAIXAS SANFONADAS (ACCORDIONS) NOS TEXTOS EXPLICATIVOS
  // ============================================================
  function initAccordions() {
    if (document.documentElement.dataset.gpAccordionsBound === 'true') return;
    document.documentElement.dataset.gpAccordionsBound = 'true';
    document.addEventListener('click', function (e) {
      var trigger = e.target.closest ? e.target.closest('.gp-accordion-trigger') : null;
      if (!trigger) return;
      var box = trigger.closest('.gp-accordion-box');
      if (!box) return;
      e.preventDefault();
      var isOpen = box.classList.toggle('is-open');
      trigger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      var content = box.querySelector('.gp-accordion-content');
      if (content) content.hidden = !isOpen;
      var icon = trigger.querySelector('.gp-accordion-icon');
      if (icon) icon.textContent = isOpen ? '▴' : '▾';
    });
  }

  // ============================================================
  // TOOLTIPS E ÍCONES INFORMATIVOS COM CONTENÇÃO ESTREITA
  // Garante posicionamento 100% contido dentro da tela no mobile
  // ============================================================
  function initTooltips() {
    if (typeof document === 'undefined') return;
    var activeTooltipPopup = null;

    function removeActiveTooltip() {
      if (activeTooltipPopup && activeTooltipPopup.parentNode) {
        activeTooltipPopup.parentNode.removeChild(activeTooltipPopup);
        activeTooltipPopup = null;
      }
    }

    document.addEventListener('click', function (e) {
      var trigger = e.target.closest('.gp-tooltip-trigger');
      if (trigger) {
        e.preventDefault();
        e.stopPropagation();

        if (activeTooltipPopup && activeTooltipPopup._trigger === trigger) {
          removeActiveTooltip();
          return;
        }

        removeActiveTooltip();

        var text = trigger.getAttribute('data-tooltip');
        if (!text) return;

        var popup = document.createElement('div');
        popup.className = 'gp-tooltip-floating-box';
        popup.setAttribute('role', 'tooltip');
        popup.textContent = text;
        popup._trigger = trigger;

        document.body.appendChild(popup);
        activeTooltipPopup = popup;

        var rect = trigger.getBoundingClientRect();
        var popupRect = popup.getBoundingClientRect();
        var vw = window.innerWidth;

        var top = rect.top - popupRect.height - 8;
        if (top < 10) {
          top = rect.bottom + 8;
        }

        var left = rect.left + (rect.width / 2) - (popupRect.width / 2);
        var margin = 12;
        if (left < margin) {
          left = margin;
        } else if (left + popupRect.width > vw - margin) {
          left = vw - margin - popupRect.width;
        }

        popup.style.top = Math.round(top + (window.pageYOffset || document.documentElement.scrollTop || 0)) + 'px';
        popup.style.left = Math.round(left + (window.pageXOffset || document.documentElement.scrollLeft || 0)) + 'px';
        return;
      }

      if (activeTooltipPopup && !e.target.closest('.gp-tooltip-floating-box')) {
        removeActiveTooltip();
      }
    });

    window.addEventListener('resize', removeActiveTooltip);
    window.addEventListener('scroll', function () {
      if (activeTooltipPopup) removeActiveTooltip();
    }, { passive: true });
  }

  function updateRoomsCount() {
    var roomsList = document.getElementById('rooms-list');
    var roomsCountEl = document.getElementById('rooms-count');
    var count = roomsList ? roomsList.querySelectorAll('.gp-room-item').length : 0;
    if (roomsCountEl) {
      roomsCountEl.textContent = '';
      roomsCountEl.className = 'gp-rooms-count';
    }
    return count;
  }

  function updateSummaryPanel() {
    var panel = document.getElementById('gp-summary-panel');
    if (!panel) return;

    var roomsList = document.getElementById('rooms-list');
    var roomCards = roomsList ? roomsList.querySelectorAll('.gp-room-item') : [];
    var roomTypesCount = roomCards.length;

    var totalUnits = 0;
    var totalGuestsCapacity = 0;

    roomCards.forEach(function (card) {
      var capInput = card.querySelector('.gp-room-capacity-select') || card.querySelector('.gp-room-capacity-input');
      var cap = parseInt(capInput ? capInput.value : 0, 10) || 0;

      var units = 0;
      if (typeof card._getPhysicalUnits === 'function') {
        units = card._getPhysicalUnits().length;
      } else {
        var hiddenUnits = card.querySelector('.gp-room-units-input');
        units = parseInt(hiddenUnits ? hiddenUnits.value : 0, 10) || 0;
      }
      totalUnits += units;
      totalGuestsCapacity += (cap * units);
    });

    var typesEl = document.getElementById('summary-room-types');
    if (typesEl) {
      typesEl.textContent = roomTypesCount + (roomTypesCount === 1 ? ' tipo' : ' tipos');
    }

    var unitsEl = document.getElementById('summary-total-units');
    if (unitsEl) {
      unitsEl.textContent = totalUnits + (totalUnits === 1 ? ' unidade' : ' unidades');
    }

    var capEl = document.getElementById('summary-total-capacity');
    if (capEl) {
      capEl.textContent = totalGuestsCapacity + (totalGuestsCapacity === 1 ? ' hóspede' : ' hóspedes');
    }

    var systemHidden = document.getElementById('est-hospitality-system');
    var currentSys = (systemHidden ? systemHidden.value : 'hibrido') || 'hibrido';
    var systemLabelMap = {
      'hibrido': 'Híbrido',
      'privativo': 'Somente privativo',
      'coletivo': 'Somente coletivo'
    };
    var sysEl = document.getElementById('summary-system-selected');
    if (sysEl) {
      sysEl.textContent = systemLabelMap[currentSys] || currentSys;
    }

    // Tarifa coletiva (oculta completamente no resumo quando Somente Privativo)
    var colRateEl = document.getElementById('summary-collective-rate');
    var colBoxEl = colRateEl && colRateEl.closest ? colRateEl.closest('.gp-summary-collective-col') : null;
    if (colBoxEl) {
      colBoxEl.hidden = (currentSys === 'privativo');
    }
    if (colRateEl && currentSys !== 'privativo') {
      var colInput = document.getElementById('est-price-collective');
      var cVal = colInput ? parseFloat(colInput.value) : null;
      if (cVal && !isNaN(cVal) && cVal > 0) {
        colRateEl.textContent = 'R$ ' + cVal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        colRateEl.className = 'gp-summary-collective-val is-active';
      } else {
        colRateEl.textContent = 'Não informado';
        colRateEl.className = 'gp-summary-collective-val is-empty';
      }
    }

    // Tabela privativa (oculta completamente no resumo quando Somente Coletivo)
    var privTableEl = document.getElementById('summary-private-rates');
    var privBoxEl = privTableEl && privTableEl.closest ? privTableEl.closest('.gp-summary-private-col') : null;
    if (privBoxEl) {
      privBoxEl.hidden = (currentSys === 'coletivo');
    }
    if (privTableEl && currentSys !== 'coletivo') {
      var htmlRates = '';
      for (var h = 1; h <= 6; h++) {
        var pInput = document.getElementById('est-price-priv-' + h);
        var pVal = pInput ? parseFloat(pInput.value) : null;
        var valStr = (pVal && !isNaN(pVal) && pVal > 0)
          ? 'R$ ' + pVal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
          : '—';
        htmlRates += '<div class="gp-summary-priv-rate">' +
          '<span class="gp-rate-label">' + h + (h === 1 ? ' pessoa' : ' pessoas') + ':</span> ' +
          '<strong class="gp-rate-price">' + valStr + '</strong>' +
        '</div>';
      }
      privTableEl.innerHTML = htmlRates;
    }
  }

  function createRoomCard(index, initialData) {
    var data = initialData || {};

    // Elemento container do grupo do tipo de quarto (representa a tipologia)
    var group = document.createElement('div');
    group.className = 'gp-room-type-group gp-room-item has-no-children';
    group.dataset.roomIndex = String(index);

    // Micro 4 (regra de Max): tipo/unidade com reserva viva nao
    // mexe; adicionar unidade nova e mexer nas vazias continua.
    var loadedUnits = Array.isArray(data.physical_units) ? data.physical_units : [];
    var typeLocked = loadedUnits.some(function (u) {
      return u && (u.has_active_reservation === true || u.room_has_active_reservation === true);
    });
    var typeAwaiting = loadedUnits.some(function (u) { return u && u.awaiting_settlement === true; })
      && !loadedUnits.some(function (u) {
        return u && u.has_active_reservation === true && u.awaiting_settlement !== true;
      });
    group.dataset.typeLocked = typeLocked ? 'true' : '';

    // Card do Quarto Pai (Formulário completo compacto)
    var parentCard = document.createElement('div');
    parentCard.className = 'gp-room-parent-card';

    // Container dos Quartos Filhos (Unidades físicas adicionais)
    var childrenContainer = document.createElement('div');
    childrenContainer.className = 'gp-room-children-container gp-physical-units-list';

    // Opções numéricas compactas de 1 a 50
    var selectOptionsHtml = '';
    for (var o = 1; o <= 50; o++) {
      selectOptionsHtml += '<option value="' + o + '">' + o + '</option>';
    }

    // Seletor de capacidade de 1 a 6 hóspedes (preservando valores prévios > 6)
    var curCap = parseInt(data.commercial_capacity || data.capacity || 2, 10);
    var capOptionsHtml = '';
    for (var c = 1; c <= 6; c++) {
      capOptionsHtml += '<option value="' + c + '"' + (curCap === c ? ' selected' : '') + '>' + c + (c === 1 ? ' hóspede' : ' hóspedes') + '</option>';
    }
    if (curCap > 6) {
      capOptionsHtml += '<option value="' + curCap + '" selected>' + curCap + ' hóspedes</option>';
    }

    // Estrutura interna do Quarto Pai
    parentCard.innerHTML =
      '<div class="gp-room-item-head">' +
        '<strong class="gp-room-heading">' + (data.name || 'Nova acomodação') + '</strong>' +
        '<div class="gp-room-actions-head">' +
          (typeLocked
            ? '<span class="gp-unit-status-text gp-unit-status-text--reserved">' + (typeAwaiting ? 'Aguardando quitação' : 'Vendido') + '</span>'
            : '<button type="button" class="gp-btn gp-btn-ghost gp-btn-remove-room">Remover tipo</button>') +
        '</div>' +
      '</div>' +
      '<div class="gp-form-grid-name-cap">' +
        '<div class="gp-field">' +
          '<label class="gp-label">Nome do quarto *</label>' +
          '<input class="gp-input gp-room-name-input" type="text" name="roomName[]" value="' + (data.name || '') + '" placeholder="Ex.: Suíte Frente Mar, Quarto Standard" required>' +
        '</div>' +
        '<div class="gp-field">' +
          '<label class="gp-label">' +
            '<span>Capacidade *</span>' +
            '<span class="gp-tooltip-trigger" tabindex="0" data-tooltip="Pessoas em 1 quarto deste tipo."><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg></span>' +
          '</label>' +
          '<select class="gp-input gp-room-capacity-select gp-room-capacity-input" name="roomCapacity[]" required>' +
            capOptionsHtml +
          '</select>' +
          '<div class="gp-capacity-alert"></div>' +
        '</div>' +
      '</div>' +
      '<div class="gp-form-grid-bath-beds gp-form-grid-2">' +
        '<div class="gp-field gp-field-bath">' +
          '<label class="gp-label"><span>Tipo de Banheiro</span></label>' +
          '<select class="gp-input gp-room-bath-select" name="roomBathroom[]">' +
            '<option value="privativo"' + ((data.bathroom_type || data.bathroom) !== 'compartilhado' ? ' selected' : '') + '>Banheiro Privativo</option>' +
            '<option value="compartilhado"' + ((data.bathroom_type || data.bathroom) === 'compartilhado' ? ' selected' : '') + '>Banheiro Compartilhado</option>' +
          '</select>' +
        '</div>' +
        '<div class="gp-field gp-field-beds gp-beds-builder">' +
          '<div class="gp-beds-builder-head">' +
            '<button type="button" class="gp-btn gp-btn-ghost gp-btn-sm gp-btn-add-bed-row">+ Adicionar cama</button>' +
          '</div>' +
          '<div class="gp-beds-list"></div>' +
        '</div>' +
      '</div>' +
      '<div class="gp-field">' +
        '<label class="gp-label">Comodidades do Quarto</label>' +
        '<div class="gp-amenities-grid">' +
          '<label class="gp-amenity-checkbox"><input type="checkbox" name="roomAmenity_ac_' + index + '" value="Ar-condicionado"> Ar-condicionado</label>' +
          '<label class="gp-amenity-checkbox"><input type="checkbox" name="roomAmenity_frigobar_' + index + '" value="Frigobar"> Frigobar</label>' +
          '<label class="gp-amenity-checkbox"><input type="checkbox" name="roomAmenity_wifi_' + index + '" value="Wi-Fi"> Wi-Fi</label>' +
          '<label class="gp-amenity-checkbox"><input type="checkbox" name="roomAmenity_varanda_' + index + '" value="Varanda com rede"> Varanda com rede</label>' +
          '<label class="gp-amenity-checkbox"><input type="checkbox" name="roomAmenity_vista_' + index + '" value="Vista para o mar"> Vista para o mar</label>' +
          '<label class="gp-amenity-checkbox"><input type="checkbox" name="roomAmenity_ventilador_' + index + '" value="Ventilador de teto"> Ventilador</label>' +
          '<label class="gp-amenity-checkbox"><input type="checkbox" name="roomAmenity_tv_' + index + '" value="TV / Smart TV"> TV</label>' +
          '<label class="gp-amenity-checkbox"><input type="checkbox" name="roomAmenity_roupa_' + index + '" value="Roupa de cama e banho"> Roupa de cama/banho</label>' +
        '</div>' +
        '<input class="gp-input gp-room-extra-amenities" type="text" name="roomAmenities[]" value="' + (data.extra_amenities || '') + '" placeholder="Outras comodidades">' +
      '</div>' +
      '<div class="gp-room-photos-box">' +
        '<div class="gp-room-photos-head">' +
          '<label>Fotos do quarto.</label>' +
          '' +
        '</div>' +
        '<input class="gp-input gp-room-photos-input" type="file" accept="image/jpeg,image/png,image/webp" multiple>' +
        '<div class="gp-room-photos-grid"></div>' +
      '</div>' +
      '<div class="gp-room-units-section">' +
        '<div class="gp-field gp-room-units-control-box">' +
          '<label class="gp-label gp-room-units-question-label">' +
            'Quantas unidades iguais existem? ' +
            '<span class="gp-tooltip-trigger" tabindex="0" data-tooltip="Acima é o Quarto 1. Acrescente as unidades iguais."><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg></span>' +
          '</label>' +
          '<div class="gp-units-selector-row">' +
            '<select class="gp-input gp-room-units-select" aria-label="Quantidade de unidades a acrescentar">' +
              selectOptionsHtml +
            '</select>' +
            '<button type="button" class="gp-btn gp-btn-primary gp-btn-add-units">+ Acrescentar 1 unidade</button>' +
          '</div>' +
          '<div class="gp-units-status-row" style="display:none !important;">' +
            '<span>Unidades deste tipo: <strong class="gp-units-total-val">1</strong> (<span class="gp-parent-tag">Quarto 1</span> + <span class="gp-children-count-val">0</span> unidades adicionais)</span>' +
          '</div>' +
          '<input type="hidden" class="gp-room-units-input" name="roomUnits[]" value="1">' +
        '</div>' +
      '</div>';

    // Gerenciamento dos Quartos Filhos (Unidades Adicionais) e Identificadores Canônicos (OS 84632)
    var children = [];
    var parentUnitId = null;
    var parentCanonicalUnitId = null;
    var deactivatedUnits = [];

    // Preserva identificadores canônicos do tipo de acomodação
    group.dataset.roomId = data.id || '';
    group.dataset.catalogRoomId = data.catalog_room_id || '';

    if (Array.isArray(data.physical_units) && data.physical_units.length > 0) {
      parentUnitId = data.physical_units[0].unit_id || ('unit_' + index + '_p1');
      parentCanonicalUnitId = data.physical_units[0].canonical_unit_id || null;
      for (var pu = 1; pu < data.physical_units.length; pu++) {
        var rawChild = data.physical_units[pu];
        children.push({
          unit_id: rawChild.unit_id || ('unit_' + Date.now() + '_c' + (pu + 1)),
          canonical_unit_id: rawChild.canonical_unit_id || null,
          unit_index: rawChild.unit_index || (pu + 1),
          unit_code: rawChild.unit_code || rawChild.code || String(pu + 1),
          name: String(rawChild.name || '').trim(),
          is_parent: false,
          status: (rawChild.status === 'inactive' ? 'inactive' : (rawChild.status === 'maintenance' ? 'maintenance' : 'active')),
          photos: Array.isArray(rawChild.photos) ? rawChild.photos.slice() : [],
          has_active_reservation: rawChild.has_active_reservation === true,
          awaiting_settlement: rawChild.awaiting_settlement === true,
          room_has_active_reservation: rawChild.room_has_active_reservation === true,
          event_block: rawChild.event_block || null,
          is_temporarily_blocked: rawChild.is_temporarily_blocked === true
        });
      }
    } else {
      parentUnitId = 'unit_' + index + '_p1';
      parentCanonicalUnitId = null;
      var initialUnitsCount = (data.units_count != null || data.units != null)
        ? parseInt(data.units_count || data.units || 1, 10)
        : 1;
      // Estado Inicial Obrigatório: nasce em 1 (Quarto Pai) sem filhos (ZERO filhos criados automaticamente)
      for (var cu = 2; cu <= initialUnitsCount; cu++) {
        children.push({
          unit_id: 'unit_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7) + '_' + cu,
          canonical_unit_id: null,
          unit_index: cu,
          unit_code: String(cu),
          name: (data.name || 'Acomodação') + ' - Quarto ' + cu,
          is_parent: false,
          status: 'active',
          photos: []
        });
      }
    }

    var unitsSelect = parentCard.querySelector('.gp-room-units-select');
    var addUnitsBtn = parentCard.querySelector('.gp-btn-add-units');
    var hiddenUnitsInput = parentCard.querySelector('.gp-room-units-input');
    var totalValEl = parentCard.querySelector('.gp-units-total-val');
    var childrenValEl = parentCard.querySelector('.gp-children-count-val');

    // Renderiza a lista de Quartos Filhos ao lado do Quarto Pai no desktop
    function renderChildrenUI() {
      var total = 1 + children.length; // 1 Pai + N Filhos
      if (hiddenUnitsInput) hiddenUnitsInput.value = String(total);
      if (totalValEl) totalValEl.textContent = String(total);
      if (childrenValEl) childrenValEl.textContent = String(children.length);

      if (children.length === 0) {
        group.classList.remove('has-children');
        group.classList.add('has-no-children');
        childrenContainer.style.display = 'none';
        childrenContainer.innerHTML = '';
      } else {
        group.classList.remove('has-no-children');
        group.classList.add('has-children');
        childrenContainer.style.display = '';
        childrenContainer.innerHTML = '';

        children.forEach(function (child, cIdx) {
          var childCard = document.createElement('div');
          childCard.className = 'gp-unit-card gp-room-child-card';
          childCard.dataset.unitId = child.unit_id;
          if (child.canonical_unit_id) childCard.dataset.canonicalUnitId = child.canonical_unit_id;

          var currentChildName = String(child.name || '').trim();
          var safeChildName = currentChildName.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
          var headingLabel = currentChildName || 'Novo quarto (sem nome)';

          var childLocked = child.has_active_reservation === true;
          var childStatusText = childLocked
            ? (child.awaiting_settlement ? 'Aguardando quitação' : 'Vendido')
            : ((child.is_temporarily_blocked || child.event_block || child.status === 'maintenance')
              ? 'Bloqueado' : 'Disponível');
          childCard.innerHTML =
            '<div class="gp-unit-card-head">' +
              '<div class="gp-unit-card-title">' +
                '<strong class="gp-unit-heading-text">' + headingLabel.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</strong>' +
              '</div>' +
              '<div class="gp-unit-card-actions">' +
                '<span class="gp-unit-status-text ' + (childStatusText === 'Disponível' ? 'gp-unit-status-text--available' : 'gp-unit-status-text--reserved') + '">' + childStatusText + '</span>' +
                (childLocked ? '' :
                '<button type="button" class="gp-btn-delete-unit" title="Excluir unidade" aria-label="Excluir unidade">' +
                  'Excluir' +
                '</button>') +
              '</div>' +
            '</div>' +
            '<div class="gp-unit-card-body">' +
              '<div class="gp-field">' +
                '<label class="gp-label">Nome do quarto *</label>' +
                '<input class="gp-input gp-unit-name-input" type="text" value="' + safeChildName + '" placeholder="Nome deste quarto" autocomplete="off" required' + (childLocked ? ' disabled' : '') + '>' +
              '</div>' +
              '<p class="gp-child-card-desc">Fotos deste quarto:</p>' +
              '<input class="gp-input gp-unit-photos-input" type="file" accept="image/jpeg,image/png,image/webp" multiple title="Selecione fotos reais deste quarto">' +
              '<div class="gp-unit-photos-grid"></div>' +
            '</div>';

          var unitNameInput = childCard.querySelector('.gp-unit-name-input');
          var unitHeadingEl = childCard.querySelector('.gp-unit-heading-text');
          if (unitNameInput) {
            unitNameInput.addEventListener('input', function () {
              var typed = String(unitNameInput.value || '').trim();
              child.name = typed;
              if (unitHeadingEl) {
                unitHeadingEl.textContent = typed || 'Novo quarto (sem nome)';
              }
            });
          }

          var deleteUnitBtn = childCard.querySelector('.gp-btn-delete-unit');
          if (deleteUnitBtn) {
            deleteUnitBtn.addEventListener('click', function () {
              showRemoveUnitModal(child, cIdx, function () {
                children.splice(cIdx, 1);
                children.forEach(function (ch, newI) {
                  var newNum = newI + 2;
                  ch.unit_index = newNum;
                  ch.unit_code = String(newNum);
                });
                renderChildrenUI();
              });
            });
          }

          var unitPhotosGrid = childCard.querySelector('.gp-unit-photos-grid');
          var unitPhotosInput = childCard.querySelector('.gp-unit-photos-input');

          if (!Array.isArray(child.photos)) {
            child.photos = [];
          }

          function renderChildPhotos() {
            unitPhotosGrid.innerHTML = '';
            child.photos.forEach(function (pItem, pIdx) {
              var thumb = document.createElement('div');
              thumb.className = 'gp-unit-photo-thumb';
              var src = previewUrl(pItem);
              thumb.innerHTML =
                (src ? '<img loading="lazy" decoding="async" src="' + src + '" alt="Foto do quarto">' : '<span>Reenvie a foto original</span>') +
                '<button type="button" class="gp-unit-photo-remove" title="Remover foto">✕</button>';
              thumb.querySelector('.gp-unit-photo-remove').addEventListener('click', function () {
                child.photos.splice(pIdx, 1);
                renderChildPhotos();
              });
              offerReattachment(thumb, child.photos, pIdx, renderChildPhotos);
              unitPhotosGrid.appendChild(thumb);
            });
          }
          renderChildPhotos();
          if (child.photos.length > MAX_UNIT_PHOTOS) addPhotosWithLimit(child.photos, [], MAX_UNIT_PHOTOS, childCard);

          if (unitPhotosInput) {
            unitPhotosInput.addEventListener('change', function () {
              addPhotosWithLimit(child.photos, unitPhotosInput.files, MAX_UNIT_PHOTOS, childCard);
              unitPhotosInput.value = '';
              renderChildPhotos();
            });
          }

          childrenContainer.appendChild(childCard);
        });
      }

      if (typeof updateSummaryPanel === 'function') updateSummaryPanel();
    }

    if (unitsSelect && addUnitsBtn) {
      unitsSelect.addEventListener('change', function () {
        var qty = unitsSelect.value;
        addUnitsBtn.textContent = '+ Acrescentar ' + qty + (qty === '1' ? ' unidade' : ' unidades');
      });

      addUnitsBtn.addEventListener('click', function () {
        if (addUnitsBtn.disabled) return;
        var logicCheck = markRoomLogic(group);
        if (!logicCheck.valid) {
          group.classList.add('gp-room-invalid');
          if (logicCheck.capEl) logicCheck.capEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          return;
        }
        addUnitsBtn.disabled = true;
        setTimeout(function () { addUnitsBtn.disabled = false; }, 350);

        var addCount = parseInt(unitsSelect.value, 10) || 1;
        var newUnitIds = [];
        // Nome sugerido (08/12/2026): mesmo padrão do admin — a unidade nunca
        // nasce com nome vazio, para duas unidades não colidirem no rótulo.
        var parentName = '';
        try { parentName = ((parentCard.querySelector('.gp-room-name-input') || {}).value || '').trim(); } catch (_) {}
        if (!parentName) parentName = (data.name || '').trim() || 'Acomodação';
        var usedUnitNames = {};
        usedUnitNames[parentName.toLowerCase()] = true;
        children.forEach(function (c) { if (c.name) usedUnitNames[String(c.name).trim().toLowerCase()] = true; });
        for (var i = 1; i <= addCount; i++) {
          var newNum = children.length + 2;
          var suggestedName = parentName + ' - Quarto ' + newNum;
          while (usedUnitNames[suggestedName.toLowerCase()]) {
            newNum += 1;
            suggestedName = parentName + ' - Quarto ' + newNum;
          }
          usedUnitNames[suggestedName.toLowerCase()] = true;
          var newId = 'unit_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7) + '_' + newNum;
          newUnitIds.push(newId);
          children.push({
            unit_id: newId,
            unit_index: newNum,
            unit_code: String(newNum),
            name: suggestedName,
            is_parent: false,
            status: 'available',
            photos: []
          });
        }
        renderChildrenUI();

        // Foca no campo de nome do novo quarto para preenchimento imediato
        setTimeout(function () {
          var firstNewEl = childrenContainer.querySelector('[data-unit-id="' + newUnitIds[0] + '"] .gp-unit-name-input');
          if (firstNewEl) {
            try { firstNewEl.focus(); } catch (_) {}
          }
        }, 60);

        // Acompanhamento automático da tela e destaque temporário (OS Nº 25)
        setTimeout(function () {
          newUnitIds.forEach(function (uId) {
            var el = childrenContainer.querySelector('[data-unit-id="' + uId + '"]');
            if (el) {
              el.classList.add('gp-card-highlight-pulse');
              setTimeout(function () {
                el.classList.remove('gp-card-highlight-pulse');
              }, 2000);
            }
          });

          var lastId = newUnitIds[newUnitIds.length - 1];
          var lastEl = childrenContainer.querySelector('[data-unit-id="' + lastId + '"]');
          if (lastEl) {
            try {
              lastEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
            } catch (scrErr) {
              lastEl.scrollIntoView(false);
            }
          }
        }, 50);
      });
    }

    // Gerenciamento de Fotos gerais da configuração no Quarto Pai
    var roomPhotos = Array.isArray(data.photos) ? data.photos.slice() : [];
    var roomPhotosInput = parentCard.querySelector('.gp-room-photos-input');
    var roomPhotosGrid = parentCard.querySelector('.gp-room-photos-grid');

    function renderRoomPhotos() {
      roomPhotosGrid.innerHTML = '';
      roomPhotos.forEach(function (photoItem, pIdx) {
        var thumb = document.createElement('div');
        thumb.className = 'gp-room-photo-thumb';
        var src = previewUrl(photoItem);
        thumb.innerHTML =
          (src ? '<img loading="lazy" decoding="async" src="' + src + '" alt="Foto da acomodação">' : '<span>Reenvie a foto original</span>') +
          '<button type="button" class="gp-room-photo-remove" title="Remover foto">✕</button>';
        thumb.querySelector('.gp-room-photo-remove').addEventListener('click', function () {
          roomPhotos.splice(pIdx, 1);
          renderRoomPhotos();
        });
        offerReattachment(thumb, roomPhotos, pIdx, renderRoomPhotos);
        roomPhotosGrid.appendChild(thumb);
      });
    }
    renderRoomPhotos();
    if (roomPhotos.length > MAX_ROOM_PHOTOS) addPhotosWithLimit(roomPhotos, [], MAX_ROOM_PHOTOS, parentCard.querySelector('.gp-room-photos-box'));

    if (roomPhotosInput) {
      roomPhotosInput.addEventListener('change', function () {
        addPhotosWithLimit(roomPhotos, roomPhotosInput.files, MAX_ROOM_PHOTOS, parentCard.querySelector('.gp-room-photos-box'));
        roomPhotosInput.value = '';
        renderRoomPhotos();
      });
    }

    group._getRoomPhotos = function () {
      return roomPhotos;
    };

    group._getPhysicalUnits = function () {
      var baseName = (nameInput.value || '').trim() || 'Acomodação';
      var parentUnit = {
        unit_id: parentUnitId || ('unit_' + group.dataset.roomIndex + '_p1'),
        canonical_unit_id: parentCanonicalUnitId || null,
        unit_index: 1,
        unit_code: data.physical_units?.[0]?.unit_code || '1',
        name: baseName,
        is_parent: true,
        status: data.physical_units?.[0]?.status || 'active',
        photos: roomPhotos
      };
      var mappedChildren = children.map(function (c, idx) {
        return {
          unit_id: c.unit_id,
          canonical_unit_id: c.canonical_unit_id || null,
          unit_index: idx + 2,
          unit_code: c.unit_code || String(idx + 2),
          name: String(c.name || '').trim(),
          is_parent: false,
          status: (c.status === 'inactive' ? 'inactive' : (c.status === 'maintenance' ? 'maintenance' : 'active')),
          photos: Array.isArray(c.photos) ? c.photos : []
        };
      });
      return [parentUnit].concat(mappedChildren);
    };

    group._setCanonicalData = function (roomData) {
      if (!roomData) return;
      if (roomData.id) group.dataset.roomId = roomData.id;
      if (roomData.catalog_room_id) group.dataset.catalogRoomId = roomData.catalog_room_id;
      if (Array.isArray(roomData.physical_units) && roomData.physical_units.length > 0) {
        parentCanonicalUnitId = roomData.physical_units[0].canonical_unit_id || parentCanonicalUnitId;
        for (var uIdx = 1; uIdx < roomData.physical_units.length; uIdx++) {
          var retU = roomData.physical_units[uIdx];
          if (children[uIdx - 1]) {
            children[uIdx - 1].canonical_unit_id = retU.canonical_unit_id || children[uIdx - 1].canonical_unit_id;
            children[uIdx - 1].unit_code = retU.code || children[uIdx - 1].unit_code;
            children[uIdx - 1].unit_index = retU.sort_order || children[uIdx - 1].unit_index;
          }
        }
        renderChildrenUI();
      }
    };

    // Atualização do nome em tempo real
    var nameInput = parentCard.querySelector('.gp-room-name-input');
    var heading = parentCard.querySelector('.gp-room-heading');
    nameInput.addEventListener('input', function () {
      var newName = nameInput.value.trim();
      heading.textContent = (newName || 'Nova acomodação');
      if (typeof updateSummaryPanel === 'function') updateSummaryPanel();
    });

    var capInput = parentCard.querySelector('.gp-room-capacity-select') || parentCard.querySelector('.gp-room-capacity-input');
    // Quarto já salvo: capacidade cadastrada não é sobrescrita pela soma
    // das camas — se não fechar, abre em vermelho (não corrige sozinho).
    if (data.commercial_capacity != null || data.capacity != null || data.id || data.catalog_room_id) capInput.dataset.manual = 'true';
    function onCapacityChange() {
      capInput.dataset.manual = 'true';
      updateRoomCapacity(group);
      if (typeof updateSummaryPanel === 'function') updateSummaryPanel();
    }
    capInput.addEventListener('change', onCapacityChange);
    capInput.addEventListener('input', onCapacityChange);

    // Checkboxes de comodidades
    var amenitiesArr = Array.isArray(data.amenities) ? data.amenities : ['Ar-condicionado', 'Frigobar', 'Wi-Fi', 'Roupa de cama e banho'];
    parentCard.querySelectorAll('.gp-amenities-grid input[type="checkbox"]').forEach(function (chk) {
      if (amenitiesArr.indexOf(chk.value) !== -1) {
        chk.checked = true;
      }
    });

    // Camas
    var bedsList = parentCard.querySelector('.gp-beds-list');
    var addBedBtn = parentCard.querySelector('.gp-btn-add-bed-row');
    var bedsConfig = Array.isArray(data.beds_configuration) && data.beds_configuration.length > 0
      ? data.beds_configuration
      : (data.id || data.catalog_room_id ? [] : [{ bed_type: 'casal', quantity: 1 }]);

    // Cada registro salvo é UMA linha/cama, mesmo com quantity > 1 antigo:
    // não inventar linhas a partir da quantidade — se não fechar com a
    // capacidade, o erro aparece em vermelho nos campos (ex.: 1 casal,
    // capacidade 6). Ao salvar, grava quantity: 1 por linha.
    bedsConfig.forEach(function (b) {
      var bType = (b && (b.bed_type || b.bed_code)) || 'casal';
      addBedRow(bedsList, group, bType, data.commercial_capacity || data.capacity);
    });

    addBedBtn.addEventListener('click', function () {
      addBedRow(bedsList, group, 'solteiro');
      updateRoomCapacity(group);
      if (typeof updateSummaryPanel === 'function') updateSummaryPanel();
    });

    // Remover Tipo (tipo vendido nao tem o botao; servidor tambem barra)
    var removeRoomBtn = parentCard.querySelector('.gp-btn-remove-room');
    if (removeRoomBtn) removeRoomBtn.addEventListener('click', function () {
      if (group.parentNode) group.parentNode.removeChild(group);
      if (typeof updateRoomsCount === 'function') updateRoomsCount();
      if (typeof updateSummaryPanel === 'function') updateSummaryPanel();
    });

    // Montar o grupo: Pai à esquerda, container de filhos à direita
    group.appendChild(parentCard);
    group.appendChild(childrenContainer);

    renderChildrenUI();
    updateRoomCapacity(group);
    if (typeof initAllCustomSelects === 'function') {
      initAllCustomSelects(parentCard);
    }
    if (typeLocked) {
      group.classList.add('is-type-locked');
      ['.gp-room-name-input', '.gp-room-capacity-select', '.gp-room-bath-select']
        .forEach(function (sel) {
          var el = parentCard.querySelector(sel);
          if (el) el.disabled = true;
        });
      parentCard.querySelectorAll('.gp-beds-builder input, .gp-beds-builder select, .gp-beds-builder button')
        .forEach(function (el) { el.disabled = true; });
      // Seletor customizado nao abre campo travado.
      parentCard.querySelectorAll('.gp-custom-select-trigger').forEach(function (trigger) {
        var wrap = trigger.closest('.gp-custom-select-wrapper');
        var native = wrap ? wrap.querySelector('select') : null;
        if (native && native.disabled) {
          trigger.disabled = true;
          trigger.setAttribute('aria-disabled', 'true');
        }
      });
    }
    return group;
  }

    async function initCadastroEstabelecimento(options) {
    options = options || {};
    var isAdmin = Boolean(options.context === 'admin' || options.isStaff);
    var form = document.getElementById('establishment-form');
    if (!form) return;
    form.inert = true;

    // Inicializa Caixas Sanfonadas (Accordions suaves nos textos explicativos)
    initAccordions();
    initTooltips();
    if (typeof initAllCustomSelects === 'function') {
      initAllCustomSelects(document);
    }

    var client = options.client || (isAdmin && global.AdminAuth && typeof global.AdminAuth.getClient === 'function' ? global.AdminAuth.getClient() : (global.GPAuth && global.GPAuth.getClient()));
    if (!isAdmin && client && client.auth && typeof client.auth.getSession === 'function') {
      var sessionRes = await client.auth.getSession();
      var session = sessionRes && sessionRes.data && sessionRes.data.session;
      if (!session || !session.user) {
        global.location.replace('../criar-conta/index.html');
        return;
      }

      // OS 84741 / OS 84744 / OS 84752 / OS 84753: Bloqueio DENY-BY-DEFAULT por URL direta e guarda contínua
      var accountPrefill = null;
      var urlParamsGuard = new URLSearchParams((global.location && global.location.search) || '');
      var targetEstIdGuard = urlParamsGuard.get('id');

      function expelCadastroPage(reason) {
        var formElNow = document.getElementById('est-form') || document.querySelector('main');
        if (formElNow) {
          formElNow.hidden = true;
          formElNow.innerHTML = '';
        }
        var r = String(reason || '').toLowerCase();
        if (r === 'unauthenticated' || r === 'signed_out') {
          global.location.replace('../criar-conta/index.html');
          return;
        }
        var q = r === 'revoked_or_inactive' ? 'revoked' : 'unauthorized';
        global.location.replace('../painel-parceiro/index.html?access_denied=' + q);
      }

      try {
        if (targetEstIdGuard && typeof client.rpc === 'function') {
          var accGuardRes = await client.rpc('bdc2027_partner_staff_get_access', {
            p_establishment_id: targetEstIdGuard
          });
          var accGuard = accGuardRes && !accGuardRes.error ? accGuardRes.data : null;
          var guardRel = accGuard && accGuard.relationship ? String(accGuard.relationship).toLowerCase() : '';
          var canEditTarget = Boolean(
            accGuard &&
            accGuard.has_access === true &&
            accGuard.can_edit_establishment === true &&
            (guardRel === 'owner' || guardRel === 'admin')
          );
          if (!canEditTarget) {
            expelCadastroPage((accGuard && accGuard.access_denied_reason) || 'unauthorized');
            return;
          }
        } else if (typeof client.rpc === 'function') {
          var entryGuardRes = await client.rpc('bdc2027_partner_get_my_entry_context');
          var entryGuard = entryGuardRes && !entryGuardRes.error ? entryGuardRes.data : null;
          if (!entryGuard || entryGuard.can_create_establishment !== true || entryGuard.is_scanner_only === true || entryGuard.is_staff_only === true) {
            expelCadastroPage('unauthorized');
            return;
          }
          if (entryGuard.account_prefill) {
            accountPrefill = entryGuard.account_prefill;
          }
        }
      } catch (guardErr) {
        expelCadastroPage('unauthorized');
        return;
      }

      // Guarda contínua enquanto a tela de edição/cadastro estiver aberta
      if (typeof client.rpc === 'function') {
        var cadGuardInFlight = false;
        async function verifyCadastroLiveAccess() {
          if (cadGuardInFlight) return;
          cadGuardInFlight = true;
          try {
            var sRes = await client.auth.getSession();
            var curSess = sRes && sRes.data && sRes.data.session;
            if (!curSess || !curSess.user) {
              expelCadastroPage('unauthenticated');
              return;
            }
            if (targetEstIdGuard) {
              var reAccRes = await client.rpc('bdc2027_partner_staff_get_access', {
                p_establishment_id: targetEstIdGuard
              });
              var reAcc = reAccRes && !reAccRes.error ? reAccRes.data : null;
              var reRel = reAcc && reAcc.relationship ? String(reAcc.relationship).toLowerCase() : '';
              if (!reAcc || reAcc.has_access !== true || reAcc.can_edit_establishment !== true || (reRel !== 'owner' && reRel !== 'admin')) {
                expelCadastroPage((reAcc && reAcc.access_denied_reason) || 'revoked_or_inactive');
                return;
              }
            }
          } catch (_) {
          } finally {
            cadGuardInFlight = false;
          }
        }
        if (typeof document !== 'undefined') {
          document.addEventListener('visibilitychange', function () {
            if (!document.hidden) verifyCadastroLiveAccess();
          });
        }
        if (typeof global.addEventListener === 'function') {
          global.addEventListener('focus', function () { verifyCadastroLiveAccess(); });
          global.addEventListener('pageshow', function (ev) {
            if (ev && ev.persisted) verifyCadastroLiveAccess();
          });
        }
        if (client.auth && typeof client.auth.onAuthStateChange === 'function') {
          client.auth.onAuthStateChange(function (event) {
            if (event === 'SIGNED_OUT') expelCadastroPage('signed_out');
          });
        }
      }

      var meta = session.user.user_metadata || {};
      var ownerNameEl = document.getElementById('est-owner-name');
      var ownerPhoneEl = document.getElementById('est-owner-phone');
      var estEmailEl = document.getElementById('est-email');
      var prefillName = (accountPrefill && accountPrefill.full_name) || meta.full_name || (accountPrefill && accountPrefill.email) || session.user.email || '';
      var prefillPhone = (accountPrefill && accountPrefill.phone) || meta.phone || '';
      var prefillEmail = (accountPrefill && accountPrefill.email) || session.user.email || '';
      if (ownerNameEl && !ownerNameEl.value) ownerNameEl.value = prefillName;
      if (ownerPhoneEl && !ownerPhoneEl.value) ownerPhoneEl.value = prefillPhone;
      if (estEmailEl && !estEmailEl.value && !targetEstIdGuard) estEmailEl.value = prefillEmail;
    }

    var typeInput = document.getElementById('est-type');
    var typeSelect = document.getElementById('est-type-select');
    var roomsSection = document.getElementById('section-pousada-rooms');
    var restSection = document.getElementById('section-restaurante-ops');
    var flexSection = document.getElementById('section-flexboat-ops');
    var outrosSection = document.getElementById('section-outros-ops');
    var cadasturField = document.getElementById('field-cadastur');
    var cadasturInput = document.getElementById('est-cadastur');
    var cadasturStatus = document.getElementById('est-cadastur-status');
    var cadasturNone = document.getElementById('est-cadastur-none');

    function updateCategoryView(selected) {
      if (typeInput) typeInput.value = selected;
      if (typeSelect && typeSelect.value !== selected) {
        typeSelect.value = selected;
        if (typeof typeSelect._syncCustomSelect === 'function') {
          typeSelect._syncCustomSelect();
        }
      }

      document.querySelectorAll('[data-est-type]').forEach(function (b) {
        var active = b.getAttribute('data-est-type') === selected;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });

      if (roomsSection) roomsSection.hidden = selected !== 'pousada';
      if (restSection) restSection.hidden = selected !== 'restaurante';
      if (flexSection) flexSection.hidden = selected !== 'flexboat';
      if (outrosSection) outrosSection.hidden = selected !== 'outros';
      if (cadasturField) cadasturField.hidden = false;

      // Resumo Geral exclusivo da categoria Pousada
      var summaryPanel = document.getElementById('gp-summary-panel');
      if (summaryPanel) {
        summaryPanel.hidden = selected !== 'pousada';
      }
    }

    if (typeSelect) {
      typeSelect.addEventListener('change', function () {
        updateCategoryView(typeSelect.value);
      });
    }

    document.querySelectorAll('[data-est-type]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        updateCategoryView(btn.getAttribute('data-est-type'));
      });
    });

    // Seletor Inteligente de CEP (Araçatiba)
    var cepSelect = document.getElementById('est-cep-select');
    var cepInput = document.getElementById('est-address-cep');
    var streetInput = document.getElementById('est-address-street');
    if (cepSelect && cepInput) {
      cepSelect.addEventListener('change', function () {
        if (cepSelect.value !== 'custom') {
          cepInput.value = cepSelect.value;
          if (streetInput && streetInput.value.indexOf('Caminho') === -1) {
            var selectedText = cepSelect.options[cepSelect.selectedIndex].text;
            if (selectedText.indexOf('Caminho') !== -1) {
              var caminhoName = selectedText.split('(')[0].trim();
              streetInput.value = caminhoName + ', S/N - Araçatiba';
            }
          }
        }
      });
    }

    // CADASTUR Não Possui
    if (cadasturNone && cadasturStatus && cadasturInput) {
      cadasturNone.addEventListener('change', function () {
        if (cadasturNone.checked) {
          cadasturStatus.value = 'nao_possui';
          cadasturInput.value = '';
          cadasturInput.disabled = true;
        } else {
          cadasturStatus.value = 'ativo';
          cadasturInput.disabled = false;
        }
      });
    }

    // ============================================================
    // VALIDAÇÃO E MÁSCARAS DE ENTRADA (FRONTEND)
    // ============================================================
    function applyInputMask(inputEl, maskFn) {
      if (!inputEl) return;
      var handler = function () {
        var oldVal = inputEl.value;
        var newVal = maskFn(oldVal);
        if (oldVal !== newVal) {
          inputEl.value = newVal;
        }
      };
      inputEl.addEventListener('input', handler);
      inputEl.addEventListener('blur', handler);
    }

    // Helpers oficiais de CNPJ (Numérico legado e Alfanumérico RFB — IN RFB nº 2.229/2024)
    function normalizeCNPJ(val) {
      if (val == null) return null;
      var trimmed = String(val).trim().toUpperCase();
      if (!trimmed) return '';
      // Rejeita qualquer caractere fora de A-Z, 0-9 e pontuação padrão de CNPJ (., /, -, espaço)
      if (!/^[A-Z0-9./\-\s]+$/.test(trimmed)) return null;
      return trimmed.replace(/[./\-\s]/g, '');
    }

    function formatCNPJ(val) {
      if (!val) return '';
      var raw = String(val).toUpperCase().replace(/[^A-Z0-9]/g, '');
      var p1 = raw.slice(0, 12);
      var p2 = raw.slice(12, 14).replace(/[^0-9]/g, '');
      var d = p1 + p2;
      if (d.length <= 2) return d;
      if (d.length <= 5) return d.slice(0, 2) + '.' + d.slice(2);
      if (d.length <= 8) return d.slice(0, 2) + '.' + d.slice(2, 5) + '.' + d.slice(5);
      if (d.length <= 12) return d.slice(0, 2) + '.' + d.slice(2, 5) + '.' + d.slice(5, 8) + '/' + d.slice(8);
      return d.slice(0, 2) + '.' + d.slice(2, 5) + '.' + d.slice(5, 8) + '/' + d.slice(8, 12) + '-' + d.slice(12, 14);
    }

    // Máscara CNPJ: 00.000.000/0000-00 ou AA.AAA.AAA/AAAA-00
    var cnpjEl = document.getElementById('est-cnpj');
    if (cnpjEl) {
      applyInputMask(cnpjEl, formatCNPJ);

      // Suporte explícito e imediato para eventos de colagem (paste) e preenchimento automático (change)
      ['paste', 'change'].forEach(function (evName) {
        cnpjEl.addEventListener(evName, function () {
          setTimeout(function () {
            var formatted = formatCNPJ(cnpjEl.value);
            if (cnpjEl.value !== formatted) cnpjEl.value = formatted;
          }, 0);
        });
      });
    }

    // Máscara Telefone / WhatsApp: (00) 00000-0000 ou (00) 0000-0000
    ['est-biz-phone', 'est-owner-phone'].forEach(function (pid) {
      var telEl = document.getElementById(pid);
      if (telEl) {
        applyInputMask(telEl, function (v) {
          var d = v.replace(/\D/g, '').slice(0, 11);
          if (d.length <= 2) return d.length > 0 ? '(' + d : d;
          if (d.length <= 6) return '(' + d.slice(0, 2) + ') ' + d.slice(2);
          if (d.length <= 10) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6);
          return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7, 11);
        });
      }
    });

    // Máscara CEP: 00000-000
    var cepInpEl = document.getElementById('est-address-cep');
    if (cepInpEl) {
      applyInputMask(cepInpEl, function (v) {
        var d = v.replace(/\D/g, '').slice(0, 8);
        if (d.length <= 5) return d;
        return d.slice(0, 5) + '-' + d.slice(5, 8);
      });
    }

    // Máscara e restrição estritamente numérica para CADASTUR (somente 0-9, até 14 dígitos)
    var cadasturEl = document.getElementById('est-cadastur');
    if (cadasturEl) {
      applyInputMask(cadasturEl, function (v) {
        return v.replace(/\D/g, '').slice(0, 14);
      });
    }

    // Função de validação matemática de CNPJ (Módulo 11 oficial da Receita Federal - Numérico e Alfanumérico)
    function isValidCNPJ(val) {
      var clean = normalizeCNPJ(val);
      if (!clean || clean.length !== 14) return false;

      // As 12 primeiras posições aceitam A-Z e 0-9; as 2 últimas estritamente 0-9
      if (!/^[A-Z0-9]{12}[0-9]{2}$/.test(clean)) return false;

      // Rejeita sequências numéricas clássicas com todos os dígitos iguais (ex: 00000000000000, 11111111111111)
      if (/^(\d)\1{13}$/.test(clean)) return false;

      var weights1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
      var weights2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

      // Cálculo do 1º Dígito Verificador (DV1) — valor = ASCII - 48
      var s1 = 0;
      for (var i = 0; i < 12; i++) {
        var v1 = clean.charCodeAt(i) - 48;
        s1 += v1 * weights1[i];
      }
      var r1 = s1 % 11;
      var dv1 = r1 < 2 ? 0 : 11 - r1;

      if (parseInt(clean.charAt(12), 10) !== dv1) return false;

      // Cálculo do 2º Dígito Verificador (DV2) — valor = ASCII - 48
      var s2 = 0;
      for (var j = 0; j < 12; j++) {
        var v2 = clean.charCodeAt(j) - 48;
        s2 += v2 * weights2[j];
      }
      s2 += dv1 * weights2[12];
      var r2 = s2 % 11;
      var dv2 = r2 < 2 ? 0 : 11 - r2;

      return parseInt(clean.charAt(13), 10) === dv2;
    }

    global.GPCnpjUtils = {
      normalizeCNPJ: normalizeCNPJ,
      formatCNPJ: formatCNPJ,
      isValidCNPJ: isValidCNPJ
    };

    // ============================================================
    // SISTEMA DE HOSPEDAGEM (Accordion "Escolha a forma de reservas")
    // ============================================================
    var systemInput = document.getElementById('est-hospitality-system');
    var boxPricingCollective = document.getElementById('box-pricing-collective');
    var boxPricingPrivate = document.getElementById('box-pricing-private');

    function applyHospitalitySystem(selectedSystem) {
      var sys = selectedSystem || 'hibrido';
      if (systemInput) systemInput.value = sys;

      document.querySelectorAll('[data-system-opt]').forEach(function (card) {
        var isThis = card.getAttribute('data-system-opt') === sys;
        card.classList.toggle('is-selected', isThis);
        card.setAttribute('aria-checked', isThis ? 'true' : 'false');
        var chooseBtn = card.querySelector('.gp-btn-choose-system');
        if (chooseBtn) {
          chooseBtn.classList.toggle('is-active', isThis);
        }
      });

      if (boxPricingCollective && boxPricingPrivate) {
        if (sys === 'hibrido') {
          boxPricingCollective.hidden = false;
          boxPricingPrivate.hidden = false;
        } else if (sys === 'privativo') {
          boxPricingCollective.hidden = true;
          boxPricingPrivate.hidden = false;
        } else if (sys === 'coletivo') {
          boxPricingCollective.hidden = false;
          boxPricingPrivate.hidden = true;
        }
      }
      if (typeof updateSummaryPanel === 'function') {
        updateSummaryPanel();
      }
    }

    // Gerenciamento de cliques e teclas no Accordion
    document.querySelectorAll('[data-system-opt]').forEach(function (card) {
      var optKey = card.getAttribute('data-system-opt');

      // Botão explícito "ESCOLHER ESTA OPÇÃO"
      var chooseBtn = card.querySelector('.gp-btn-choose-system');
      if (chooseBtn) {
        chooseBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          applyHospitalitySystem(optKey);
        });
      }

      // Controle para expandir/recolher detalhes (apenas um aberto por vez)
      var toggleDetailsBtn = card.querySelector('.gp-system-toggle-details');
      var bodyDetails = card.querySelector('.gp-system-accordion-body');
      if (toggleDetailsBtn && bodyDetails) {
        toggleDetailsBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          var isOpen = !bodyDetails.hidden;
          // Fecha todas as outras explicações
          document.querySelectorAll('.gp-system-accordion-body').forEach(function (b) {
            b.hidden = true;
          });
          document.querySelectorAll('.gp-system-toggle-details').forEach(function (t) {
            t.setAttribute('aria-expanded', 'false');
            t.innerHTML = 'Como funciona ▾';
          });

          if (!isOpen) {
            bodyDetails.hidden = false;
            toggleDetailsBtn.setAttribute('aria-expanded', 'true');
            toggleDetailsBtn.innerHTML = 'Recolher detalhes ▴';
          }
        });
      }

      card.addEventListener('click', function () {
        applyHospitalitySystem(optKey);
      });
      card.addEventListener('keydown', function (e) {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          applyHospitalitySystem(optKey);
        }
      });
    });

    // ============================================================
    // HORÁRIOS 11h e 16h E STATUS DE RECOMENDAÇÃO
    // ============================================================
    var checkinInput = document.getElementById('est-checkin');
    var checkoutInput = document.getElementById('est-checkout');
    var scheduleStatus = document.getElementById('schedule-recommendation-status');

    function updateScheduleStatus() {
      if (!checkinInput || !checkoutInput || !scheduleStatus) return;
      var inVal = (checkinInput.value || '').trim();
      var outVal = (checkoutInput.value || '').trim();
      var isRecommended = (inVal === '11:00' && outVal === '16:00');

      if (isRecommended) {
        scheduleStatus.className = 'gp-schedule-status gp-schedule-status--recommended';
        scheduleStatus.textContent = 'Horários recomendados: 11h / 16h';
      } else {
        scheduleStatus.className = 'gp-schedule-status gp-schedule-status--custom';
        scheduleStatus.textContent = 'Seus horários: ' + (inVal || '—') + ' às ' + (outVal || '—') + '. O hóspede vê antes de reservar.';
      }
    }

    if (checkinInput && checkoutInput) {
      checkinInput.addEventListener('input', updateScheduleStatus);
      checkoutInput.addEventListener('input', updateScheduleStatus);
      updateScheduleStatus();
    }

    // ============================================================
    // ACOMODAÇÕES LISTA — DOIS PONTOS DE ADIÇÃO (TOPO E RODAPÉ)
    // ============================================================
    var roomsList = document.getElementById('rooms-list');
    var addRoomBtn = document.getElementById('btn-add-room');
    var addRoomBtnBottom = document.getElementById('btn-add-room-bottom');

    function addNewRoomType() {
      if (!roomsList) return;
      var invalidRoom = null;
      roomsList.querySelectorAll('.gp-room-item').forEach(function (rEl) {
        if (!invalidRoom && !markRoomLogic(rEl).valid) invalidRoom = rEl;
      });
      if (invalidRoom) {
        invalidRoom.classList.add('gp-room-invalid');
        invalidRoom.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      roomCounter += 1;
      var newCard = createRoomCard(roomCounter);
      roomsList.appendChild(newCard);
      if (typeof updateRoomsCount === 'function') updateRoomsCount();
      if (typeof updateSummaryPanel === 'function') updateSummaryPanel();
      // Foco suave no novo card criado
      var nameInp = newCard.querySelector('.gp-room-name-input');
      if (nameInp) nameInp.focus();
    }

    if (roomsList) {
      if (roomsList.children.length === 0) {
        roomCounter += 1;
        roomsList.appendChild(createRoomCard(roomCounter));
      }
      if (typeof updateRoomsCount === 'function') updateRoomsCount();
      if (typeof updateSummaryPanel === 'function') updateSummaryPanel();

      if (addRoomBtn) {
        addRoomBtn.addEventListener('click', addNewRoomType);
      }
      if (addRoomBtnBottom) {
        addRoomBtnBottom.addEventListener('click', addNewRoomType);
      }
    }

    // Monitoramento dos preços para atualização do resumo em tempo real
    var colPriceInput = document.getElementById('est-price-collective');
    if (colPriceInput) {
      colPriceInput.addEventListener('input', updateSummaryPanel);
    }
    for (var pi = 1; pi <= 6; pi++) {
      var privPriceInput = document.getElementById('est-price-priv-' + pi);
      if (privPriceInput) {
        privPriceInput.addEventListener('input', updateSummaryPanel);
      }
    }

    // Neutralização de scroll acidental (wheel) em inputs numéricos
    document.addEventListener('wheel', function (e) {
      if (document.activeElement && document.activeElement.type === 'number') {
        document.activeElement.blur();
      }
    }, { passive: true });

    document.querySelectorAll('input[type="number"]').forEach(function (numInput) {
      numInput.addEventListener('wheel', function (e) {
        e.preventDefault();
        numInput.blur();
      }, { passive: false });
    });

    // ============================================================
    // FOTOS GERAIS DA POUSADA (Capa + Reordenação Drag & Drop Desktop/Mobile)
    // ============================================================
    selectedPhotos = [];
    var photosInput = document.getElementById('est-photos-input');
    var photosPreview = document.getElementById('est-photos-preview');
    var photoDragFromIdx = null;
    var photoTouchDrag = null;

    function reorderGeneralPhotos(fromIdx, toIdx) {
      if (isNaN(fromIdx) || isNaN(toIdx) || fromIdx === toIdx) return;
      if (fromIdx < 0 || toIdx < 0 || fromIdx >= selectedPhotos.length || toIdx >= selectedPhotos.length) return;
      var moved = selectedPhotos.splice(fromIdx, 1)[0];
      selectedPhotos.splice(toIdx, 0, moved);
      renderGeneralPhotos();
    }

    function setGeneralPhotoAsCover(idx) {
      if (isNaN(idx) || idx <= 0 || idx >= selectedPhotos.length) return;
      reorderGeneralPhotos(idx, 0);
    }

    function clearGeneralPhotoDragVisuals() {
      if (!photosPreview) return;
      photosPreview.querySelectorAll('.gp-photo-thumb.is-dragging, .gp-photo-thumb.is-drop-target').forEach(function (el) {
        el.classList.remove('is-dragging', 'is-drop-target');
      });
    }

    function renderGeneralPhotos() {
      if (!photosPreview) return;
      photosPreview.innerHTML = '';
      selectedPhotos.forEach(function (photoItem, pIdx) {
        var isCover = pIdx === 0;
        var src = previewUrl(photoItem);
        var thumb = document.createElement('div');
        thumb.className = 'gp-photo-thumb' + (isCover ? ' is-cover' : '');
        thumb.setAttribute('draggable', 'true');
        thumb.dataset.photoIndex = String(pIdx);
        thumb.innerHTML =
          (src ? '<img loading="lazy" decoding="async" src="' + src + '" alt="Foto do estabelecimento" draggable="false">' : '<span>Reenvie a foto original</span>') +
          '<button type="button" class="gp-photo-drag-handle" title="Arrastar para reordenar" aria-label="Arrastar para reordenar">⋮⋮</button>' +
          '<button type="button" class="gp-photo-remove" aria-label="Remover foto">✕</button>' +
          (isCover ? '' : '<button type="button" class="gp-photo-set-cover" title="Definir como foto de capa">Definir capa</button>');

        var removeBtn = thumb.querySelector('.gp-photo-remove');
        if (removeBtn) {
          removeBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            selectedPhotos.splice(pIdx, 1);
            renderGeneralPhotos();
          });
        }

        var coverBtn = thumb.querySelector('.gp-photo-set-cover');
        if (coverBtn) {
          coverBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            setGeneralPhotoAsCover(pIdx);
          });
        }

        offerReattachment(thumb, selectedPhotos, pIdx, renderGeneralPhotos);
        photosPreview.appendChild(thumb);
      });
    }

    if (photosPreview && !photosPreview.dataset.gpPhotoDndBound) {
      photosPreview.dataset.gpPhotoDndBound = 'true';

      photosPreview.addEventListener('dragstart', function (e) {
        var thumb = e.target.closest('.gp-photo-thumb');
        if (!thumb) return;
        photoDragFromIdx = parseInt(thumb.dataset.photoIndex, 10);
        thumb.classList.add('is-dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          try { e.dataTransfer.setData('text/plain', String(photoDragFromIdx)); } catch (_) {}
        }
      });

      photosPreview.addEventListener('dragover', function (e) {
        if (photoDragFromIdx === null) return;
        var target = e.target.closest('.gp-photo-thumb');
        if (!target) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        photosPreview.querySelectorAll('.gp-photo-thumb.is-drop-target').forEach(function (el) {
          if (el !== target) el.classList.remove('is-drop-target');
        });
        var toIdx = parseInt(target.dataset.photoIndex, 10);
        if (toIdx !== photoDragFromIdx) target.classList.add('is-drop-target');
      });

      photosPreview.addEventListener('dragleave', function (e) {
        var target = e.target.closest('.gp-photo-thumb');
        if (target && !target.contains(e.relatedTarget)) {
          target.classList.remove('is-drop-target');
        }
      });

      photosPreview.addEventListener('drop', function (e) {
        if (photoDragFromIdx === null) return;
        var target = e.target.closest('.gp-photo-thumb');
        e.preventDefault();
        var from = photoDragFromIdx;
        var to = target ? parseInt(target.dataset.photoIndex, 10) : from;
        photoDragFromIdx = null;
        clearGeneralPhotoDragVisuals();
        if (!isNaN(to) && to !== from) {
          reorderGeneralPhotos(from, to);
        }
      });

      photosPreview.addEventListener('dragend', function () {
        photoDragFromIdx = null;
        clearGeneralPhotoDragVisuals();
      });

      // Mobile / Touch Drag via alça .gp-photo-drag-handle
      photosPreview.addEventListener('pointerdown', function (e) {
        if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
        var handle = e.target.closest('.gp-photo-drag-handle');
        if (!handle) return;
        var thumb = handle.closest('.gp-photo-thumb');
        if (!thumb) return;
        e.preventDefault();
        var idx = parseInt(thumb.dataset.photoIndex, 10);
        photoTouchDrag = { pointerId: e.pointerId, fromIdx: idx, toIdx: idx, handle: handle };
        thumb.classList.add('is-dragging');
        try { handle.setPointerCapture(e.pointerId); } catch (_) {}
      });

      photosPreview.addEventListener('pointermove', function (e) {
        if (!photoTouchDrag || e.pointerId !== photoTouchDrag.pointerId) return;
        e.preventDefault();
        var hit = document.elementFromPoint(e.clientX, e.clientY);
        var target = hit && hit.closest ? hit.closest('.gp-photo-thumb') : null;
        photosPreview.querySelectorAll('.gp-photo-thumb.is-drop-target').forEach(function (el) {
          if (el !== target) el.classList.remove('is-drop-target');
        });
        if (target && photosPreview.contains(target)) {
          var idx = parseInt(target.dataset.photoIndex, 10);
          if (!isNaN(idx)) {
            photoTouchDrag.toIdx = idx;
            if (idx !== photoTouchDrag.fromIdx) target.classList.add('is-drop-target');
          }
        }
      });

      function finishPhotoTouchDrag(e) {
        if (!photoTouchDrag || e.pointerId !== photoTouchDrag.pointerId) return;
        var from = photoTouchDrag.fromIdx;
        var to = photoTouchDrag.toIdx;
        try { photoTouchDrag.handle.releasePointerCapture(e.pointerId); } catch (_) {}
        photoTouchDrag = null;
        clearGeneralPhotoDragVisuals();
        if (!isNaN(to) && to !== from) {
          reorderGeneralPhotos(from, to);
        }
      }

      photosPreview.addEventListener('pointerup', finishPhotoTouchDrag);
      photosPreview.addEventListener('pointercancel', function (e) {
        if (!photoTouchDrag || e.pointerId !== photoTouchDrag.pointerId) return;
        photoTouchDrag = null;
        clearGeneralPhotoDragVisuals();
      });
    }

    if (photosInput && photosPreview && !photosInput.dataset.gpPhotosBound) {
      photosInput.dataset.gpPhotosBound = 'true';
      photosInput.addEventListener('change', function () {
        addPhotosWithLimit(selectedPhotos, photosInput.files, MAX_GENERAL_PHOTOS, photosInput.closest('.gp-photos-section'));
        photosInput.value = '';
        renderGeneralPhotos();
      });
    }

    // ============================================================
    // LEITURA E RETOMADA DE CADASTRO EXISTENTE OU RASCUNHO (?id= ou ?edit=)
    // ============================================================
    var searchStr = (global.location && global.location.search) || '';
    var urlParams = new URLSearchParams(searchStr);
    var editId = options.editId || urlParams.get('id') || urlParams.get('edit');
    var recordIdInput = document.getElementById('est-record-id');
    if (recordIdInput && editId) recordIdInput.value = editId;

    var openDropId = urlParams.get('openDropdown');
    if (openDropId) {
      setTimeout(function () {
        var targetSel = document.getElementById(openDropId);
        if (targetSel && targetSel.parentNode && targetSel.parentNode.classList.contains('gp-custom-select-wrapper')) {
          var tr = targetSel.parentNode.querySelector('.gp-custom-select-trigger');
          if (tr) tr.click();
        }
      }, 100);
    }

    photoScope = {client: client, id: editId};
    var found = options.registration || null;
    var preloadedOwnerRooms = null;
    var preloadedRoomUnits = null;
    var editLoaded = !editId;
    var originalDetails = {};
    var currentRecordStatus = null;

    // Decisão 40, Fase 5: o campo "Motivo da alteração" só aparece quando
    // o dono está atualizando um cadastro já enviado/aprovado. O admin
    // (Max) não precisa informar motivo para a própria edição.
    function updateChangeReasonVisibility() {
      // Regra Max 21/12/2026: edição livre, sem motivo nem reaprovação.
      var wrap = document.getElementById('gp-change-reason-wrap');
      if (wrap) wrap.hidden = true;
      var alreadyBeyond = Boolean(editId && currentRecordStatus && currentRecordStatus !== 'draft' && currentRecordStatus !== 'in_progress');
      var draftBtnEl = document.getElementById('btn-save-draft');
      if (draftBtnEl && alreadyBeyond && !isAdmin) draftBtnEl.hidden = true;
    }
    var PARTNER_TERMS_VERSION = '1.2';
    var partnerTermsAcceptedThisSave = false;
    function partnerTermsCheckbox() { return document.getElementById('partner-terms-accept'); }
    function renderPartnerTermsStatus(data) {
      var el = document.getElementById('partner-terms-acceptance-status');
      if (!el) return;
      if (!data || !data.accepted) {
        el.hidden = false;
        el.textContent = 'Aceite da versão ' + PARTNER_TERMS_VERSION + ' ainda não registrado.';
        return;
      }
      var when = data.accepted_at ? new Date(data.accepted_at).toLocaleString('pt-BR') : '';
      var who = data.responsible_name || data.accepted_email || 'responsável';
      var origin = data.origin === 'admin_attestation' ? ' · confirmação registrada no painel admin' : '';
      el.hidden = false;
      el.textContent = 'Termos v' + data.terms_version + ' aceitos em ' + when + ' por ' + who + origin + '.'
        + (data.needs_new_acceptance ? ' A versão atual é a v' + (data.current_version || PARTNER_TERMS_VERSION) + ': marque a caixinha para aceitar a nova versão neste envio.' : '');
      var cb = partnerTermsCheckbox();
      if (cb) { cb.checked = !data.needs_new_acceptance; cb.disabled = !data.needs_new_acceptance; }
    }
    async function loadPartnerTermsStatus(registrationId) {
      if (!registrationId || !client || typeof client.rpc !== 'function') return null;
      try {
        var res = await client.rpc('bdc2027_partner_terms_status', { p_registration_id: registrationId });
        if (!res.error && res.data) { renderPartnerTermsStatus(res.data); return res.data; }
      } catch (_) {}
      return null;
    }
    async function acceptPartnerTerms(registrationId) {
      if (!registrationId) throw new Error('Salve o cadastro antes de registrar o aceite dos termos.');
      var res = await client.rpc('bdc2027_partner_terms_accept', {
        p_registration_id: registrationId,
        p_version: PARTNER_TERMS_VERSION,
        p_origin: isAdmin ? 'admin_attestation' : 'partner',
        p_responsible_name: ((document.getElementById('est-owner-name') || {}).value || '').trim() || null,
        p_responsible_role: ((document.getElementById('est-responsible-role') || {}).value || '').trim() || null,
        p_user_agent: (global.navigator && global.navigator.userAgent) || null
      });
      if (res.error || !res.data || res.data.ok !== true) {
        throw (res.error || new Error('Não foi possível registrar o aceite dos termos.'));
      }
      partnerTermsAcceptedThisSave = true;
      renderPartnerTermsStatus(Object.assign({}, res.data, { accepted: true }));
      return res.data;
    }
    var busy = false;
    if (!found && editId && client) {
      try {
        if (global.GPPartnerCore && typeof global.GPPartnerCore.loadEstablishmentBundle === 'function') {
          var editBundle = await global.GPPartnerCore.loadEstablishmentBundle(client, editId);
          if (editBundle && editBundle.ok && editBundle.establishment) {
            found = editBundle.establishment;
            preloadedOwnerRooms = Array.isArray(editBundle.owner_rooms) ? editBundle.owner_rooms : null;
            preloadedRoomUnits = Array.isArray(editBundle.room_units) ? editBundle.room_units : null;
          } else if (editBundle && editBundle.denied) {
            global.GPPartnerCore.revokePageImmediately({
              loginUrl: '../criar-conta/index.html',
              dashboardUrl: '../painel-parceiro/index.html',
              reason: editBundle.reason || 'revoked_or_inactive'
            });
            return;
          }
        }
        if (!found) {
          var dbQuery = await client
            .from('app_bdc2027_owner_registrations')
            .select('*')
            .eq('id', editId)
            .single();

          if (!dbQuery.error && dbQuery.data) {
            found = dbQuery.data;
          }
        }
      } catch (errDb) {
        console.warn('Erro ao carregar cadastro:', errDb);
      }

    }
    try {
      if (found) {
          currentRecordStatus = String(found.status || '').toLowerCase() || null;
          updateChangeReasonVisibility();
          updateCategoryView(found.establishment_type || 'pousada');
          var setVal = function (id, v) { var el = document.getElementById(id); if (el && v != null) el.value = v; };

          var pageHeading = document.getElementById('page-heading');
          if (pageHeading) {
            var rawTitle = found.display_name || '';
            var shortTitle = rawTitle.length > 28 ? rawTitle.substring(0, 26) + '...' : rawTitle;
            pageHeading.textContent = 'Editar: ' + (shortTitle || 'Estabelecimento');
            pageHeading.title = rawTitle;
          }

          setVal('est-name', found.display_name);
          setVal('est-description', found.description);
          var op = found.operational_details || {};
          var loadedCnpj = found.cnpj || op.cnpj || op.cnpj_clean || (op.legal && (op.legal.cnpj || op.legal.cnpj_clean)) || '';
          setVal('est-cnpj', loadedCnpj ? formatCNPJ(loadedCnpj) : '');
          var loadedCadastur = found.cadastur || op.cadastur || op.cadastur_status || (op.legal && op.legal.cadastur) || '';
          setVal('est-cadastur', loadedCadastur);
          setVal('est-maps', found.maps_url || found.google_maps_url || op.maps_url || op.google_maps_url);
          setVal('est-biz-phone', found.whatsapp);
          setVal('est-biz-email', found.contact_email);
          setVal('est-social-instagram', found.instagram || (op.social_links && op.social_links.instagram));
          setVal('est-social-website', found.website || (op.social_links && op.social_links.website));
          setVal('est-social-facebook', found.facebook || (op.social_links && op.social_links.facebook));
          setVal('est-social-tiktok', found.tiktok || (op.social_links && op.social_links.tiktok));
          setVal('est-address-street', found.address);
          setVal('est-address-city', found.city);
          setVal('est-address-state', found.state);
          if (found.cep || found.zip_code || op.cep) setVal('est-address-zip', found.cep || found.zip_code || op.cep);
          if (found.neighborhood || op.neighborhood) setVal('est-address-neighborhood', found.neighborhood || op.neighborhood);
          if (found.checkin_time) setVal('est-checkin', found.checkin_time.slice(0, 5));
          if (found.checkout_time) setVal('est-checkout', found.checkout_time.slice(0, 5));
          updateScheduleStatus();

          var op = found.operational_details || {};
          if (op.hospitality_system) {
            applyHospitalitySystem(op.hospitality_system);
          }
          if (op.pricing_collective != null && op.pricing_collective !== '') {
            setVal('est-price-collective', op.pricing_collective);
          } else {
            var colInput = document.getElementById('est-price-collective');
            if (colInput && !colInput.value) {
              colInput.value = '350.00';
            }
          }
          if (op.pricing_private_tiers) {
            for (var tier = 1; tier <= 6; tier++) {
              if (op.pricing_private_tiers[tier] != null) {
                setVal('est-price-priv-' + tier, op.pricing_private_tiers[tier]);
              }
            }
          }
          if (op.general_amenities) {
            setVal('est-amenities', op.general_amenities);
          }

          // Restaurar campos específicos de Restaurante / Bar (incluindo horários de sexta e sábado — OS 84748)
          if (op.cuisine != null) setVal('rest-cuisine', op.cuisine);
          if (op.capacity != null && !isNaN(op.capacity) && Number(op.capacity) > 0) setVal('rest-capacity', op.capacity);
          if (op.event_schedule && typeof op.event_schedule === 'object') {
            var friSched = op.event_schedule.friday || {};
            var satSched = op.event_schedule.saturday || {};
            var friOpenEl = document.getElementById('rest-fri-open');
            var satOpenEl = document.getElementById('rest-sat-open');
            if (friOpenEl && typeof friSched.open === 'boolean') friOpenEl.checked = friSched.open;
            if (satOpenEl && typeof satSched.open === 'boolean') satOpenEl.checked = satSched.open;
            if (friSched.shift1_start != null) setVal('rest-fri-start1', friSched.shift1_start);
            if (friSched.shift1_end != null) setVal('rest-fri-end1', friSched.shift1_end);
            if (friSched.shift2_start != null) setVal('rest-fri-start2', friSched.shift2_start);
            if (friSched.shift2_end != null) setVal('rest-fri-end2', friSched.shift2_end);
            if (satSched.shift1_start != null) setVal('rest-sat-start1', satSched.shift1_start);
            if (satSched.shift1_end != null) setVal('rest-sat-end1', satSched.shift1_end);
            if (satSched.shift2_start != null) setVal('rest-sat-start2', satSched.shift2_start);
            if (satSched.shift2_end != null) setVal('rest-sat-end2', satSched.shift2_end);
          }

          // Restaurar campos específicos de Transporte Marítimo e Outros
          if (op.vessel_type) setVal('flex-vessel-type', op.vessel_type);
          if (op.vessel_name) setVal('flex-vessel-name', op.vessel_name);
          if (op.passenger_capacity != null && !isNaN(op.passenger_capacity) && Number(op.passenger_capacity) > 0) setVal('flex-capacity', op.passenger_capacity);
          if (op.pier) setVal('flex-pier', op.pier);
          if (op.routes) setVal('flex-routes', op.routes);
          if (op.tours) setVal('flex-tours', op.tours);
          if (op.service_type) setVal('outros-service-type', op.service_type);
          if (op.hours) setVal('outros-hours', op.hours);

          // Renderizar fotos gerais do estabelecimento
          var resolveUrlFn = (global.SharedEstablishmentForm && global.SharedEstablishmentForm.resolveStorageUrl)
            ? global.SharedEstablishmentForm.resolveStorageUrl
            : function (p) { return typeof p === 'string' && !p.startsWith('http') ? 'https://dsiyqphktrpjohzpixyx.supabase.co/storage/v1/object/public/event-media/' + p.replace(/^\/+/, '') : p; };

          if (photosPreview) {
            var loadedPhotos = (global.GPPartnerCore && typeof global.GPPartnerCore.normalizePhotoList === 'function')
              ? global.GPPartnerCore.normalizePhotoList(found.photos)
              : (Array.isArray(found.photos) ? found.photos.slice() : []);
            if (loadedPhotos.length > 0) {
              selectedPhotos = loadedPhotos.slice();
              renderGeneralPhotos();
            }
            if (selectedPhotos.length < MIN_EXTERNAL_PHOTOS && photosInput) {
              markFieldError(photosInput, 'Envie pelo menos ' + MIN_EXTERNAL_PHOTOS + ' fotos externas do estabelecimento (fachada, entrada e área comum). Agora: ' + selectedPhotos.length + '.');
              var extSec = photosInput.closest('.gp-photos-section');
              if (extSec) extSec.classList.add('gp-photo-box-invalid');
            }
          }

          // Carregar quartos existentes (fonte única via bundle canônico ou fallback Supabase, sem travar conta nova)
          var ownerRoomsData = preloadedOwnerRooms;
          if (!Array.isArray(ownerRoomsData)) {
            var roomsQuery = await client
              .from('app_bdc2027_owner_rooms')
              .select('*')
              .eq('registration_id', editId)
              .order('sort_order', { ascending: true });

            if (roomsQuery.error) throw roomsQuery.error;
            ownerRoomsData = roomsQuery.data || [];
          }
          originalDetails = op;
          var loadedRooms = [];
          if (found.establishment_type === 'pousada') {
            var invUnits = Array.isArray(preloadedRoomUnits) ? preloadedRoomUnits : null;
            if (!Array.isArray(invUnits)) {
              try {
                var targetInnId = (global.GPPartnerCore && typeof global.GPPartnerCore.resolveOperationalInnId === 'function')
                  ? global.GPPartnerCore.resolveOperationalInnId(found, found.id)
                  : (found.inn_id || found.id);
                var inventory = await client.rpc('bdc2027_partner_get_lodging_reservations', { p_inn_id: targetInnId });
                if (!inventory.error && inventory.data && Array.isArray(inventory.data.units)) {
                  invUnits = inventory.data.units;
                }
              } catch (_) {}
            }

            if (Array.isArray(invUnits) && (invUnits.length > 0 || ownerRoomsData.length > 0)) {
              try {
                loadedRooms = global.GPRoomInventory.mergeRooms(ownerRoomsData, op.rooms || [], invUnits);
              } catch (mergeErr) {
                console.warn('Fallback após divergência em mergeRooms:', mergeErr);
                loadedRooms = Array.isArray(op.rooms) && op.rooms.length > 0
                  ? op.rooms.slice()
                  : ownerRoomsData.slice();
              }
            } else if (Array.isArray(op.rooms) && op.rooms.length > 0) {
              loadedRooms = op.rooms.slice();
            } else if (ownerRoomsData.length > 0) {
              loadedRooms = ownerRoomsData.slice();
            }
            if (loadedRooms.length > 0) {
              try {
                await global.GPRoomInventory.resolveLegacy(client, found.id, loadedRooms);
              } catch (legErr) {
                console.warn('Aviso ao resolver fotos legadas:', legErr);
              }
            }
          }
          if (loadedRooms.length > 0 && roomsList) {
            roomsList.innerHTML = '';
            roomCounter = 0;
            loadedRooms.forEach(function (rData) {
              roomCounter += 1;
              // Normalização de bathroom_type para o select do formulário ('privativo' / 'compartilhado')
              if (rData.bathroom_type === 'private') rData.bathroom_type = 'privativo';
              if (rData.bathroom_type === 'shared') rData.bathroom_type = 'compartilhado';

              roomsList.appendChild(createRoomCard(roomCounter, rData));
            });
          }
          if (typeof updateRoomsCount === 'function') updateRoomsCount();
          if (typeof updateSummaryPanel === 'function') updateSummaryPanel();

          if (found.status === 'awaiting_corrections') {
            var corrAlert = document.getElementById('est-form-status');
            if (corrAlert) {
              corrAlert.hidden = false;
              corrAlert.className = 'gp-alert gp-alert-warning gp-form-status';
              corrAlert.textContent = 'Correções solicitadas: ' + (found.corrections_message || 'verifique o cadastro.');
            }
          } else if (found.status === 'draft' || found.status === 'in_progress') {
            var draftAlert = document.getElementById('est-form-status');
            if (draftAlert) {
              draftAlert.hidden = false;
              draftAlert.className = 'gp-alert gp-alert-info gp-form-status';
              draftAlert.textContent = 'Rascunho salvo. Continue de onde parou.';
            }
          }

          // Cadastro já enviado/aprovado: o envio final salva as alterações sem
          // reenviar para análise (o status não é tocado — ver saveForm).
          if (currentRecordStatus && currentRecordStatus !== 'draft' && currentRecordStatus !== 'in_progress') {
            var submitBtnLabel = document.getElementById('btn-submit-est');
            if (submitBtnLabel) submitBtnLabel.textContent = 'Salvar alterações';
          }
        }
      editLoaded = !!found || !editId;
    } catch (errDb) {
      editLoaded = !!found || !editId;
      console.warn('Erro ao carregar cadastro:', errDb);
    } finally {
      if (editLoaded || !editId) {
        form.inert = false;
      }
    }
    if (!editLoaded) {
      var notice = document.getElementById('est-form-status');
      if (notice) { notice.hidden = false; notice.textContent = 'Cadastro incompleto. Recarregue antes de editar.'; }
      return;
    }
    form.inert = false;
    if (editId) loadPartnerTermsStatus(editId);

    // ============================================================
    // VALIDAÇÃO VISUAL POR CAMPO, AUTO-HTTPS E RESUMO CLICÁVEL
    // ============================================================
    function normalizeWebUrl(rawValue) {
      var val = String(rawValue || '').trim();
      if (!val) return '';
      if (/^(javascript|data|vbscript|mailto|tel):/i.test(val)) return val;
      if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(val)) {
        val = 'https://' + val.replace(/^\/+/, '');
      }
      return val;
    }

    function isValidWebUrl(rawValue) {
      var val = normalizeWebUrl(rawValue);
      if (!val || /\s/.test(val)) return false;
      try {
        var parsed = new URL(val);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
        if (!parsed.hostname || !/\.[a-z]{2,}$/i.test(parsed.hostname)) return false;
        return true;
      } catch (_) {
        return false;
      }
    }

    // Inclui https:// automaticamente ao sair dos campos de link (sem exigir www.)
    ['est-maps', 'est-social-website'].forEach(function (fieldId) {
      var inp = document.getElementById(fieldId);
      if (!inp) return;
      inp.addEventListener('blur', function () {
        var raw = String(inp.value || '').trim();
        if (!raw) return;
        var norm = normalizeWebUrl(raw);
        if (isValidWebUrl(norm)) {
          inp.value = norm;
        }
      });
    });

    function isElementVisible(el) {
      if (!el) return false;
      if (el.hidden) return false;
      var cur = el;
      while (cur && cur !== document.body) {
        if (cur.hidden) return false;
        if (typeof global.getComputedStyle === 'function') {
          var st = global.getComputedStyle(cur);
          if (st && (st.display === 'none' || st.visibility === 'hidden')) return false;
        }
        cur = cur.parentElement;
      }
      return true;
    }

    function clearSingleFieldError(el) {
      if (!el) return;
      el.classList.remove('gp-is-invalid');
      el.removeAttribute('aria-invalid');
      var container = el.closest ? (el.closest('.gp-field') || el.parentElement) : el.parentElement;
      if (container) {
        var existing = container.querySelectorAll('.gp-field-error-msg[data-error-for="' + (el.id || el.name || '') + '"]');
        existing.forEach(function (node) { node.remove(); });
        if (!el.id && !el.name) {
          var next = el.nextElementSibling;
          if (next && next.classList && next.classList.contains('gp-field-error-msg')) {
            next.remove();
          }
        }
      }
    }

    function clearAllFieldErrors(formEl) {
      if (!formEl) return;
      formEl.querySelectorAll('.gp-is-invalid').forEach(function (el) {
        el.classList.remove('gp-is-invalid');
        el.removeAttribute('aria-invalid');
      });
      formEl.querySelectorAll('.gp-field-error-msg').forEach(function (node) {
        node.remove();
      });
      formEl.querySelectorAll('.gp-room-invalid').forEach(function (card) {
        card.classList.remove('gp-room-invalid');
      });
      formEl.querySelectorAll('.gp-photo-box-invalid').forEach(function (el) {
        el.classList.remove('gp-photo-box-invalid');
      });
      formEl.querySelectorAll('.gp-room-error-banner').forEach(function (banner) {
        banner.remove();
      });
    }

    function markRoomCardError(roomEl, message) {
      if (!roomEl) return;
      roomEl.classList.add('gp-room-invalid');
      var existing = roomEl.querySelector('.gp-room-error-banner');
      if (existing) existing.remove();
      var banner = document.createElement('div');
      banner.className = 'gp-room-error-banner';
      banner.setAttribute('role', 'alert');
      banner.textContent = message;
      roomEl.insertBefore(banner, roomEl.firstChild);
    }

    function clearRoomCardError(roomEl) {
      if (!roomEl) return;
      roomEl.classList.remove('gp-room-invalid');
      var existing = roomEl.querySelector('.gp-room-error-banner');
      if (existing) existing.remove();
    }

    function markFieldError(el, message) {
      if (!el) return;
      clearSingleFieldError(el);
      el.classList.add('gp-is-invalid');
      el.setAttribute('aria-invalid', 'true');
      var errEl = document.createElement('div');
      errEl.className = 'gp-field-error-msg';
      errEl.setAttribute('role', 'alert');
      errEl.setAttribute('data-error-for', el.id || el.name || '');
      errEl.textContent = message;
      if (el.parentNode) {
        el.parentNode.insertBefore(errEl, el.nextSibling);
      }
    }

    function focusFieldSmoothly(el) {
      if (!el) return;
      try {
        if (typeof el.scrollIntoView === 'function') {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      } catch (_) {}
      try {
        el.focus({ preventScroll: true });
      } catch (_) {
        try { el.focus(); } catch (__) {}
      }
    }

    function renderValidationSummary(statusEl, errors) {
      if (!statusEl) return;
      statusEl.hidden = false;
      statusEl.className = 'gp-alert gp-alert-danger gp-form-status';
      statusEl.innerHTML = '';

      var title = document.createElement('div');
      title.className = 'gp-error-summary-title';
      title.textContent = errors.length === 1
        ? 'Corrija o campo destacado:'
        : 'Corrija os ' + errors.length + ' campos destacados:';
      statusEl.appendChild(title);

      var ul = document.createElement('ul');
      ul.className = 'gp-error-summary-list';
      errors.forEach(function (errItem) {
        var li = document.createElement('li');
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'gp-error-summary-btn';
        btn.textContent = errItem.label + ': ' + errItem.message;
        btn.addEventListener('click', function () {
          focusFieldSmoothly(errItem.el);
        });
        li.appendChild(btn);
        ul.appendChild(li);
      });
      statusEl.appendChild(ul);
    }

    // Limpa o destaque vermelho assim que o usuário corrige o campo ou o quarto
    function onFormCorrection(e) {
      var roomEl = e.target && e.target.closest ? e.target.closest('.gp-room-item') : null;
      if (roomEl) {
        var logic = markRoomLogic(roomEl);
        if (!logic.valid) return;
        clearRoomCardError(roomEl);
      }
      if (e.target && e.target.classList && e.target.classList.contains('gp-is-invalid')) {
        clearSingleFieldError(e.target);
      }
    }
    form.addEventListener('input', onFormCorrection);
    form.addEventListener('change', onFormCorrection);

    // Cadastro existente com erro já abre em vermelho com resumo
    // clicável (auditoria 23/12), sem esperar tentar finalizar.
    // Cadastro novo não abre vermelho; rascunho continua salvando.
    if (editId && found) {
      var openErrors = [];
      function ov(id) { var e = document.getElementById(id); return e ? String(e.value || '').trim() : ''; }
      function oBad(id, label, message) {
        var e = document.getElementById(id);
        if (e) markFieldError(e, message);
        openErrors.push({ el: e, label: label, message: message });
      }
      function oReq(id, label) { if (!ov(id)) { oBad(id, label, 'Campo obrigatório.'); return false; } return true; }
      function oMoney(id) { var v = ov(id); if (v === '') return null; if (v.indexOf(',') !== -1) v = v.replace(/\./g, '').replace(',', '.'); var n = parseFloat(v); return isNaN(n) ? NaN : n; }
      function oShift(dayLabel, openId, s1, e1, s2, e2) {
        var openEl = document.getElementById(openId);
        if (openEl && !openEl.checked) return;
        var a = ov(s1), b = ov(e1), c = ov(s2), d = ov(e2);
        if (!a || !b) { oBad(!a ? s1 : e1, dayLabel, 'Informe início e fim do turno.'); return; }
        if (b <= a) { oBad(e1, dayLabel, 'Fim do turno deve ser depois do início.'); return; }
        if ((c && !d) || (!c && d)) { oBad(!c ? s2 : e2, dayLabel, 'Informe início e fim do 2º turno.'); return; }
        if (c && d) {
          if (d <= c) oBad(e2, dayLabel, 'Fim do 2º turno deve ser depois do início.');
          else if (c < b) oBad(s2, dayLabel, 'Turnos sobrepostos: o 2º turno começa antes de o 1º terminar.');
        }
      }
      var oType = ov('est-type') || 'pousada';
      oReq('est-name', 'Nome do estabelecimento');
      if (oReq('est-cnpj', 'CNPJ / MEI') && !isValidCNPJ(ov('est-cnpj'))) oBad('est-cnpj', 'CNPJ / MEI', 'CNPJ inválido. Confira as 14 posições.');
      oReq('est-description', 'Apresentação do estabelecimento');
      if (oReq('est-biz-phone', 'WhatsApp Comercial')) {
        var pd = ov('est-biz-phone').replace(/\D/g, '');
        if (pd.length < 10 || pd.length > 11) oBad('est-biz-phone', 'WhatsApp Comercial', 'Informe DDD + número válido.');
      }
      if (ov('est-biz-email') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ov('est-biz-email'))) oBad('est-biz-email', 'E-mail Comercial', 'Informe um endereço de e-mail válido.');
      if (selectedPhotos.length < MIN_EXTERNAL_PHOTOS || selectedPhotos.length > MAX_GENERAL_PHOTOS) {
        var extEl = document.getElementById('est-photos-input');
        var extMsg2 = selectedPhotos.length < MIN_EXTERNAL_PHOTOS
          ? 'Envie pelo menos ' + MIN_EXTERNAL_PHOTOS + ' fotos externas. Agora: ' + selectedPhotos.length + '.'
          : 'Fotos externas: máximo ' + MAX_GENERAL_PHOTOS + '. Agora: ' + selectedPhotos.length + '. Remova o excesso.';
        if (extEl) { markFieldError(extEl, extMsg2); var extSec2 = extEl.closest('.gp-photos-section'); if (extSec2) extSec2.classList.add('gp-photo-box-invalid'); }
        openErrors.push({ el: extEl, label: 'Fotos externas', message: extMsg2 });
      }
      if (oType === 'pousada') {
        oReq('est-address-street', 'Logradouro');
        oReq('est-address-neighborhood', 'Bairro / Localidade');
        oReq('est-address-city', 'Cidade');
        if (oReq('est-address-state', 'Estado (UF)') && !/^[A-Za-z]{2}$/.test(ov('est-address-state'))) oBad('est-address-state', 'Estado (UF)', 'Informe a UF com 2 letras.');
        var oci = ov('est-checkin'), oco = ov('est-checkout');
        if (!oci) oBad('est-checkin', 'Check-in', 'Campo obrigatório.');
        if (!oco) oBad('est-checkout', 'Check-out', 'Campo obrigatório.');
        if (oci && oco && oci >= oco) oBad('est-checkout', 'Check-out', 'Horário invertido: check-out deve ser depois do check-in.');
        var osys = ov('est-hospitality-system');
        if (['coletivo', 'privativo', 'hibrido'].indexOf(osys) === -1) {
          openErrors.push({ el: form.querySelector('.gp-system-accordion'), label: 'Forma de reservas', message: 'Escolha coletivo, privativo ou híbrido.' });
        } else {
          if (osys !== 'privativo') { var ocol = oMoney('est-price-collective'); if (ocol == null || !(ocol > 0)) oBad('est-price-collective', 'Tarifa Coletiva', 'Informe uma tarifa maior que zero.'); }
          if (osys !== 'coletivo') {
            var oAny = false;
            for (var ot = 1; ot <= 6; ot++) { var opv = oMoney('est-price-priv-' + ot); if (opv != null) { if (!(opv > 0)) oBad('est-price-priv-' + ot, 'Preço privativo (' + ot + ')', 'Preço deve ser maior que zero.'); else oAny = true; } }
            if (!oAny) oBad('est-price-priv-1', 'Preços privativos', 'Informe pelo menos um preço privativo maior que zero.');
          }
        }
        var roomItems = form.querySelectorAll('.gp-room-item');
        if (roomItems.length === 0) {
          var rSec = document.getElementById('section-pousada-rooms');
          if (rSec) rSec.classList.add('gp-photo-box-invalid');
          openErrors.push({ el: rSec, label: 'Quartos', message: 'Pousada sem quartos: adicione pelo menos um tipo de quarto.' });
        }
        roomItems.forEach(function (rEl) {
          var logic = markRoomLogic(rEl);
          var rn = rEl.querySelector('.gp-room-name-input');
          if (rn && !String(rn.value || '').trim()) { markFieldError(rn, 'Informe o nome desta acomodação.'); openErrors.push({ el: rn, label: 'Quarto', message: 'Informe o nome da acomodação.' }); }
          if (!logic.valid) openErrors.push({ el: rEl, label: 'Quarto "' + ((rn && rn.value) || 'sem nome') + '"', message: logic.beds === 0 ? 'Adicione camas para a capacidade ' + logic.cap + '.' : 'Não fecha: capacidade ' + logic.cap + ', camas para ' + logic.sleeps + '.' });
          var rp = typeof rEl._getRoomPhotos === 'function' ? rEl._getRoomPhotos() : [];
          if (rp.length > MAX_ROOM_PHOTOS) { markRoomCardError(rEl, 'Máximo de ' + MAX_ROOM_PHOTOS + ' fotos por quarto. Agora: ' + rp.length + '.'); openErrors.push({ el: rEl, label: 'Fotos do quarto', message: 'Máximo ' + MAX_ROOM_PHOTOS + ' fotos por quarto. Agora: ' + rp.length + '.' }); }
        });
      } else if (oType === 'restaurante') {
        oReq('rest-cuisine', 'Especialidade / Culinária');
        if (!(parseInt(ov('rest-capacity'), 10) > 0)) oBad('rest-capacity', 'Capacidade de lugares sentados', 'Informe uma capacidade maior que zero.');
        oShift('Sexta-feira', 'rest-fri-open', 'rest-fri-start1', 'rest-fri-end1', 'rest-fri-start2', 'rest-fri-end2');
        oShift('Sábado', 'rest-sat-open', 'rest-sat-start1', 'rest-sat-end1', 'rest-sat-start2', 'rest-sat-end2');
      } else if (oType === 'flexboat') {
        oReq('flex-vessel-type', 'Tipo de Embarcação');
        oReq('flex-vessel-name', 'Nome da Embarcação');
        if (!(parseInt(ov('flex-capacity'), 10) > 0)) oBad('flex-capacity', 'Capacidade de passageiros', 'Informe uma capacidade maior que zero.');
        oReq('flex-pier', 'Píer / Local de embarque');
        oReq('flex-routes', 'Rotas e Travessias Atendidas');
      } else if (oType === 'outros') {
        oReq('outros-service-type', 'Tipo de serviço oferecido');
      }
      if (openErrors.length > 0) {
        renderValidationSummary(document.getElementById('est-form-status'), openErrors);
      }
    }

    // ============================================================
    // SALVAMENTO DE FORMULÁRIO (Rascunho ou Envio Final)
    // ============================================================
    async function saveForm(isDraft) {
      var statusEl = document.getElementById('est-form-status');
      var submitBtn = document.getElementById('btn-submit-est');
      var draftBtn = document.getElementById('btn-save-draft');

      clearAllFieldErrors(form);

      var estType = (document.getElementById('est-type') || {}).value || 'pousada';
      var nameInp = document.getElementById('est-name');
      var cnpjInp = document.getElementById('est-cnpj');
      var cadasturEl = document.getElementById('est-cadastur');
      var mapsInp = document.getElementById('est-maps');
      var descInp = document.getElementById('est-description');
      var phoneInp = document.getElementById('est-biz-phone');
      var emailInp = document.getElementById('est-biz-email');
      var websiteInp = document.getElementById('est-social-website');
      var cepInp = document.getElementById('est-address-cep');

      var estName = ((nameInp || {}).value || '').trim();
      var rawCnpjInput = ((cnpjInp || {}).value || '').trim();
      var normalizedCnpj = normalizeCNPJ(rawCnpjInput);
      var cnpjDigits = normalizedCnpj || rawCnpjInput.toUpperCase().replace(/[^A-Z0-9]/g, '');
      var cnpj = (normalizedCnpj && normalizedCnpj.length === 14) ? formatCNPJ(normalizedCnpj) : rawCnpjInput.toUpperCase();
      if (cnpjInp && normalizedCnpj && normalizedCnpj.length === 14 && cnpjInp.value !== cnpj) {
        cnpjInp.value = cnpj;
      }
      var cadastur = ((cadasturEl || {}).value || '').trim();
      var cadasturSt = ((document.getElementById('est-cadastur-status') || {}).value || 'ativo');
      var rawMapsUrl = ((mapsInp || {}).value || '').trim();
      var mapsUrl = rawMapsUrl ? normalizeWebUrl(rawMapsUrl) : '';
      if (mapsInp && rawMapsUrl && isValidWebUrl(mapsUrl) && mapsInp.value !== mapsUrl) {
        mapsInp.value = mapsUrl;
      }
      var desc = ((descInp || {}).value || '').trim();
      var bizPhone = ((phoneInp || {}).value || '').trim();
      var bizEmail = ((emailInp || {}).value || '').trim();
      var instagram = ((document.getElementById('est-social-instagram') || {}).value || '').trim();
      var facebook = ((document.getElementById('est-social-facebook') || {}).value || '').trim();
      var tiktok = ((document.getElementById('est-social-tiktok') || {}).value || '').trim();
      var rawWebsite = ((websiteInp || {}).value || '').trim();
      var website = rawWebsite ? normalizeWebUrl(rawWebsite) : '';
      if (websiteInp && rawWebsite && isValidWebUrl(website) && websiteInp.value !== website) {
        websiteInp.value = website;
      }

      var street = ((document.getElementById('est-address-street') || {}).value || '').trim();
      var cep = ((cepInp || {}).value || '').trim();
      var city = ((document.getElementById('est-address-city') || {}).value || 'Angra dos Reis').trim();
      var state = ((document.getElementById('est-address-state') || {}).value || 'RJ').trim();
      var checkinTime = ((document.getElementById('est-checkin') || {}).value || '11:00').trim();
      var checkoutTime = ((document.getElementById('est-checkout') || {}).value || '16:00').trim();
      var hospitalitySystem = ((document.getElementById('est-hospitality-system') || {}).value || 'hibrido');
      var generalAmenities = ((document.getElementById('est-amenities') || {}).value || '').trim();

      var priceCollective = (hospitalitySystem === 'privativo')
        ? null
        : (parseFloat((document.getElementById('est-price-collective') || {}).value || '0') || null);
      var priceTiers = {};
      if (hospitalitySystem !== 'coletivo') {
        for (var t = 1; t <= 6; t++) {
          var tierVal = parseFloat((document.getElementById('est-price-priv-' + t) || {}).value || '0');
          if (tierVal > 0) priceTiers[String(t)] = tierVal;
        }
      }

      var validationErrors = [];
      function addValidationError(el, label, message) {
        markFieldError(el, message);
        validationErrors.push({ el: el, label: label, message: message });
      }

      if (!isDraft) {
        partnerTermsAcceptedThisSave = false;
        var termsCheckbox = partnerTermsCheckbox();
        if (!termsCheckbox || !termsCheckbox.checked) {
          addValidationError(termsCheckbox, 'Termos de Compromisso do Parceiro', 'Marque a caixinha de aceite para enviar.');
        }
        if (!estName) {
          addValidationError(nameInp, 'Nome do estabelecimento', 'Campo obrigatório.');
        }

        if (!rawCnpjInput) {
          addValidationError(cnpjInp, 'CNPJ / MEI', 'Campo obrigatório.');
        } else if (!normalizedCnpj || !isValidCNPJ(rawCnpjInput)) {
          addValidationError(cnpjInp, 'CNPJ / MEI', 'CNPJ inválido. Confira as 14 posições.');
        }

        if (!desc) {
          addValidationError(descInp, 'Apresentação do estabelecimento', 'Campo obrigatório.');
        }

        var phoneDigits = bizPhone.replace(/\D/g, '');
        if (!bizPhone) {
          addValidationError(phoneInp, 'WhatsApp Comercial', 'Campo obrigatório.');
        } else if (phoneDigits.length < 10 || phoneDigits.length > 11) {
          addValidationError(phoneInp, 'WhatsApp Comercial', 'Informe DDD + número válido (ex.: (24) 99999-9999).');
        }

        // E-mail Comercial (opcional, mas se preenchido deve ser válido)
        if (bizEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(bizEmail)) {
          addValidationError(emailInp, 'E-mail Comercial', 'Informe um endereço de e-mail válido.');
        }

        // Link do Google Maps (NÃO obrigatório, porém só aceita links válidos — https:// incluído automaticamente)
        if (rawMapsUrl && !isValidWebUrl(rawMapsUrl)) {
          addValidationError(mapsInp, 'Link do Google Maps', 'Link inválido. Ex.: maps.app.goo.gl/…');
        }

        // Site Oficial (NÃO obrigatório, porém se preenchido só aceita links válidos — https:// incluído automaticamente)
        if (rawWebsite && !isValidWebUrl(rawWebsite)) {
          addValidationError(websiteInp, 'Site Oficial', 'Link inválido. Ex.: seusite.com.br');
        }

        // CADASTUR (opcional; se preenchido e não marcado "Não possuo", exige 14 dígitos)
        var cadasturDigits = cadastur.replace(/\D/g, '');
        var isCadasturNone = cadasturNone && cadasturNone.checked;
        if (!isCadasturNone && cadasturDigits.length > 0 && cadasturDigits.length !== 14) {
          addValidationError(cadasturEl, 'CADASTUR', 'Informe os 14 dígitos ou marque "Não possuo".');
        }

        // CEP (valida apenas quando visível — ex.: seção de Pousadas)
        if (cepInp && isElementVisible(cepInp)) {
          var cepDigits = cep.replace(/\D/g, '');
          if (cepDigits.length !== 8) {
            addValidationError(cepInp, 'CEP', 'Informe os 8 dígitos do CEP.');
          }
        }

        // Validação detalhada dos quartos e configuração de camas (quando Pousada)
        if (estType === 'pousada') {
          var allowedBedTypes = Object.keys(BED_SLEEPS);
          Array.prototype.slice.call(form.querySelectorAll('.gp-room-item')).forEach(function (rEl, rIdx) {
            var rNameInp = rEl.querySelector('.gp-room-name-input');
            var rNameVal = ((rNameInp || {}).value || '').trim();
            var roomLabel = rNameVal ? ('Quarto "' + rNameVal + '"') : ('Quarto #' + (rIdx + 1));

            if (!rNameVal && rNameInp) {
              markRoomCardError(rEl, 'Informe o nome desta acomodação.');
              addValidationError(rNameInp, roomLabel, 'Informe o nome da acomodação.');
            }

            var bedRowsCheck = Array.prototype.slice.call(rEl.querySelectorAll('.gp-bed-row'));
            var rCapElCheck = rEl.querySelector('.gp-room-capacity-select') || rEl.querySelector('.gp-room-capacity-input');
            var rCapVal = parseInt((rCapElCheck || {}).value || '0', 10) || 0;

            if (!bedRowsCheck.length) {
              var bedsWrap = rEl.querySelector('.gp-beds-list') || rEl;
              markRoomCardError(rEl, 'Adicione pelo menos uma cama.');
              validationErrors.push({ el: bedsWrap, label: roomLabel, message: 'Adicione pelo menos uma cama.' });
            } else {
              var totalBedSleeps = 0;
              var hasInvalidBed = false;
              bedRowsCheck.forEach(function (bRow) {
                var bSel = bRow.querySelector('.gp-bed-type-select');
                var bTypeVal = String((bSel || {}).value || '').trim();
                if (!bTypeVal || allowedBedTypes.indexOf(bTypeVal) === -1) {
                  hasInvalidBed = true;
                  if (bSel) markFieldError(bSel, 'Selecione um tipo de cama válido.');
                } else {
                  totalBedSleeps += BED_SLEEPS[bTypeVal] || 1;
                }
              });
              if (hasInvalidBed) {
                markRoomCardError(rEl, 'Confira o tipo de cama.');
                validationErrors.push({ el: rEl, label: roomLabel, message: 'Configuração de camas inválida.' });
              } else if (rCapVal > 0 && totalBedSleeps !== rCapVal) {
                var msgCap = 'Configuração de camas inválida: as camas somam ' + totalBedSleeps + ' vaga(s), mas a capacidade selecionada é de ' + rCapVal + ' hóspedes. Adicione camas ou ajuste a capacidade.';
                markRoomCardError(rEl, msgCap);
                if (rCapElCheck) markFieldError(rCapElCheck, 'Capacidade maior que as vagas das camas (' + totalBedSleeps + ').');
                validationErrors.push({ el: rCapElCheck || rEl, label: roomLabel, message: msgCap });
              }
            }

            var roomPhotosCheck = typeof rEl._getRoomPhotos === 'function' ? rEl._getRoomPhotos() : [];
            if (roomPhotosCheck.length > MAX_ROOM_PHOTOS) {
              var rpMsg = 'Este quarto tem ' + roomPhotosCheck.length + ' fotos. Máximo ' + MAX_ROOM_PHOTOS + ': remova o excesso.';
              markRoomCardError(rEl, rpMsg);
              var rpInput = rEl.querySelector('.gp-room-photos-input');
              if (rpInput) markFieldError(rpInput, rpMsg);
              validationErrors.push({ el: rpInput || rEl, label: roomLabel, message: rpMsg });
            }
            if (typeof rEl._getPhysicalUnits === 'function') {
              rEl._getPhysicalUnits().forEach(function (u) {
                if (u && Array.isArray(u.photos) && u.photos.length > MAX_UNIT_PHOTOS) {
                  var upMsg = 'Um quarto tem ' + u.photos.length + ' fotos. Máximo ' + MAX_UNIT_PHOTOS + ' por quarto: remova o excesso.';
                  markRoomCardError(rEl, upMsg);
                  validationErrors.push({ el: rEl, label: roomLabel, message: upMsg });
                }
              });
            }

            Array.prototype.slice.call(rEl.querySelectorAll('.gp-unit-name-input')).forEach(function (inp) {
              if (!String(inp.value || '').trim()) {
                markRoomCardError(rEl, 'Informe o nome de cada quarto.');
                addValidationError(inp, roomLabel + ' (unidade)', 'Informe o nome de cada quarto.');
              }
            });

            // Rótulos de unidade duplicados no mesmo quarto (08/12/2026): recusar
            // antes de enviar, com o nome duplicado na mensagem. O pai conta:
            // o nome da unidade-pai é o próprio nome do quarto (rNameVal).
            var seenUnitNames = {};
            var dupUnitName = null;
            var dupUnitInput = null;
            var allUnitNames = [rNameVal].concat(Array.prototype.slice.call(rEl.querySelectorAll('.gp-unit-name-input')).map(function (inp) { return String(inp.value || '').trim(); }));
            var allUnitInputs = [rNameInp].concat(Array.prototype.slice.call(rEl.querySelectorAll('.gp-unit-name-input')));
            allUnitNames.forEach(function (nm, idx) {
              if (!nm || dupUnitName) return;
              var key = nm.toLowerCase();
              if (seenUnitNames[key]) { dupUnitName = nm; dupUnitInput = allUnitInputs[idx]; }
              else seenUnitNames[key] = true;
            });
            if (dupUnitName) {
              var dupMsg = 'O quarto "' + rNameVal + '" tem duas unidades com o nome "' + dupUnitName + '". Renomeie uma delas.';
              markRoomCardError(rEl, dupMsg);
              addValidationError(dupUnitInput || rEl, roomLabel, dupMsg);
            }
          });
        }
        // ---- Auditoria 23/12 (bloco 1): campos * por categoria,
        // pousada sem quartos/tarifa/horário/endereço barrados.
        // Só no envio final; rascunho continua salvando sempre.
        function fieldVal(id) { var e = document.getElementById(id); return e ? String(e.value || '').trim() : ''; }
        function reqField(id, label) {
          if (!fieldVal(id)) { addValidationError(document.getElementById(id), label, 'Campo obrigatório.'); return false; }
          return true;
        }
        function moneyVal(id) { var v = fieldVal(id); if (v === '') return null; if (v.indexOf(',') !== -1) v = v.replace(/\./g, '').replace(',', '.'); var n = parseFloat(v); return isNaN(n) ? NaN : n; }
        function shiftCheck(dayLabel, openId, s1, e1, s2, e2) {
          var openEl = document.getElementById(openId);
          if (openEl && !openEl.checked) return;
          var a = fieldVal(s1), b = fieldVal(e1), c = fieldVal(s2), d = fieldVal(e2);
          if (!a || !b) { addValidationError(document.getElementById(!a ? s1 : e1), dayLabel, 'Informe início e fim do turno.'); return; }
          if (b <= a) { addValidationError(document.getElementById(e1), dayLabel, 'Fim do turno deve ser depois do início.'); return; }
          if ((c && !d) || (!c && d)) { addValidationError(document.getElementById(!c ? s2 : e2), dayLabel, 'Informe início e fim do 2º turno.'); return; }
          if (c && d) {
            if (d <= c) addValidationError(document.getElementById(e2), dayLabel, 'Fim do 2º turno deve ser depois do início.');
            else if (c < b) addValidationError(document.getElementById(s2), dayLabel, 'Turnos sobrepostos: o 2º turno começa antes de o 1º terminar.');
          }
        }
        if (estType === 'pousada') {
          reqField('est-address-street', 'Logradouro');
          reqField('est-address-neighborhood', 'Bairro / Localidade');
          reqField('est-address-city', 'Cidade');
          if (reqField('est-address-state', 'Estado (UF)') && !/^[A-Za-z]{2}$/.test(fieldVal('est-address-state'))) {
            addValidationError(document.getElementById('est-address-state'), 'Estado (UF)', 'Informe a UF com 2 letras.');
          }
          var ci = fieldVal('est-checkin'), co = fieldVal('est-checkout');
          if (!ci) addValidationError(document.getElementById('est-checkin'), 'Check-in', 'Campo obrigatório.');
          if (!co) addValidationError(document.getElementById('est-checkout'), 'Check-out', 'Campo obrigatório.');
          if (ci && co && ci >= co) addValidationError(document.getElementById('est-checkout'), 'Check-out', 'Horário invertido: check-out deve ser depois do check-in.');
          var sysRaw = fieldVal('est-hospitality-system');
          if (['coletivo', 'privativo', 'hibrido'].indexOf(sysRaw) === -1) {
            validationErrors.push({ el: form.querySelector('.gp-system-accordion') || document.getElementById('est-hospitality-system'), label: 'Forma de reservas', message: 'Escolha coletivo, privativo ou híbrido.' });
          } else {
            if (sysRaw !== 'privativo') {
              var col = moneyVal('est-price-collective');
              if (col == null || !(col > 0)) addValidationError(document.getElementById('est-price-collective'), 'Tarifa Coletiva', 'Informe uma tarifa maior que zero.');
            }
            if (sysRaw !== 'coletivo') {
              var anyPriv = false;
              for (var pt = 1; pt <= 6; pt++) {
                var pv = moneyVal('est-price-priv-' + pt);
                if (pv != null) {
                  if (!(pv > 0)) addValidationError(document.getElementById('est-price-priv-' + pt), 'Preço privativo (' + pt + ' pessoa' + (pt > 1 ? 's' : '') + ')', 'Preço deve ser maior que zero.');
                  else anyPriv = true;
                }
              }
              if (!anyPriv) addValidationError(document.getElementById('est-price-priv-1'), 'Preços privativos', 'Informe pelo menos um preço privativo maior que zero.');
            }
          }
          if (form.querySelectorAll('.gp-room-item').length === 0) {
            var roomsSec = document.getElementById('section-pousada-rooms') || document.getElementById('rooms-list');
            if (roomsSec) roomsSec.classList.add('gp-photo-box-invalid');
            validationErrors.push({ el: roomsSec, label: 'Quartos', message: 'Pousada sem quartos: adicione pelo menos um tipo de quarto.' });
          }
          form.querySelectorAll('.gp-room-item').forEach(function (rEl) {
            var capEl2 = rEl.querySelector('.gp-room-capacity-select') || rEl.querySelector('.gp-room-capacity-input');
            if (capEl2 && !(parseInt(capEl2.value, 10) > 0)) {
              markRoomCardError(rEl, 'Informe a capacidade do quarto (maior que zero).');
              addValidationError(capEl2, 'Capacidade do quarto', 'Capacidade deve ser maior que zero.');
            }
            var unitsEl2 = rEl.querySelector('.gp-room-units-input') || rEl.querySelector('.gp-room-units-select');
            if (unitsEl2 && !(parseInt(unitsEl2.value, 10) > 0)) {
              markRoomCardError(rEl, 'Informe quantas unidades deste quarto existem (maior que zero).');
              addValidationError(unitsEl2, 'Unidades do quarto', 'Quantidade deve ser maior que zero.');
            }
          });
        } else if (estType === 'restaurante') {
          reqField('rest-cuisine', 'Especialidade / Culinária');
          if (!(parseInt(fieldVal('rest-capacity'), 10) > 0)) addValidationError(document.getElementById('rest-capacity'), 'Capacidade de lugares sentados', 'Informe uma capacidade maior que zero.');
          shiftCheck('Sexta-feira', 'rest-fri-open', 'rest-fri-start1', 'rest-fri-end1', 'rest-fri-start2', 'rest-fri-end2');
          shiftCheck('Sábado', 'rest-sat-open', 'rest-sat-start1', 'rest-sat-end1', 'rest-sat-start2', 'rest-sat-end2');
        } else if (estType === 'flexboat') {
          reqField('flex-vessel-type', 'Tipo de Embarcação');
          reqField('flex-vessel-name', 'Nome da Embarcação');
          if (!(parseInt(fieldVal('flex-capacity'), 10) > 0)) addValidationError(document.getElementById('flex-capacity'), 'Capacidade de passageiros', 'Informe uma capacidade maior que zero.');
          reqField('flex-pier', 'Píer / Local de embarque');
          reqField('flex-routes', 'Rotas e Travessias Atendidas');
        } else if (estType === 'outros') {
          reqField('outros-service-type', 'Tipo de serviço oferecido');
        }
      } else {
        // Modo Rascunho: SEMPRE permite salvar mesmo com campos vazios ou preenchidos incorretamente
        if (!estName) {
          estName = 'Rascunho sem nome';
        }
      }

      if (!isDraft) {
        var extInput = document.getElementById('est-photos-input');
        if (selectedPhotos.length < MIN_EXTERNAL_PHOTOS) {
          var extMsg = 'Envie pelo menos ' + MIN_EXTERNAL_PHOTOS + ' fotos externas do estabelecimento (fachada, entrada e área comum). Agora: ' + selectedPhotos.length + '.';
          if (extInput) {
            markFieldError(extInput, extMsg);
            var extSection = extInput.closest('.gp-photos-section');
            if (extSection) extSection.classList.add('gp-photo-box-invalid');
          }
          validationErrors.push({ el: extInput, label: 'Fotos externas', message: extMsg });
        } else if (selectedPhotos.length > MAX_GENERAL_PHOTOS) {
          var extMaxMsg = 'Fotos externas: máximo ' + MAX_GENERAL_PHOTOS + '. Agora: ' + selectedPhotos.length + '. Remova o excesso.';
          if (extInput) markFieldError(extInput, extMaxMsg);
          validationErrors.push({ el: extInput, label: 'Fotos externas', message: extMaxMsg });
        }
      }

      if (validationErrors.length > 0) {
        renderValidationSummary(statusEl, validationErrors);
        focusFieldSmoothly(validationErrors[0].el);
        return;
      }

      if (statusEl) {
        statusEl.hidden = false;
        statusEl.className = 'gp-alert gp-alert-info gp-form-status';
        statusEl.textContent = isDraft ? 'Salvando rascunho…' : 'Enviando para análise…';
      }
      if (submitBtn) submitBtn.disabled = true;
      if (draftBtn) draftBtn.disabled = true;

      // Coletar quartos cadastrados
      var roomsData = [];
      var allPhysicalUnits = [];
      if (estType === 'pousada') {
        var roomEls = form.querySelectorAll('.gp-room-item');
        roomEls.forEach(function (rEl) {
          var rName = (rEl.querySelector('.gp-room-name-input') || {}).value || '';
          var rUnits = parseInt((rEl.querySelector('.gp-room-units-input') || {}).value || '0', 10);
          var rCapEl = rEl.querySelector('.gp-room-capacity-select') || rEl.querySelector('.gp-room-capacity-input');
          var rCap = parseInt((rCapEl || {}).value || '2', 10);
          var rBath = (rEl.querySelector('.gp-room-bath-select') || {}).value || 'privativo';
          var rExtraAmen = (rEl.querySelector('.gp-room-extra-amenities') || {}).value || '';

          // Uma linha = uma cama = um registro com quantity: 1
          // (quarto misto: 1 casal + 2 beliches = 3 registros).
          var bedConfigs = [];
          rEl.querySelectorAll('.gp-bed-row').forEach(function (bRow) {
            var bType = String((bRow.querySelector('.gp-bed-type-select') || {}).value || 'casal').trim() || 'casal';
            bedConfigs.push({ bed_type: bType, quantity: 1 });
          });

          var checkedAmenities = [];
          rEl.querySelectorAll('.gp-amenities-grid input[type="checkbox"]:checked').forEach(function (chk) {
            checkedAmenities.push(chk.value);
          });
          if (rExtraAmen) checkedAmenities.push(rExtraAmen);

          var rPhotos = typeof rEl._getRoomPhotos === 'function' ? rEl._getRoomPhotos() : [];
          var rPhotoNames = rPhotos.slice();

          var rPhysicalUnits = typeof rEl._getPhysicalUnits === 'function' ? rEl._getPhysicalUnits() : [];
          if (rPhysicalUnits.length === 0 && rUnits > 0) {
            rPhysicalUnits = generatePhysicalUnits(rName, rUnits);
          } else if (rPhysicalUnits.length === 0 && rUnits === 0) {
            var sel = rEl.querySelector('.gp-room-units-select');
            var fallback = sel ? (parseInt(sel.value, 10) || 1) : 1;
            rPhysicalUnits = generatePhysicalUnits(rName, fallback);
            rUnits = rPhysicalUnits.length;
          } else if (rUnits === 0 && rPhysicalUnits.length > 0) {
            rUnits = rPhysicalUnits.length;
          }

          allPhysicalUnits = allPhysicalUnits.concat(rPhysicalUnits);

          if (rName || isDraft) {
            var rRoomId = rEl.dataset.roomId || undefined;
            var rCatalogId = rEl.dataset.catalogRoomId || undefined;
            roomsData.push({
              id: rRoomId,
              catalog_room_id: rCatalogId,
              name: rName || 'Acomodação',
              units_count: rUnits,
              commercial_capacity: rCap,
              bathroom_type: rBath,
              amenities: checkedAmenities,
              beds_configuration: bedConfigs,
              photos: rPhotoNames,
              physical_units: rPhysicalUnits
            });
          }
        });

        if (!isDraft) {
          var emptyChildInput = Array.prototype.slice.call(form.querySelectorAll('.gp-unit-name-input')).find(function (inp) {
            return !String(inp.value || '').trim();
          });
          if (emptyChildInput) {
            if (submitBtn) submitBtn.disabled = false;
            if (draftBtn) draftBtn.disabled = false;
            markFieldError(emptyChildInput, 'Informe o nome de cada quarto.');
            renderValidationSummary(statusEl, [{
              el: emptyChildInput,
              label: 'Nome da acomodação / quarto',
              message: 'Informe o nome de cada quarto.'
            }]);
            focusFieldSmoothly(emptyChildInput);
            return;
          }
        }
      }

      var opDetails = Object.assign({}, originalDetails, {
        hospitality_system: hospitalitySystem,
        pricing_collective: priceCollective,
        pricing_private_tiers: priceTiers,
        checkin_time: checkinTime,
        checkout_time: checkoutTime,
        is_recommended_schedule: (checkinTime === '11:00' && checkoutTime === '16:00'),
        general_amenities: generalAmenities,
        rooms: roomsData,
        physical_units: allPhysicalUnits,
        cadastur: cadastur,
        cadastur_status: cadasturSt,
        cnpj: cnpj,
        cnpj_clean: cnpjDigits,
        legal: {
          cnpj: cnpj,
          cnpj_clean: cnpjDigits,
          cadastur: cadastur
        },
        social_links: {
          facebook: facebook,
          tiktok: tiktok,
          website: website
        }
      });

      if (estType === 'restaurante') {
        opDetails.cuisine = ((document.getElementById('rest-cuisine') || {}).value || '').trim();
        opDetails.capacity = parseInt(((document.getElementById('rest-capacity') || {}).value || '0'), 10) || null;
        opDetails.event_schedule = {
          friday: {
            open: Boolean((document.getElementById('rest-fri-open') || {}).checked),
            shift1_start: ((document.getElementById('rest-fri-start1') || {}).value || '').trim(),
            shift1_end: ((document.getElementById('rest-fri-end1') || {}).value || '').trim(),
            shift2_start: ((document.getElementById('rest-fri-start2') || {}).value || '').trim(),
            shift2_end: ((document.getElementById('rest-fri-end2') || {}).value || '').trim()
          },
          saturday: {
            open: Boolean((document.getElementById('rest-sat-open') || {}).checked),
            shift1_start: ((document.getElementById('rest-sat-start1') || {}).value || '').trim(),
            shift1_end: ((document.getElementById('rest-sat-end1') || {}).value || '').trim(),
            shift2_start: ((document.getElementById('rest-sat-start2') || {}).value || '').trim(),
            shift2_end: ((document.getElementById('rest-sat-end2') || {}).value || '').trim()
          }
        };
      } else if (estType === 'flexboat') {
        opDetails.vessel_type = ((document.getElementById('flex-vessel-type') || {}).value || 'flexboat');
        opDetails.vessel_name = ((document.getElementById('flex-vessel-name') || {}).value || '').trim();
        opDetails.passenger_capacity = parseInt(((document.getElementById('flex-capacity') || {}).value || '0'), 10);
        opDetails.pier = ((document.getElementById('flex-pier') || {}).value || '').trim();
        opDetails.routes = ((document.getElementById('flex-routes') || {}).value || '').trim();
        opDetails.tours = ((document.getElementById('flex-tours') || {}).value || '').trim();
      } else if (estType === 'outros') {
        opDetails.service_type = ((document.getElementById('outros-service-type') || {}).value || '').trim();
        opDetails.hours = ((document.getElementById('outros-hours') || {}).value || '').trim();
      }

      // Decisão 40, Fase 5: quando o dono atualiza um cadastro já enviado
      // ou aprovado (salvamento final, não rascunho), o motivo é
      // obrigatório e o que mudou vai para o histórico do cadastro, por
      // seção — o sino do admin e o e-mail enfileirado leem daqui. O
      // rascunho não avisa (nada muda no site até o envio final) e o
      // admin não precisa informar motivo para a própria edição.
      var updatingApproved = Boolean(
        !isAdmin && !isDraft && editId && currentRecordStatus &&
        currentRecordStatus !== 'draft' && currentRecordStatus !== 'in_progress'
      );
      if (updatingApproved) {
        var changedSections = [];
        var sameJson = function (a, b) { return JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b); };
        var origOp = originalDetails || {};
        var origRec = found || {};
        if (estName !== (origRec.display_name || '') || desc !== (origRec.description || '') ||
            mapsUrl !== (origRec.maps_url || origRec.google_maps_url || '') ||
            street !== (origRec.address || '') || city !== (origRec.city || '') || state !== (origRec.state || '') ||
            bizPhone !== (origRec.whatsapp || '') || bizEmail !== (origRec.contact_email || '') ||
            instagram !== (origRec.instagram || '') || website !== (origRec.website || '') ||
            facebook !== (origRec.facebook || '') || tiktok !== (origRec.tiktok || '')) {
          changedSections.push('Informações gerais');
        }
        if (checkinTime !== String(origRec.checkin_time || '').slice(0, 5) ||
            checkoutTime !== String(origRec.checkout_time || '').slice(0, 5)) {
          changedSections.push('Horários de check-in/check-out');
        }
        if (!sameJson(roomsData, origOp.rooms)) changedSections.push('Quartos');
        if (!sameJson(priceCollective, origOp.pricing_collective) || !sameJson(priceTiers, origOp.pricing_private_tiers)) {
          changedSections.push('Preços');
        }
        if (generalAmenities !== (origOp.general_amenities || '')) changedSections.push('Comodidades');
        if (cnpj !== (origRec.cnpj || origOp.cnpj || '') || cadastur !== (origRec.cadastur || origOp.cadastur || '')) {
          changedSections.push('Dados legais');
        }
        if (!sameJson(selectedPhotos, origRec.photos || [])) changedSections.push('Fotos');
        if (changedSections.length === 0) changedSections.push('Dados do cadastro');
        var changeActor = ((document.getElementById('est-owner-name') || {}).value || '').trim() || 'Proprietário';
        var changeNowIso = new Date().toISOString();
        opDetails.curation = Object.assign({}, origOp.curation || {}, {
          history: (Array.isArray(origOp.curation && origOp.curation.history) ? origOp.curation.history.slice() : [])
        });
        opDetails.curation.history.push({
          id: 'reg-upd-' + editId + '-' + Date.now(),
          type: 'registration_updated',
          event_type: 'registration_updated',
          action: 'registration_updated',
          actor: changeActor,
          submitted_at: changeNowIso,
          created_at: changeNowIso,
          reason: '',
          changes: changedSections,
          changes_text: changedSections.join(', '),
          text: 'Cadastro atualizado: ' + changedSections.join(', ')
        });
      }

      if (!isDraft && editId) await acceptPartnerTerms(editId);
      if (!client || !client.auth) throw new Error('Conexão autenticada obrigatória.');
      var photoNames;
      async function preparePhotos(id) {
        photoNames = await global.GPRoomInventory.savePhotos(client, id, selectedPhotos);
        for (var room of roomsData) {
          room.photos = await global.GPRoomInventory.savePhotos(client, id, room.photos);
          for (var unit of room.physical_units) {
            unit.photos = await global.GPRoomInventory.savePhotos(client, id, unit.photos);
          }
        }
      }
      var mediaPending = selectedPhotos.concat(...roomsData.map(function (r) { return r.photos; }),
        ...allPhysicalUnits.map(function (u) { return u.photos; })).some(function (p) { return p instanceof File; });
      if (editId || !mediaPending) await preparePhotos(editId);

      var isAlreadySubmittedOrBeyond = Boolean(
        editId && currentRecordStatus && currentRecordStatus !== 'draft' && currentRecordStatus !== 'in_progress'
      );
      var deferPromotionToSubmitted = Boolean(
        !isDraft && !isAlreadySubmittedOrBeyond
      );
      var targetStatus = isDraft
        ? (isAlreadySubmittedOrBeyond ? currentRecordStatus : 'in_progress')
        : (deferPromotionToSubmitted ? 'in_progress' : 'submitted');

      if (isAdmin && client && editId) {
        try {
          var adminPayload = {
            display_name: estName,
            establishment_type: estType,
            maps_url: mapsUrl,
            description: desc,
            whatsapp: bizPhone,
            contact_email: bizEmail,
            instagram: instagram,
            address: street,
            city: city,
            state: state,
            checkin_time: checkinTime,
            checkout_time: checkoutTime,
            photos: photoNames,
            operational_details: opDetails
          };

          // Salva quartos na RPC canônica apenas no envio final (no rascunho os dados ficam em operational_details.rooms sem travar)
          if (!isDraft && estType === 'pousada' && Array.isArray(roomsData)) {
            adminPayload.rooms = roomsData;
            try {
              var adminRoomsToSave = roomsData.map(function (rm, idx) {
                var pRoom = {
                  name: rm.name,
                  units_count: rm.units_count,
                  commercial_capacity: rm.commercial_capacity,
                  bathroom_type: (rm.bathroom_type === 'compartilhado' ? 'compartilhado' : 'privativo'),
                  amenities: Array.isArray(rm.amenities) ? rm.amenities : [],
                  beds_configuration: rm.beds_configuration,
                    photos: rm.photos,
                    catalog_room_id: rm.catalog_room_id,
                  sort_order: idx + 1,
                  physical_units: (Array.isArray(rm.physical_units) ? rm.physical_units : []).map(function (u, uIdx) {
                    return {
                      canonical_unit_id: u.canonical_unit_id || null,
                      name: u.name,
                      unit_code: u.unit_code || u.code || String(uIdx + 1),
                      unit_index: u.unit_index || (uIdx + 1),
                      status: (u.status === 'inactive' ? 'inactive' : (u.status === 'maintenance' ? 'maintenance' : 'active')),
                      photos: Array.isArray(u.photos) ? u.photos : []
                    };
                  })
                };
                if (rm.id) pRoom.id = rm.id;
                if (rm.description) pRoom.description = rm.description;
                return pRoom;
              });
              var adminSave = await client.rpc('bdc2027_save_owner_rooms', {
                p_registration_id: editId,
                p_rooms: adminRoomsToSave
              });
              if (adminSave.error || !adminSave.data || !adminSave.data.success) throw adminSave.error || new Error('Quartos não salvos.');
            } catch (errRooms) {
              throw errRooms;
            }
          }

          var updRes = await client.rpc('bdc2027_owner_admin_update', {
            p_registration_id: editId,
            p_payload: adminPayload
          });

          if (updRes && !updRes.error) {
            if (typeof global.showToast === 'function') global.showToast('Alterações administrativas salvas com sucesso!', 'success');
            return true;
          } else {
            // Fallback direto via update
            var directRes = await client.from('app_bdc2027_owner_registrations').update(adminPayload).eq('id', editId);
            if (!directRes.error) {
              if (typeof global.showToast === 'function') global.showToast('Alterações salvas com sucesso!', 'success');
              return true;
            }
          }
        } catch (eAdmin) {
          throw eAdmin;
        }
      }

      if (client && client.auth) {
        try {
          var sRes = await client.auth.getSession();
          var session = sRes && sRes.data && sRes.data.session;
          if (session && session.user) {
            var payload = {
              event_id: 'de8d6a4f-526d-416b-983d-d3249baa6276',
              owner_user_id: session.user.id,
              display_name: estName,
              establishment_type: estType,
              maps_url: mapsUrl,
              description: desc,
              address: street,
              city: city,
              state: state,
              responsible_name: ((document.getElementById('est-owner-name') || {}).value || session.user.email),
              contact_email: bizEmail || session.user.email,
              whatsapp: bizPhone,
              instagram: instagram,
              checkin_time: checkinTime,
              checkout_time: checkoutTime,
              operational_details: opDetails,
              photos: photoNames
            };
            // Nunca toca no status de um cadastro já enviado/aprovado: 'approved' → 'submitted'
            // é barrado pela guarda do banco (42501) e o update falha inteiro — nem os campos
            // (ex.: maps_url) seriam salvos. Sem 'status' no payload, o update salva os
            // campos e o status permanece o atual. Vale também para o rascunho (preserva).
            if (!isAlreadySubmittedOrBeyond) {
              payload.status = targetStatus;
            }

            var saveRes;
            if (editId) {
              saveRes = await client.from('app_bdc2027_owner_registrations').update(payload).eq('id', editId).select().single();
            } else if (!mediaPending) {
              saveRes = await client.from('app_bdc2027_owner_registrations').insert(payload).select().single();
            } else {
              // O Storage autoriza o upload somente após existir o cadastro do titular.
              var initial = Object.assign({}, payload, { status: 'draft', photos: [],
                operational_details: Object.assign({}, opDetails, { rooms: [], physical_units: [] }) });
              saveRes = await client.from('app_bdc2027_owner_registrations').insert(initial).select().single();
              if (!saveRes.error && saveRes.data) {
                editId = saveRes.data.id;
                photoScope.id = editId;
                var draftUrl = new URL(global.location.href);
                draftUrl.searchParams.set('id', editId);
                global.history.replaceState({ id: editId }, '', draftUrl.toString());
                if (recordIdInput) recordIdInput.value = editId;
                try {
                  await preparePhotos(editId);
                  payload.photos = photoNames;
                  saveRes = await client.from('app_bdc2027_owner_registrations').update(payload).eq('id', editId).select().single();
                } catch (uploadError) {
                  throw new Error('Rascunho criado. Fotos e quartos não confirmados; tente novamente neste cadastro. ' + uploadError.message);
                }
              }
            }

            // Checagem rigorosa de erro na persistência do estabelecimento
            if (saveRes && saveRes.error) {
              console.error('Falha na gravação do estabelecimento:', saveRes.error);
              if (statusEl) {
                statusEl.hidden = false;
                statusEl.className = 'gp-alert gp-alert-danger gp-form-status';
                statusEl.textContent = 'Erro ao salvar estabelecimento: ' + (saveRes.error.message || 'Falha de comunicação com o servidor.');
              }
              return; // NUNCA redirecionar em caso de erro!
            }

            if (!saveRes || !saveRes.data) {
              console.error('Resposta vazia na gravação do estabelecimento.');
              if (statusEl) {
                statusEl.hidden = false;
                statusEl.className = 'gp-alert gp-alert-danger gp-form-status';
                statusEl.textContent = 'Erro ao confirmar gravação: nenhuma resposta recebida do servidor.';
              }
              return; // NUNCA redirecionar sem confirmação de gravação!
            }

            var targetEstId = (saveRes.data && saveRes.data.id) || editId;
            if (saveRes.data && saveRes.data.status) {
              currentRecordStatus = String(saveRes.data.status).toLowerCase();
            }

            // ATUALIZAÇÃO IMEDIATA DO CONTEXTO DE GRAVAÇÃO (OS Nº 25)
            // Previne duplicação: se o estabelecimento foi criado/atualizado, operações seguintes DEVEM ser UPDATE!
            editId = targetEstId;
            if (recordIdInput) recordIdInput.value = targetEstId;
            if (global.history && global.history.replaceState) {
              try {
                var currentUrl = new URL(global.location.href);
                currentUrl.searchParams.set('id', targetEstId);
                global.history.replaceState({ id: targetEstId }, '', currentUrl.toString());
              } catch (navErr) {}
            }

            if (!isDraft && !partnerTermsAcceptedThisSave) await acceptPartnerTerms(targetEstId);

            // Em modo rascunho (isDraft), NÃO chama bdc2027_save_owner_rooms para nunca travar o rascunho por erro de quartos/camas;
            // todos os dados parciais já ficam preservados em operational_details.rooms e physical_units para continuar depois.
            if (targetEstId && estType === 'pousada' && !isDraft) {
              try {
                var roomsToSave = roomsData.map(function (rm, idx) {
                  var payloadRoom = {
                    name: rm.name,
                    units_count: rm.units_count,
                    commercial_capacity: rm.commercial_capacity,
                    bathroom_type: (rm.bathroom_type === 'compartilhado' ? 'compartilhado' : 'privativo'),
                    amenities: Array.isArray(rm.amenities) ? rm.amenities : [],
                    beds_configuration: rm.beds_configuration,
                    photos: rm.photos,
                    catalog_room_id: rm.catalog_room_id,
                    sort_order: idx + 1,
                    physical_units: (Array.isArray(rm.physical_units) ? rm.physical_units : []).map(function (u, uIdx) {
                      return {
                        canonical_unit_id: u.canonical_unit_id || null, // null/omitir para nova unidade
                        name: u.name,
                        unit_code: u.unit_code || u.code || String(uIdx + 1),
                        unit_index: u.unit_index || (uIdx + 1),
                        status: (u.status === 'inactive' ? 'inactive' : (u.status === 'maintenance' ? 'maintenance' : 'active')),
                        photos: Array.isArray(u.photos) ? u.photos : []
                      };
                    })
                  };
                  if (rm.id) payloadRoom.id = rm.id;
                  if (rm.description) payloadRoom.description = rm.description;
                  return payloadRoom;
                });

                var saveRoomsError = null;

                // Chamada da RPC idempotente canônica autorizada pelo proprietário (Alternativa A)
                try {
                  var rpcRes = await client.rpc('bdc2027_save_owner_rooms', {
                    p_registration_id: targetEstId,
                    p_rooms: roomsToSave
                  });

                  if (rpcRes && rpcRes.error) {
                    saveRoomsError = rpcRes.error;
                  } else if (!rpcRes || !rpcRes.data || !rpcRes.data.success) {
                    saveRoomsError = new Error('Falha na resposta da RPC bdc2027_save_owner_rooms');
                  } else {
                    // SUCESSO: absorver UUIDs canônicos devolvidos pela RPC para o estado local e DOM
                    var returnedRooms = Array.isArray(rpcRes.data.rooms) ? rpcRes.data.rooms : [];
                    var roomEls = form.querySelectorAll('.gp-room-item');

                    roomsData.forEach(function (rm, rmIdx) {
                      var retRm = returnedRooms.find(function (r) { return rm.id ? r.id === rm.id : r.name === rm.name.trim(); });
                      if (!retRm) throw new Error('Tipo de quarto não confirmado: ' + rm.name);
                      retRm = Object.assign({}, retRm, {physical_units: rm.physical_units.map(function (u) {
                        var confirmed = global.GPRoomInventory.matchUnit(u, retRm.physical_units);
                        if (!confirmed) throw new Error('Unidade não confirmada: ' + u.name);
                        return confirmed;
                      })});
                      if (roomEls[rmIdx] && typeof roomEls[rmIdx]._setCanonicalData === 'function') {
                        roomEls[rmIdx]._setCanonicalData(retRm);
                      }
                      if (roomsData[rmIdx]) {
                        roomsData[rmIdx].id = retRm.id;
                        roomsData[rmIdx].catalog_room_id = retRm.catalog_room_id;
                        // Normaliza retorno da RPC: code -> unit_code, sort_order -> unit_index, private -> privativo
                        if (Array.isArray(retRm.physical_units) && Array.isArray(roomsData[rmIdx].physical_units)) {
                          retRm.physical_units.forEach(function (retU, uIdx) {
                            if (roomsData[rmIdx].physical_units[uIdx]) {
                              roomsData[rmIdx].physical_units[uIdx].canonical_unit_id = retU.canonical_unit_id;
                              roomsData[rmIdx].physical_units[uIdx].unit_code = retU.code || roomsData[rmIdx].physical_units[uIdx].unit_code;
                              roomsData[rmIdx].physical_units[uIdx].unit_index = retU.sort_order || roomsData[rmIdx].physical_units[uIdx].unit_index;
                            }
                          });
                        }
                      }
                    });

                    // Atualiza operational_details com os identificadores canônicos e promove para submitted somente após quartos confirmados
                    opDetails.rooms = roomsData;
                    opDetails.physical_units = allPhysicalUnits;
                    try {
                      var finalUpdatePayload = { operational_details: opDetails };
                      if (deferPromotionToSubmitted) {
                        finalUpdatePayload.status = 'submitted';
                      }
                      var writeIds = await client.from('app_bdc2027_owner_registrations').update(finalUpdatePayload).eq('id', targetEstId).select('id, status').single();
                      if (writeIds.error) throw writeIds.error;
                      if (writeIds.data && writeIds.data.status) {
                        currentRecordStatus = String(writeIds.data.status).toLowerCase();
                      }
                    } catch (eUpdOp) {
                      throw new Error('Quartos salvos; os identificadores não foram confirmados no cadastro: ' + eUpdOp.message);
                    }
                  }
                } catch (rpcEx) {
                  console.error('Exceção ao invocar RPC bdc2027_save_owner_rooms:', rpcEx);
                  saveRoomsError = rpcEx;
                }

                // TRATAMENTO NÃO-DESTRUTIVO DE ERROS:
                // 100% dos fallbacks destrutivos (delete().eq().insert()) foram eliminados.
                // Em caso de erro, NENHUM dado é apagado do banco; todos os campos continuam preenchidos no formulário.
                if (saveRoomsError) {
                  console.error('Erro ao salvar quartos no Supabase:', saveRoomsError);
                  var roomErrText = (saveRoomsError && saveRoomsError.message) ? String(saveRoomsError.message) : String(saveRoomsError);
                  var roomSummaryErrs = [];
                  var roomCardsNow = Array.prototype.slice.call(form.querySelectorAll('.gp-room-item'));
                  roomCardsNow.forEach(function (cardEl, idx) {
                    var cName = ((cardEl.querySelector('.gp-room-name-input') || {}).value || '').trim();
                    var cLabel = cName ? ('Quarto "' + cName + '"') : ('Quarto #' + (idx + 1));
                    var cCapEl = cardEl.querySelector('.gp-room-capacity-select') || cardEl.querySelector('.gp-room-capacity-input');
                    var cCap = parseInt((cCapEl || {}).value || '0', 10) || 0;
                    var cBedRows = Array.prototype.slice.call(cardEl.querySelectorAll('.gp-bed-row'));
                    var cSleeps = 0;
                    cBedRows.forEach(function (br) {
                      var bt = String((br.querySelector('.gp-bed-type-select') || {}).value || '');
                      cSleeps += BED_SLEEPS[bt] || 0;
                    });
                    var isSuspect = (cBedRows.length === 0) || (cCap > 0 && cSleeps !== cCap) || /cama/i.test(roomErrText)
                      || (cName && roomErrText.indexOf(cName) !== -1);
                    if (isSuspect) {
                      var detailMsg = /cama/i.test(roomErrText) && cCap > 0 && cSleeps !== cCap
                        ? (roomErrText + ' (camas somam ' + cSleeps + ' vaga(s) para capacidade de ' + cCap + ' hóspedes).')
                        : roomErrText;
                      markRoomCardError(cardEl, detailMsg);
                      roomSummaryErrs.push({ el: cardEl, label: cLabel, message: detailMsg });
                    }
                  });

                  if (statusEl) {
                    if (roomSummaryErrs.length > 0) {
                      renderValidationSummary(statusEl, roomSummaryErrs);
                      var noteDiv = document.createElement('div');
                      noteDiv.style.cssText = 'margin-top:0.5rem;font-size:0.84rem;opacity:0.9;';
                      noteDiv.textContent = 'Seus dados ficam no formulário. Corrija os quartos destacados ou salve o rascunho.';
                      statusEl.appendChild(noteDiv);
                      focusFieldSmoothly(roomSummaryErrs[0].el);
                    } else {
                      statusEl.hidden = false;
                      statusEl.className = 'gp-alert gp-alert-danger gp-form-status';
                      statusEl.textContent = 'Cadastro salvo. Quartos incompletos: ' + roomErrText + '. Dados mantidos no formulário.';
                    }
                  }
                  // Manter dados intactos, reabilitar botões para tentar novamente ou salvar rascunho
                  var submitBtnRetry = form.querySelector('button[type="submit"]:not(.gp-btn-draft)');
                  if (submitBtnRetry) {
                    submitBtnRetry.disabled = false;
                    submitBtnRetry.textContent = 'Tentar salvar quartos novamente';
                  }
                  if (draftBtn) draftBtn.disabled = false;
                  return;
                }
              } catch (rmErr) {
                throw rmErr;
              }
            }

            if (deferPromotionToSubmitted && currentRecordStatus !== 'submitted') {
              var promoteRes = await client.from('app_bdc2027_owner_registrations')
                .update({ status: 'submitted' }).eq('id', targetEstId).select('id, status').single();
              if (promoteRes.error) throw promoteRes.error;
              currentRecordStatus = 'submitted';
            }

            if (statusEl) {
              statusEl.hidden = false;
              statusEl.className = 'gp-alert gp-alert-success gp-form-status';
              statusEl.textContent = isDraft
                ? 'Rascunho salvo.'
                : (isAlreadySubmittedOrBeyond
                  ? 'Alterações salvas.'
                  : 'Enviado para análise.');
            }

            setTimeout(function () {
              global.location.replace('../painel-parceiro/index.html');
            }, 1200);
            return;
          } else {
            if (statusEl) {
              statusEl.hidden = false;
              statusEl.className = 'gp-alert gp-alert-danger gp-form-status';
              statusEl.textContent = 'Sessão expirada. Faça login de novo.';
            }
            return;
          }
        } catch (dbErr) {
          console.error('Exceção ao salvar no Supabase:', dbErr);
          if (statusEl) {
            statusEl.hidden = false;
            statusEl.className = 'gp-alert gp-alert-danger gp-form-status';
            statusEl.textContent = 'Erro ao processar envio: ' + (dbErr && dbErr.message ? dbErr.message : 'Falha inesperada.');
          }
          return;
        }
      }

      // Modo de fallback local apenas se não houver cliente Supabase configurado
      if (statusEl) {
        statusEl.hidden = false;
        statusEl.className = 'gp-alert gp-alert-warning gp-form-status';
        statusEl.textContent = isDraft
          ? 'Sem conexão. Nada foi salvo.'
          : 'Sem conexão. Nada foi enviado.';
      }
      setTimeout(function () {
        global.location.replace('../painel-parceiro/index.html');
      }, 1000);
    }

    async function submitOnce(draft) {
      if (busy) return;
      busy = true;
      try { await saveForm(draft); }
      catch (err) {
        var notice = document.getElementById('est-form-status');
        notice.hidden = false;
        notice.textContent = err.message || 'Erro ao salvar cadastro.';
      } finally {
        busy = false;
        ['btn-submit-est', 'btn-save-draft'].forEach(function (id) {
          var btn = document.getElementById(id);
          if (btn) btn.disabled = false;
        });
      }
    }
    // Botão Salvar Rascunho
    var draftBtn = document.getElementById('btn-save-draft');
    if (draftBtn) {
      draftBtn.addEventListener('click', function () {
        submitOnce(true);
      });
    }

    // Submit Enviar Cadastro
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      submitOnce(false);
    });
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initCadastroEstabelecimento);
    } else {
      initCadastroEstabelecimento();
    }
  }

  var api = {
    selectedPhotos: selectedPhotos,
    validatePhotoFile: validatePhotoFile,
    createRoomCard: createRoomCard,
    updateRoomCapacity: updateRoomCapacity,
    generatePhysicalUnits: generatePhysicalUnits,
    showRemoveUnitModal: showRemoveUnitModal,
    showProtectedUnitNotice: showProtectedUnitNotice,
    initAccordions: initAccordions,
    initTooltips: initTooltips,
    initCustomSelect: initCustomSelect,
    initAllCustomSelects: initAllCustomSelects,
    closeAllCustomSelects: closeAllCustomSelects,
    updateRoomsCount: updateRoomsCount,
    updateSummaryPanel: updateSummaryPanel,
    initCadastroEstabelecimento: initCadastroEstabelecimento
  };

  global.GPCadastroEstabelecimento = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { GPCadastroEstabelecimento: api };
  }
})(typeof window !== 'undefined' ? window : globalThis);

/* 13/12/2026 — slogan de preço competitivo: cada letra aparece uma
   por vez conforme a página rola para baixo (feedback de Max).
   Escopado só ao slogan; a troca de cores é CSS. Sem JS ou com
   prefers-reduced-motion, a frase fica inteira e visível. */
(function () {
  'use strict';
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  function initSloganLetters() {
    var host = document.querySelector('.gp-private-slogan .gp-slogan-letters');
    if (!host || host.dataset.split === '1') return;
    var text = host.textContent.trim();
    if (!text) return;
    host.dataset.split = '1';
    host.textContent = '';

    var letters = [];
    text.split(/\s+/).forEach(function (word, wi, words) {
      var wordEl = document.createElement('span');
      wordEl.className = 'gp-slogan-word';
      Array.from(word).forEach(function (ch) {
        var letter = document.createElement('span');
        letter.className = 'gp-slogan-letter';
        letter.textContent = ch;
        wordEl.appendChild(letter);
        letters.push(letter);
      });
      host.appendChild(wordEl);
      if (wi < words.length - 1) host.appendChild(document.createTextNode(' '));
    });

    /* Progresso ligado à rolagem: começa quando o slogan entra por
       baixo (topo a 95% da altura da tela) e completa quando chega a
       60%. Só avança — rolar de volta não esconde letra já lida. */
    var shown = 0;
    var ticking = false;
    function reveal() {
      ticking = false;
      var vh = window.innerHeight || document.documentElement.clientHeight;
      var top = host.getBoundingClientRect().top;
      var progress = (vh * 0.95 - top) / (vh * 0.35);
      progress = Math.max(0, Math.min(1, progress));
      var target = Math.round(progress * letters.length);
      while (shown < target) {
        letters[shown].classList.add('is-on');
        shown++;
      }
      if (shown >= letters.length) {
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', onScroll);
      }
    }
    function onScroll() {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(reveal);
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    reveal();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSloganLetters);
  } else {
    initSloganLetters();
  }
})();
