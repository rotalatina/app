/* ============================================================
   ÁREA EXCLUSIVA DO ESTABELECIMENTO — Contexto, Leitor e Equipe
   ============================================================ */
(function (global) {
  'use strict';

  var currentEstId = null;
  var currentEstablishmentData = null;
  var currentReservationsData = [];
  var currentUnitsData = [];
  var gpRenderedUnits = [];
  var unitMapLoaded = false;
  var gpUnitMapPeriodFilters = { startDate: null, endDate: null };
  var currentBlocksData = [];
  var currentExchangesData = [];
  var currentCheckinListData = null;
  var checkinListRequest = 0;
  var pendingBlockActionData = null;
  var pendingExchangeActionData = null;
  var currentClient = null;

  var GP_STAFF_EMPTY_TEXT = 'Nenhuma pessoa autorizada.';
  var gpStaffSubmitInFlight = false;
  var gpCurrentEffectiveAccess = null;
  var gpStaffMsgTimer = null;

  function gpClearStaffMessage() {
    if (gpStaffMsgTimer) {
      clearTimeout(gpStaffMsgTimer);
      gpStaffMsgTimer = null;
    }
    var msgEl = document.getElementById('staff-invite-msg');
    if (msgEl) {
      msgEl.textContent = '';
      msgEl.hidden = true;
      msgEl.className = 'gp-alert';
    }
  }

  function gpResetStaffFormFields() {
    var nameInput = document.getElementById('staff-name');
    var emailInput = document.getElementById('staff-email');
    var roleInput = document.getElementById('staff-role');
    if (nameInput) nameInput.value = '';
    if (emailInput) emailInput.value = '';
    if (roleInput) roleInput.value = '';
  }

  function gpShowStaffMessage(type, text, autoHideMs) {
    if (gpStaffMsgTimer) {
      clearTimeout(gpStaffMsgTimer);
      gpStaffMsgTimer = null;
    }
    var msgEl = document.getElementById('staff-invite-msg');
    if (!msgEl) return;
    if (!text) {
      gpClearStaffMessage();
      return;
    }
    msgEl.className = 'gp-alert gp-alert-' + (type || 'info');
    msgEl.textContent = text;
    msgEl.hidden = false;
    if (autoHideMs && autoHideMs > 0) {
      gpStaffMsgTimer = setTimeout(function () {
        gpClearStaffMessage();
      }, autoHideMs);
    }
  }

  function gpFormatStaffDateTime(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('pt-BR', {
        day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
      });
    } catch (e) {
      return String(iso);
    }
  }

  /* Leitor de parceiros: regras puras compartilhadas pela fila.
     A fila em si fica em cada tela, mas estas decisões precisam ser
     idênticas no nicho e na pousada. */
  function gpReaderNormalizeCode(rawValue) {
    var raw = String(rawValue || '').trim().toUpperCase();
    var match = raw.match(/\bBDC-\d{6}\b/);
    return match ? match[0] : raw.replace(/\s+/g, '');
  }
  function gpReaderSaoPauloParts(date) {
    var d = date instanceof Date ? date : new Date(date || Date.now());
    if (isNaN(d.getTime())) d = new Date();
    try {
      var parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/Sao_Paulo', weekday: 'short',
        hour: '2-digit', hourCycle: 'h23'
      }).formatToParts(d);
      var out = { weekday: '', hour: 0 };
      parts.forEach(function (part) {
        if (part.type === 'weekday') out.weekday = part.value;
        if (part.type === 'hour') out.hour = Number(part.value) || 0;
      });
      return out;
    } catch (_) {
      return { weekday: ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()], hour: d.getHours() };
    }
  }
  function gpReaderMealServicesForWeekday(weekday) {
    if (weekday === 'Fri') return ['refeicao_sexta_almoco', 'refeicao_sexta_jantar'];
    if (weekday === 'Sat') return ['refeicao_sabado_almoco', 'refeicao_sabado_jantar'];
    if (weekday === 'Sun') return ['refeicao_domingo_almoco'];
    return [];
  }
  function gpReaderIsTransientError(err) {
    if (!err) return false;
    if (err.transient === true || err.uncertain === true) return true;
    var status = Number(err.status || err.statusCode || 0);
    if (status === 408 || status === 429 || status >= 500) return true;
    var code = String(err.code || '');
    if (['57014','08000','08003','08006','57P01','57P02','57P03'].indexOf(code) !== -1) return true;
    var msg = String(err.message || err || '').toLowerCase();
    return /failed to fetch|network|fetch failed|timeout|timed out|tempo esgotado|connection|conexão|offline|temporar|service unavailable|bad gateway|gateway timeout/.test(msg);
  }
  function gpReaderBackoffMs(attempts) {
    var n = Math.max(1, Number(attempts) || 1);
    return Math.min(30000, 2000 * Math.pow(2, Math.min(4, n - 1)));
  }
  function gpReaderPresenceSuppresses(lastSeenAt, now) {
    return Boolean(lastSeenAt && now - lastSeenAt < 2500);
  }
  function gpReaderQueueItemsConflict(a, b) {
    if (!a || !b || a.code !== b.code) return false;
    if (!a.serviceType || !b.serviceType) return true;
    return a.serviceType === b.serviceType;
  }
  function gpReaderValidateConfirmation(item, conf) {
    if (!conf || (conf.status !== 'valid' && conf.status !== 'success')) {
      return { ok: false, reason: 'status' };
    }
    var confirmedCode = gpReaderNormalizeCode(conf.credential_code || '');
    if (!confirmedCode || confirmedCode !== item.code) return { ok: false, reason: 'credential_code' };
    if (!conf.service_type || conf.service_type !== item.chosenService) {
      return { ok: false, reason: 'service_type' };
    }
    var redeemedAt = conf.redeemed_at ? new Date(conf.redeemed_at) : null;
    if (!redeemedAt || isNaN(redeemedAt.getTime())) return { ok: false, reason: 'redeemed_at' };
    return { ok: true, credentialCode: confirmedCode, serviceType: conf.service_type, redeemedAt: conf.redeemed_at };
  }

  async function gpCallStaffRpc(client, rpcName, params) {
    if (!client || typeof client.rpc !== 'function') {
      throw new Error('Sessão do portal não inicializada. Recarregue a página e faça login novamente.');
    }

    var rpcRes;
    try {
      rpcRes = params ? await client.rpc(rpcName, params) : await client.rpc(rpcName);
    } catch (networkErr) {
      throw new Error('Não foi possível concluir a comunicação com o servidor. Verifique sua conexão e tente novamente.');
    }

    if (rpcRes && rpcRes.error) {
      var errMsg = rpcRes.error.message || rpcRes.error.details || 'O servidor rejeitou a operação.';
      var rpcErr = new Error(errMsg);
      rpcErr.code = rpcRes.error.code;
      throw rpcErr;
    }

    var data = rpcRes ? rpcRes.data : null;
    if (data && (data.error || data.success === false)) {
      throw new Error(data.error || data.message || 'O servidor não confirmou a operação.');
    }

    return data || {};
  }

  function applyEffectiveAccessToUI(access) {
    if (!access || !access.relationship) return;
    gpCurrentEffectiveAccess = access;

    var roleBadge = document.getElementById('est-access-role-badge');
    var editEstBtn = document.getElementById('btn-edit-establishment');
    var manageRoomsBtn = document.getElementById('btn-gerenciar-quartos');
    var tabVisao = document.getElementById('tab-btn-visao-geral');
    var panelVisao = document.getElementById('panel-visao-geral');
    var tabHospedes = document.getElementById('tab-btn-hospedes-reservas');
    var panelHospedes = document.getElementById('panel-hospedes-reservas');
    var tabCheckin = document.getElementById('tab-btn-checkin-checkout');
    var panelCheckin = document.getElementById('panel-checkin-checkout');
    var cadastroEquipe = document.getElementById('panel-cadastro-equipe');

    if (access.relationship === 'owner' || access.relationship === 'admin') {
      if (roleBadge) roleBadge.hidden = true;
      return;
    }

    if (access.relationship === 'staff_active') {
      var staffRoles = (Array.isArray(access.roles) && access.roles.length)
        ? access.roles.map(function (r) { return String(r || '').toLowerCase(); })
        : (access.role ? [String(access.role).toLowerCase()] : []);
      var roleText = access.roles_label || access.role_label || staffRoles.join(' + ') || 'Colaborador';
      if (roleBadge) {
        roleBadge.textContent = 'Funções: ' + roleText;
        roleBadge.hidden = false;
      }

      var isOwnerOrAdmin = access.relationship === 'owner' || access.relationship === 'admin' || access.is_owner === true || access.is_admin === true;
      var canEditEst = isOwnerOrAdmin;
      var canManageTeam = isOwnerOrAdmin;
      var canValidateVouchers = isOwnerOrAdmin || Boolean(access.can_validate_vouchers === true);
      var hasManagerOps = isOwnerOrAdmin || staffRoles.indexOf('manager') !== -1 || Boolean(access.can_checkin_reservation === true || access.can_view_reports === true);
      var isScannerOnly = !isOwnerOrAdmin && canValidateVouchers && !hasManagerOps;

      // OS 84752: Remove do DOM (nao apenas oculta) equipe e edicao de cadastro para qualquer funcionario
      if (editEstBtn && !canEditEst) editEstBtn.remove();
      if (manageRoomsBtn && !canEditEst) manageRoomsBtn.remove();
      if (cadastroEquipe && !canManageTeam) {
        cadastroEquipe.remove();
        var equipeSwitchBtn = document.getElementById('checkin-switch-equipe');
        if (equipeSwitchBtn) equipeSwitchBtn.remove();
      }

      if (isScannerOnly) {
        if (tabVisao) tabVisao.hidden = true;
        if (panelVisao) { panelVisao.hidden = true; panelVisao.classList.remove('active'); }
        if (tabHospedes) tabHospedes.hidden = true;
        if (panelHospedes) { panelHospedes.hidden = true; panelHospedes.classList.remove('active'); }
        ['panel-mapa-quartos', 'panel-relatorios', 'panel-curadoria', 'panel-cadastro-equipe'].forEach(function (pid) {
          var pel = document.getElementById(pid);
          if (pel) {
            pel.hidden = true;
            if ('open' in pel) pel.open = false;
          }
        });
        document.querySelectorAll('a[href*="cadastro-estabelecimento"]').forEach(function (lnk) {
          lnk.hidden = true;
        });
        if (tabCheckin) {
          tabCheckin.hidden = false;
          tabCheckin.classList.add('active');
          tabCheckin.setAttribute('aria-selected', 'true');
          var lbl = tabCheckin.querySelector('.gp-tab-label');
          if (lbl) lbl.textContent = 'Validador de Voucher';
        }
        if (panelCheckin) {
          panelCheckin.hidden = false;
          panelCheckin.classList.add('active');
        }
      } else if (!canValidateVouchers) {
        // Gerente sem função scanner: não acessa o leitor QR Code de vouchers
        var qrSlotEl = document.getElementById('gp-qr-scanner-slot');
        if (qrSlotEl) qrSlotEl.hidden = true;
        if (tabCheckin && !canManageTeam) tabCheckin.hidden = true;
      }
    }
  }

  async function loadEffectiveAccess(client, estId) {
    try {
      var data = await gpCallStaffRpc(client, 'bdc2027_partner_staff_get_access', {
        p_establishment_id: estId
      });
      if (data && data.relationship) {
        applyEffectiveAccessToUI(data);
        return data;
      }
    } catch (err) {
      console.warn('Não foi possível consultar get_access:', err && err.message);
    }
    return null;
  }

  function gpResolveStaffAccountBadge(s) {
    var accStatus = String((s && s.account_status) || '').toLowerCase();
    if (accStatus === 'linked') {
      return {
        label: 'Conta vinculada',
        cls: 'gp-staff-badge--linked'
      };
    }
    if (s && s.has_auth_account) {
      return {
        label: 'Aguardando primeiro acesso',
        cls: 'gp-staff-badge--pending'
      };
    }
    return {
      label: 'Aguardando conta',
      cls: 'gp-staff-badge--pending'
    };
  }

  function gpRenderStaffCards(listEl, emptyEl, authArr) {
    if (!authArr || !authArr.length) {
      emptyEl.textContent = GP_STAFF_EMPTY_TEXT;
      emptyEl.hidden = false;
      listEl.hidden = true;
      listEl.innerHTML = '';
      return;
    }

    emptyEl.hidden = true;
    listEl.hidden = false;
    var roleLabelsMap = { scanner: 'Validador de voucher', manager: 'Gerente' };
    listEl.innerHTML = authArr.map(function (s) {
      var rolesArr = Array.isArray(s.roles) && s.roles.length
        ? s.roles.map(function (r) { return String(r || '').toLowerCase(); })
        : (s.role ? [String(s.role).toLowerCase()] : ['scanner']);
      var roleBadgesHtml = rolesArr.map(function (r) {
        return '<span class="gp-staff-badge gp-staff-badge--role">' + gpEscapeHtml(roleLabelsMap[r] || r) + '</span>';
      }).join(' ');
      var accBadge = gpResolveStaffAccountBadge(s);
      var isLinked = String(s.account_status || '').toLowerCase() === 'linked';
      var activeBadge = isLinked
        ? (s.is_active
            ? '<span class="gp-staff-badge gp-staff-badge--active">Ativo</span>'
            : '<span class="gp-staff-badge gp-staff-badge--paused">Pausado</span>')
        : '';
      var createdLine = s.created_at ? ('Autorizado em ' + gpFormatStaffDateTime(s.created_at)) : '';
      var displayName = s.full_name || 'Operador';
      var hasScanner = rolesArr.indexOf('scanner') !== -1;
      var hasManager = rolesArr.indexOf('manager') !== -1;

      return (
        '<div class="gp-staff-card gp-staff-auth-card" data-staff-id="' + gpEscapeHtml(s.id) + '">' +
          '<div class="gp-staff-auth-card__info">' +
            '<div class="gp-staff-auth-card__head">' +
              '<strong>' + gpEscapeHtml(displayName) + '</strong>' +
              '<span class="gp-staff-badge ' + accBadge.cls + '">' + gpEscapeHtml(accBadge.label) + '</span>' +
              activeBadge +
            '</div>' +
            '<div class="gp-staff-email">' + gpEscapeHtml(s.email || '—') + '</div>' +
            '<div class="gp-staff-roles-line">' + roleBadgesHtml + '</div>' +
            (createdLine ? '<div class="gp-staff-created">' + gpEscapeHtml(createdLine) + '</div>' : '') +
            '<div class="gp-staff-roles-editor" data-roles-editor="' + gpEscapeHtml(s.id) + '" hidden>' +
              '<div class="gp-staff-editor-title">Funções</div>' +
              '<label class="gp-staff-editor-option">' +
                '<input type="checkbox" data-edit-role="scanner"' + (hasScanner ? ' checked' : '') + '> Validador de voucher' +
              '</label>' +
              '<label class="gp-staff-editor-option">' +
                '<input type="checkbox" data-edit-role="manager"' + (hasManager ? ' checked' : '') + '> Gerente' +
              '</label>' +
              '<div class="gp-staff-editor-actions">' +
                '<button type="button" class="gp-btn gp-btn-primary" data-save-roles="' + gpEscapeHtml(s.id) + '">Salvar funções</button>' +
                '<button type="button" class="gp-btn gp-btn-ghost" data-cancel-roles="' + gpEscapeHtml(s.id) + '">Cancelar</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="gp-staff-actions">' +
            '<button type="button" class="gp-btn gp-btn-ghost" data-open-roles-editor="' + gpEscapeHtml(s.id) + '">Editar funções</button>' +
            (isLinked
              ? '<button type="button" class="gp-btn gp-btn-ghost" data-toggle-staff="' + gpEscapeHtml(s.id) + '" data-active="' + (s.is_active ? 'true' : 'false') + '">' +
                  (s.is_active ? 'Pausar' : 'Ativar') +
                '</button>'
              : '') +
            '<button type="button" class="gp-btn gp-btn-ghost gp-staff-remove" data-remove-staff="' + gpEscapeHtml(s.id) + '" data-staff-name="' + gpEscapeHtml(displayName) + '">Revogar acesso</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  async function loadStaffList(client, estId, options) {
    var loadingEl = document.getElementById('staff-loading');
    var emptyEl = document.getElementById('staff-empty');
    var listEl = document.getElementById('staff-list');
    if (!loadingEl || !emptyEl || !listEl) return;

    if (!options || !options.preserveMessage) {
      gpClearStaffMessage();
    }

    loadingEl.hidden = false;
    emptyEl.hidden = true;
    emptyEl.textContent = GP_STAFF_EMPTY_TEXT;
    listEl.hidden = true;

    try {
      var data = await gpCallStaffRpc(client, 'bdc2027_partner_staff_list_authorizations', {
        p_establishment_id: estId
      });

      loadingEl.hidden = true;
      var authArr = Array.isArray(data.authorizations) ? data.authorizations : [];
      var activeAuthArr = authArr.filter(function (item) {
        return item && item.is_active !== false;
      });
      gpRenderStaffCards(listEl, emptyEl, activeAuthArr);
    } catch (err) {
      loadingEl.hidden = true;
      gpRenderStaffCards(listEl, emptyEl, []);
    }
  }

  async function handleStaffActions(client, estId) {
    var toggleBtn = document.getElementById('btn-toggle-invite-box');
    var formBox = document.getElementById('staff-invite-box');
    var cancelBtn = document.getElementById('btn-cancel-invite-staff');
    var form = document.getElementById('form-invite-staff');
    var listEl = document.getElementById('staff-list');

    gpClearStaffMessage();
    gpResetStaffFormFields();


    if (toggleBtn && formBox && !toggleBtn.dataset.bound) {
      toggleBtn.dataset.bound = 'true';
      toggleBtn.addEventListener('click', function () {
        gpClearStaffMessage();
        var willOpen = formBox.hidden;
        if (willOpen) gpResetStaffFormFields();
        formBox.hidden = !willOpen;
      });
    }
    if (cancelBtn && formBox && !cancelBtn.dataset.bound) {
      cancelBtn.dataset.bound = 'true';
      cancelBtn.addEventListener('click', function () {
        formBox.hidden = true;
        gpResetStaffFormFields();
        gpClearStaffMessage();
      });
    }

    if (form && !form.dataset.bound) {
      form.dataset.bound = 'true';
      ['staff-name', 'staff-email', 'staff-role'].forEach(function (fieldId) {
        var el = document.getElementById(fieldId);
        if (el) {
          el.addEventListener('input', gpClearStaffMessage);
          el.addEventListener('change', gpClearStaffMessage);
        }
      });

      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (gpStaffSubmitInFlight) return;

        var nameInput = document.getElementById('staff-name');
        var emailInput = document.getElementById('staff-email');
        var submitBtn = document.getElementById('btn-submit-invite-staff');

        if (!nameInput || !emailInput) return;

        var fullName = String(nameInput.value || '').trim();
        var email = String(emailInput.value || '').trim().toLowerCase();
        var selectedRoles = Array.prototype.slice.call(form.querySelectorAll('input[name="staff-roles"]:checked'))
          .map(function (cb) { return String(cb.value || '').trim().toLowerCase(); })
          .filter(function (r) { return r === 'scanner' || r === 'manager'; });

        if (!fullName || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          gpShowStaffMessage('danger', 'Informe nome e e-mail válido.');
          return;
        }

        if (!selectedRoles.length) {
          gpShowStaffMessage('danger', 'Selecione ao menos uma função.');
          return;
        }

        gpStaffSubmitInFlight = true;
        var originalBtnText = submitBtn ? submitBtn.textContent : 'Autorizar Acesso';
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = 'Salvando...';
        }
        gpShowStaffMessage('info', 'Autorizando...');

        try {
          var data = await gpCallStaffRpc(client, 'bdc2027_partner_staff_authorize_roles', {
            p_establishment_id: estId,
            p_email: email,
            p_full_name: fullName,
            p_roles: selectedRoles
          });

          if (!data || data.success !== true) {
            throw new Error((data && data.message) || 'O servidor não confirmou o cadastro da autorização.');
          }

          gpShowStaffMessage(
            'success',
            data.message || ('Autorizado: ' + email + '. O acesso libera ao entrar com este e-mail.'),
            7000
          );
          gpResetStaffFormFields();
          await loadStaffList(client, estId, { preserveMessage: true });
        } catch (addErr) {
          gpShowStaffMessage(
            'danger',
            (addErr && addErr.message) || 'Não foi possível autorizar o acesso. Tente novamente.',
            8000
          );
        } finally {
          gpStaffSubmitInFlight = false;
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = originalBtnText;
          }
        }
      });
    }

    if (listEl && !listEl.dataset.bound) {
      listEl.dataset.bound = 'true';
      listEl.addEventListener('click', async function (e) {
        var openEdBtn = e.target.closest('[data-open-roles-editor]');
        if (openEdBtn) {
          var edId = openEdBtn.getAttribute('data-open-roles-editor');
          var edBox = listEl.querySelector('[data-roles-editor="' + edId + '"]');
          if (edBox) edBox.hidden = !edBox.hidden;
          return;
        }
        var cancelEdBtn = e.target.closest('[data-cancel-roles]');
        if (cancelEdBtn) {
          var cId = cancelEdBtn.getAttribute('data-cancel-roles');
          var cBox = listEl.querySelector('[data-roles-editor="' + cId + '"]');
          if (cBox) cBox.hidden = true;
          return;
        }
        var saveRolesBtn = e.target.closest('[data-save-roles]');
        if (saveRolesBtn) {
          var srId = saveRolesBtn.getAttribute('data-save-roles');
          var srBox = listEl.querySelector('[data-roles-editor="' + srId + '"]');
          var newRoles = srBox
            ? Array.prototype.slice.call(srBox.querySelectorAll('input[data-edit-role]:checked')).map(function (cb) { return cb.getAttribute('data-edit-role'); })
            : [];
          if (!newRoles.length) {
            gpShowStaffMessage('danger', 'Mantenha ao menos uma função, ou exclua a pessoa.', 7000);
            return;
          }
          saveRolesBtn.disabled = true;
          try {
            var srData = await gpCallStaffRpc(client, 'bdc2027_partner_staff_set_roles', {
              p_staff_id: srId,
              p_establishment_id: estId,
              p_roles: newRoles
            });
            if (!srData || srData.success !== true) {
              throw new Error((srData && srData.message) || 'O servidor não confirmou a atualização das funções.');
            }
            gpShowToast('Funções atualizadas.', 'success');
            await loadStaffList(client, estId);
          } catch (srErr) {
            gpShowToast((srErr && srErr.message) || 'Falha ao atualizar funções.', 'danger');
          } finally {
            saveRolesBtn.disabled = false;
          }
          return;
        }
        var toggleEl = e.target.closest('[data-toggle-staff]');
        if (toggleEl) {
          var sId = toggleEl.getAttribute('data-toggle-staff');
          var isAct = toggleEl.getAttribute('data-active') === 'true';
          toggleEl.disabled = true;
          try {
            var tData = await gpCallStaffRpc(client, 'bdc2027_partner_staff_set_active', {
              p_staff_id: sId,
              p_establishment_id: estId,
              p_is_active: !isAct,
              p_reason: null
            });
            if (!tData || tData.success !== true) {
              throw new Error((tData && tData.message) || 'O servidor não confirmou a alteração de status.');
            }
            if (typeof global._gpVerifyLiveAccess === 'function') {
              var stillAllowedEstToggle = await global._gpVerifyLiveAccess();
              if (!stillAllowedEstToggle) return;
            }
            gpShowToast(tData.message || (isAct ? 'Acesso pausado.' : 'Acesso reativado.'), 'success');
            await loadStaffList(client, estId);
          } catch (tErr) {
            console.error('Erro ao alternar status do operador:', tErr);
            gpShowToast((tErr && tErr.message) || 'Falha ao atualizar status.', 'danger');
            if (typeof global._gpVerifyLiveAccess === 'function' && (String((tErr && tErr.code) || '') === '42501' || /permiss|autoriz|revog/i.test(String((tErr && tErr.message) || '')))) {
              await global._gpVerifyLiveAccess();
            }
            toggleEl.disabled = false;
          }
          return;
        }

        var removeEl = e.target.closest('[data-remove-staff]');
        if (removeEl) {
          var rmId = removeEl.getAttribute('data-remove-staff');
          var rmName = removeEl.getAttribute('data-staff-name') || 'esta pessoa';
          var staffConfirm = global.GPPartnerCore && typeof global.GPPartnerCore.confirmAction === 'function'
            ? await global.GPPartnerCore.confirmAction({ title: 'Revogar acesso?', description: rmName + ' perde o acesso na hora. A conta dela não é excluída; autorização nunca usada sai do sistema.', confirmLabel: 'Sim, revogar' })
            : { confirmed: false };
          if (staffConfirm.confirmed) {
            removeEl.disabled = true;
            try {
              var revData = await gpCallStaffRpc(client, 'bdc2027_partner_staff_revoke_authorization', {
                p_staff_id: rmId,
                p_establishment_id: estId,
                p_reason: 'Removido pelo responsável no portal'
              });
              if (!revData || revData.success !== true || revData.revoked !== true) {
                throw new Error((revData && revData.message) || 'O servidor não confirmou a revogação.');
              }
              if (typeof global._gpVerifyLiveAccess === 'function') {
                var stillAllowedEstRevoke = await global._gpVerifyLiveAccess();
                if (!stillAllowedEstRevoke) return;
              }
              gpShowToast(revData.hard_delete ? 'Autorização excluída.' : 'Acesso revogado.', 'success');
              await loadStaffList(client, estId);
            } catch (rErr) {
              console.error('Erro ao revogar autorização:', rErr);
              gpShowToast((rErr && rErr.message) || 'Falha ao revogar acesso.', 'danger');
              if (typeof global._gpVerifyLiveAccess === 'function' && (String((rErr && rErr.code) || '') === '42501' || /permiss|autoriz|revog/i.test(String((rErr && rErr.message) || '')))) {
                await global._gpVerifyLiveAccess();
              }
              removeEl.disabled = false;
            }
          }
        }
      });
    }
  }

  function setupVoucherValidation(client, estId) {
    var btnValidate = document.getElementById('btn-validate-voucher');
    var btnClear = document.getElementById('btn-clear-voucher');
    var codeInput = document.getElementById('voucher-code-input');
    var serviceSelect = document.getElementById('voucher-service-select');
    var previewCard = document.getElementById('voucher-preview-card');
    var feedbackBox = document.getElementById('voucher-feedback-box');
    var btnStartCam = document.getElementById('btn-start-camera');
    var btnStopCam = document.getElementById('btn-stop-camera');
    var camViewfinder = document.getElementById('voucher-camera-viewfinder');
    var camPlaceholder = document.getElementById('voucher-camera-placeholder');
    var videoEl = document.getElementById('voucher-video-stream');
    var qrCanvasEl = document.getElementById('voucher-qr-canvas');
    var fileInput = document.getElementById('voucher-file-input');

    if (!btnValidate || !codeInput || !feedbackBox) return;
    if (btnValidate.dataset.readerQueueBound === 'true') return;
    btnValidate.dataset.readerQueueBound = 'true';
    btnValidate.dataset.voucherBound = 'true';

    var escapeFn = gpEscapeHtml;
    var normalizeCode = gpReaderNormalizeCode;
    var isTransientError = gpReaderIsTransientError;
    var backoffMs = gpReaderBackoffMs;
    var presenceSuppresses = gpReaderPresenceSuppresses;
    var queueItemsConflict = gpReaderQueueItemsConflict;
    var validateConfirmation = gpReaderValidateConfirmation;
    function formatFn(iso) {
      if (!iso) return '—';
      try {
        return new Date(iso).toLocaleString('pt-BR', {
          timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit',
          year: 'numeric', hour: '2-digit', minute: '2-digit'
        });
      } catch (_) { return String(iso); }
    }
    var lodgingServiceLabels = {
      hospedagem_checkin: 'Hospedagem — Check-in Pousada',
      hospedagem_checkout: 'Hospedagem — Check-out Pousada'
    };
    var allowedLodgingServices = ['hospedagem_checkin', 'hospedagem_checkout'];
    function labelFn(serviceType, row) {
      return lodgingServiceLabels[serviceType]
        || (row && row.service_label && row.service_type === serviceType ? row.service_label : null)
        || serviceType || '';
    }
    function needsDetail() { return false; }
    function serviceRequired() { return true; }
    function noServiceMessage() { return 'Escolha check-in ou check-out para ler.'; }
    function preselectedService() {
      var value = serviceSelect ? serviceSelect.value : '';
      return allowedLodgingServices.indexOf(value) !== -1 ? value : null;
    }

    /* Catálogo da pousada em segundo plano, só check-in/check-out
       operacionais, preservando o serviço já escolhido: trocar o
       seletor por baixo do operador registrava o serviço errado. */
    if (serviceSelect && client && typeof client.rpc === 'function') {
      (async function loadLodgingCatalog() {
        try {
          var timer = null;
          var catRes = await Promise.race([
            Promise.resolve().then(function () {
              return client.rpc('bdc2027_establishment_service_catalog', { p_establishment_type: 'pousada' });
            }),
            new Promise(function (_, reject) {
              timer = setTimeout(function () { reject(new Error('catalog timeout')); }, 8000);
            })
          ]);
          clearTimeout(timer);
          if (!catRes || catRes.error || !Array.isArray(catRes.data)) return;
          var normalized = catRes.data.map(function (item) {
            if (typeof item === 'string') return { service_type: item, label: lodgingServiceLabels[item] || item };
            if (item && item.service_type) {
              return { service_type: item.service_type, label: item.label || lodgingServiceLabels[item.service_type] || item.service_type };
            }
            return null;
          }).filter(function (item) {
            return item && ['hospedagem_checkin', 'hospedagem_checkout'].indexOf(item.service_type) !== -1;
          });
          if (!normalized.length) return;
          var previous = serviceSelect.value;
          allowedLodgingServices = normalized.map(function (item) { return item.service_type; });
          normalized.forEach(function (item) { lodgingServiceLabels[item.service_type] = item.label; });
          serviceSelect.innerHTML = normalized.map(function (item) {
            return '<option value="' + gpEscapeHtml(item.service_type) + '">' +
              gpEscapeHtml(item.label) + '</option>';
          }).join('');
          serviceSelect.value = allowedLodgingServices.indexOf(previous) !== -1
            ? previous : allowedLodgingServices[0];
          if (typeof gpSyncAllCustomControls === 'function') gpSyncAllCustomControls();
        } catch (_) {}
      })();
    }

    /* ==========================================================
       FILA ÚNICA E PERSISTENTE DO LEITOR
       Câmera, digitação e imagem entram na mesma fila, na ordem
       de leitura. Fechar a câmera ou recarregar não apaga nada:
       a fila mora no localStorage deste estabelecimento e retoma
       sozinha. Ambiguidade fica na cabeça da fila até escolher ou
       cancelar; rede transitória tenta de novo com o mesmo
       p_scan_id/p_scanned_at (backend idempotente por leitura).
       ========================================================== */
    var QUEUE_STORAGE_KEY = 'gp-reader-queue:v1:' + String(estId);
    var RPC_TIMEOUT_MS = 15000;
    var queue = loadQueue();
    var queueProcessing = false;
    var queuePaused = false;
    var queueRetryTimer = null;
    var queueProcessTimer = null;
    var queueOk = 0;
    var queueErrors = 0;
    var storageWarned = false;
    var historyReloadTimer = null;
    var activeStream = null;
    var cameraStarting = false;
    var cameraGeneration = 0;
    var scanTimer = null;
    var barcodeDetector = null;
    var barcodeDetectorFailed = false;
    var presentCodes = {};
    var imageInFlight = false;
    var liveBox = null;
    var btnPauseCam = null;

    if (camViewfinder && !document.getElementById('voucher-live-box')) {
      liveBox = document.createElement('div');
      liveBox.id = 'voucher-live-box';
      liveBox.className = 'gp-reader-live';
      liveBox.setAttribute('role', 'status');
      liveBox.setAttribute('aria-live', 'polite');
      liveBox.innerHTML = '<strong data-live-title>Leitor pronto</strong>' +
        '<span data-live-detail>Abra a câmera ou informe o código.</span>' +
        '<span data-live-count>0 registrados · 0 recusados · 0 na fila</span>';
      camViewfinder.appendChild(liveBox);
      btnPauseCam = document.createElement('button');
      btnPauseCam.type = 'button';
      btnPauseCam.id = 'btn-pause-camera';
      btnPauseCam.className = 'gp-btn gp-btn-ghost gp-btn-pause-camera';
      btnPauseCam.textContent = 'Pausar';
      camViewfinder.appendChild(btnPauseCam);
    } else {
      liveBox = document.getElementById('voucher-live-box');
      btnPauseCam = document.getElementById('btn-pause-camera');
    }

    function newScanId() {
      try {
        if (global.crypto && typeof global.crypto.randomUUID === 'function') return global.crypto.randomUUID();
      } catch (_) {}
      return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
        var r = Math.random() * 16 | 0;
        var v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
      });
    }
    function sanitizeQueueItem(raw) {
      if (!raw || typeof raw !== 'object') return null;
      var code = normalizeCode(raw.code || '');
      if (!code) return null;
      var scannedAt = raw.scannedAt && !isNaN(new Date(raw.scannedAt).getTime())
        ? new Date(raw.scannedAt).toISOString() : new Date().toISOString();
      var state = ['queued','awaiting_choice','retry_wait','failed'].indexOf(raw.state) !== -1
        ? raw.state : 'queued';
      var preview = raw.preview && typeof raw.preview === 'object' ? raw.preview : null;
      if (state === 'awaiting_choice' && !preview) state = 'queued';
      return {
        scanId: String(raw.scanId || newScanId()),
        code: code,
        serviceType: raw.serviceType || null,
        chosenService: raw.chosenService || null,
        detail: raw.detail || null,
        source: raw.source || 'manual',
        scannedAt: scannedAt,
        state: state,
        attempts: Math.max(0, Number(raw.attempts) || 0),
        nextAttemptAt: Math.max(0, Number(raw.nextAttemptAt) || 0),
        preview: preview,
        lastError: raw.lastError || null,
        failedStage: raw.failedStage || null
      };
    }
    function loadQueue() {
      try {
        var raw = global.localStorage && global.localStorage.getItem(QUEUE_STORAGE_KEY);
        var parsed = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(parsed)) return [];
        var seen = {};
        return parsed.map(sanitizeQueueItem).filter(function (item) {
          if (!item || seen[item.scanId]) return false;
          seen[item.scanId] = true;
          return true;
        }).slice(0, 500);
      } catch (_) {
        return [];
      }
    }
    function persistQueue() {
      try {
        if (!global.localStorage) throw new Error('localStorage indisponível');
        if (queue.length) global.localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(queue));
        else global.localStorage.removeItem(QUEUE_STORAGE_KEY);
        return true;
      } catch (_) {
        if (!storageWarned) {
          storageWarned = true;
          showFeedback('warning', '<strong>Fila só nesta tela.</strong><br>Este aparelho não deixou salvar a fila; não recarregue até ela zerar.');
        }
        return false;
      }
    }
    function headItem() { return queue.length ? queue[0] : null; }
    function removeQueueItem(scanId) {
      queue = queue.filter(function (item) { return item.scanId !== scanId; });
      persistQueue();
    }
    function queueRemainingText() {
      return queue.length ? '<br>' + queue.length + (queue.length === 1 ? ' leitura na fila.' : ' leituras na fila.') : '';
    }
    function showFeedback(kind, html, cancelScanId) {
      if (!feedbackBox) return;
      feedbackBox.hidden = false;
      feedbackBox.className = 'gp-alert gp-alert-' + kind;
      feedbackBox.innerHTML = html + (cancelScanId
        ? ' <button type="button" class="gp-btn gp-btn-ghost gp-btn-sm gp-reader-queue-cancel" data-reader-cancel-queue="' + escapeFn(cancelScanId) + '">Cancelar esta leitura</button>'
        : '');
    }
    function renderLive(title, detail, kind) {
      if (liveBox) {
        var titleEl = liveBox.querySelector('[data-live-title]');
        var detailEl = liveBox.querySelector('[data-live-detail]');
        var countEl = liveBox.querySelector('[data-live-count]');
        if (title && titleEl) titleEl.textContent = title;
        if (detail && detailEl) detailEl.textContent = detail;
        if (countEl) {
          countEl.textContent = queueOk + ' registrado' + (queueOk === 1 ? '' : 's') + ' · ' +
            queueErrors + ' recusado' + (queueErrors === 1 ? '' : 's') + ' · ' +
            queue.length + ' na fila';
        }
        liveBox.classList.toggle('gp-reader-live--ok', kind === 'ok');
        liveBox.classList.toggle('gp-reader-live--error', kind === 'error');
        liveBox.classList.toggle('gp-reader-live--paused', queuePaused || Boolean(headItem() && headItem().state === 'awaiting_choice'));
      }
      if (btnPauseCam) btnPauseCam.textContent = queuePaused ? 'Continuar' : 'Pausar';
    }
    function scanSignal(ok) {
      try { if (navigator.vibrate) navigator.vibrate(ok ? 45 : [70, 45, 70]); } catch (_) {}
    }
    function scheduleHistoryReload() {
            if (historyReloadTimer) clearTimeout(historyReloadTimer);
      historyReloadTimer = setTimeout(function () { loadCheckinList(client, estId); }, 700);
    }
    function clearPreviewCard() {
      if (previewCard) {
        previewCard.hidden = true;
        previewCard.innerHTML = '';
        previewCard.dataset.readerScanId = '';
      }
    }
    function rpcWithTimeout(name, params, timeoutMs) {
      var limit = timeoutMs || RPC_TIMEOUT_MS;
      var timer = null;
      var timeout = new Promise(function (_, reject) {
        timer = setTimeout(function () {
          var err = new Error('Tempo esgotado aguardando o servidor.');
          err.transient = true;
          err.code = 'reader_timeout';
          reject(err);
        }, limit);
      });
      var call = Promise.resolve().then(function () { return client.rpc(name, params); });
      return Promise.race([call, timeout]).then(function (res) {
        clearTimeout(timer);
        if (res && res.error) {
          var rpcErr = new Error(res.error.message || res.error.details || 'O servidor recusou a operação.');
          rpcErr.code = res.error.code;
          rpcErr.status = res.error.status || res.status;
          rpcErr.details = res.error.details;
          throw rpcErr;
        }
        return res ? res.data : null;
      }, function (err) {
        clearTimeout(timer);
        throw err;
      });
    }
    function firstRow(data) {
      return Array.isArray(data) ? data[0] : data;
    }
    function uncertainError(message) {
      var err = new Error(message);
      err.transient = true;
      err.uncertain = true;
      return err;
    }
    function sanitizeOptions(row) {
      var opts = row && Array.isArray(row.service_options) ? row.service_options : [];
      return opts.filter(function (o) { return o && o.service_type; }).map(function (o) {
        return {
          service_type: String(o.service_type),
          label: o.label || labelFn(o.service_type),
          available: o.available === true,
          reason: o.reason || null,
          already_redeemed_at: o.already_redeemed_at || null
        };
      });
    }
    function snapshotPreview(row, code) {
      return {
        participant_name: row.participant_name || null,
        credential_code: normalizeCode(row.credential_code || code),
        establishment_name: row.establishment_name || null,
        service_type: row.service_type || null,
        service_label: row.service_label || null,
        service_options: sanitizeOptions(row)
      };
    }
    function renderChoiceCard(item) {
      if (!previewCard || !item || !item.preview) return;
      var preservedRadio = null;
      var preservedDetail = null;
      if (previewCard.dataset.readerScanId === item.scanId && !previewCard.hidden) {
        var currentRadio = previewCard.querySelector('input[name="preview-service-radio"]:checked');
        if (currentRadio) preservedRadio = currentRadio.value;
        var currentDetail = previewCard.querySelector('#voucher-service-detail');
        if (currentDetail) preservedDetail = currentDetail.value;
      }
      var row = item.preview;
      var opts = Array.isArray(row.service_options) ? row.service_options : [];
      var available = opts.filter(function (o) { return o.available === true; });
      var detailNeeded = needsDetail();
      var fixedService = null;
      if (!opts.length && row.service_type) fixedService = row.service_type;
      if (detailNeeded && available.length === 1 && opts.length === 1) fixedService = available[0].service_type;

      var choiceHtml = '';
      if (fixedService) {
        choiceHtml = '<div class="gp-voucher-preview-service">' +
          escapeFn(labelFn(fixedService, row)) + '</div>';
      } else if (opts.length) {
        choiceHtml = '<div class="gp-niche-preview-choice">' +
          '<span class="gp-label gp-niche-preview-choice-label">Atendimento a confirmar</span>' +
          '<div class="gp-niche-preview-options">' +
          opts.map(function (o) {
            var note = o.available
              ? '<span class="gp-niche-option-state gp-niche-option-state--ok">Disponível</span>'
              : '<span class="gp-niche-option-state gp-niche-option-state--off">' +
                escapeFn(o.reason || (o.already_redeemed_at ? 'Já utilizado em ' + formatFn(o.already_redeemed_at) : 'Indisponível')) + '</span>';
            return '<label class="gp-niche-preview-option' + (o.available ? '' : ' is-unavailable') + '">' +
              '<span class="gp-niche-preview-option-main">' +
              '<input type="radio" name="preview-service-radio" value="' + escapeFn(o.service_type) + '"' +
              (o.available ? '' : ' disabled') + '>' +
              '<strong>' + escapeFn(o.label || labelFn(o.service_type)) + '</strong></span>' + note + '</label>';
          }).join('') + '</div></div>';
      }
      var detailHtml = detailNeeded
        ? '<div class="gp-field gp-niche-preview-detail">' +
          '<label class="gp-label" for="voucher-service-detail">Detalhe <span class="gp-label-note">(opcional)</span></label>' +
          '<input type="text" id="voucher-service-detail" class="gp-input" maxlength="160" value="' + escapeFn(item.detail || '') + '" placeholder="Ex.: water bike, caiaque, táxi boat…"></div>'
        : '';
      var behind = queue.length - 1;
      previewCard.hidden = false;
      previewCard.dataset.readerScanId = item.scanId;
      previewCard.innerHTML =
        '<div class="gp-voucher-preview-eyebrow">Escolha para continuar a fila</div>' +
        '<div class="gp-voucher-preview-name">' + escapeFn(row.participant_name || 'Participante') + '</div>' +
        '<div class="gp-voucher-preview-code">Credencial: ' + escapeFn(row.credential_code || item.code) + '</div>' +
        '<div class="gp-voucher-preview-meta">Lido em ' + escapeFn(formatFn(item.scannedAt)) +
        (behind > 0 ? ' · ' + behind + (behind === 1 ? ' leitura aguardando atrás' : ' leituras aguardando atrás') : '') + '</div>' +
        choiceHtml + detailHtml +
        '<div class="gp-voucher-preview-actions">' +
        '<button type="button" class="gp-btn gp-btn-primary" data-reader-confirm-choice' +
        (fixedService ? '' : ' disabled') + '>Confirmar Atendimento</button>' +
        '<button type="button" class="gp-btn gp-btn-ghost" data-reader-cancel-choice>Cancelar leitura</button>' +
        '</div>';
      if (preservedRadio) {
        var radios = previewCard.querySelectorAll('input[name="preview-service-radio"]');
        Array.prototype.forEach.call(radios, function (radio) {
          if (radio.value === preservedRadio && !radio.disabled) radio.checked = true;
        });
        var confirmBtn = previewCard.querySelector('[data-reader-confirm-choice]');
        if (confirmBtn && previewCard.querySelector('input[name="preview-service-radio"]:checked')) {
          confirmBtn.disabled = false;
        }
      }
      if (preservedDetail !== null) {
        var detailEl = previewCard.querySelector('#voucher-service-detail');
        if (detailEl) detailEl.value = preservedDetail;
      }
      renderLive('Escolha o atendimento', item.code + ' · fila aguardando esta escolha.');
    }
    function renderFailedCard(item) {
      if (!previewCard || !item) return;
      var behind = queue.length - 1;
      previewCard.hidden = false;
      previewCard.innerHTML =
        '<div class="gp-voucher-preview-eyebrow">Leitura não concluída</div>' +
        '<div class="gp-voucher-preview-name">' + escapeFn(item.code) + '</div>' +
        '<div class="gp-voucher-preview-service">' +
        escapeFn(labelFn(item.chosenService || item.serviceType) || 'Serviço a definir') + '</div>' +
        '<div class="gp-voucher-preview-meta">Lido em ' + escapeFn(formatFn(item.scannedAt)) +
        (behind > 0 ? ' · ' + behind + (behind === 1 ? ' leitura aguardando atrás' : ' leituras aguardando atrás') : '') + '</div>' +
        '<p class="gp-muted">' + escapeFn(item.lastError || 'O servidor não confirmou esta leitura.') + '</p>' +
        '<div class="gp-voucher-preview-actions">' +
        '<button type="button" class="gp-btn gp-btn-primary" data-reader-retry-failed>Tentar de novo</button>' +
        '<button type="button" class="gp-btn gp-btn-ghost" data-reader-cancel-choice>Cancelar leitura</button>' +
        '</div>';
      renderLive('Leitura aguardando decisão', item.code + ' · tente de novo ou cancele para a fila andar.', 'error');
    }
    function renderHeadCard() {
      var item = headItem();
      if (item && item.state === 'awaiting_choice') { renderChoiceCard(item); return true; }
      if (item && item.state === 'failed') { renderFailedCard(item); return true; }
      clearPreviewCard();
      return false;
    }
    function terminalRefusal(item, row, fallbackMessage) {
      var status = row && row.status;
      var kind = status === 'duplicate' || status === 'already_redeemed' ? 'warning' : 'danger';
      var title = status === 'duplicate' || status === 'already_redeemed'
        ? 'Voucher já utilizado'
        : status === 'wrong_establishment' ? 'Outro estabelecimento'
        : status === 'wrong_category' ? 'Serviço de outro estabelecimento'
        : status === 'unauthorized' ? 'Sem direito a este serviço'
        : 'Voucher recusado';
      removeQueueItem(item.scanId);
      queueErrors += 1;
      scanSignal(false);
      var attempted = item.chosenService || item.serviceType || (row && row.service_type);
      showFeedback(kind,
        '<strong>✕ ' + escapeFn(title) + '</strong>' +
        (row && row.participant_name ? '<br>Participante: <strong>' + escapeFn(row.participant_name) + '</strong>' : '') +
        '<br>Credencial: ' + escapeFn(item.code) +
        (attempted ? '<br>Serviço: ' + escapeFn(labelFn(attempted, row)) : '') +
        '<br>' + escapeFn((row && row.message) || fallbackMessage || 'Não foi possível registrar.') +
        (row && (row.already_redeemed_at || row.redeemed_at)
          ? '<br>Utilizado em: ' + escapeFn(formatFn(row.already_redeemed_at || row.redeemed_at)) : '') +
        (row && row.operator_label ? '<br>Operador: ' + escapeFn(row.operator_label) : '') +
        queueRemainingText());
      renderLive('✕ ' + title, item.code + ' · próximo QR Code.', 'error');
      renderHeadCard();
    }
    function scheduleProcess(delay) {
      if (queueProcessTimer) clearTimeout(queueProcessTimer);
      queueProcessTimer = setTimeout(function () {
        queueProcessTimer = null;
        processQueue();
      }, Math.max(0, delay || 0));
    }
    function scheduleRetry(item) {
      if (queueRetryTimer) clearTimeout(queueRetryTimer);
      var wait = Math.max(0, (item.nextAttemptAt || 0) - Date.now());
      queueRetryTimer = setTimeout(function () {
        queueRetryTimer = null;
        processQueue();
      }, wait);
      return wait;
    }
    async function processQueue() {
      if (queueProcessing) return;
      var item = headItem();
      if (!item) { renderLive(); return; }
      if (item.state === 'awaiting_choice' || item.state === 'failed') {
        renderHeadCard();
        return;
      }
      if (queuePaused) {
        renderLive('Leitura pausada', queue.length + (queue.length === 1 ? ' leitura na fila · toque em Continuar.' : ' leituras na fila · toque em Continuar.'));
        return;
      }
      if (item.state === 'retry_wait' && item.nextAttemptAt > Date.now()) {
        var waitMs = scheduleRetry(item);
        showFeedback('warning',
          '<strong>Sem confirmação ainda.</strong><br>' + escapeFn(item.code) +
          ' continua na fila e tenta de novo em ' + Math.max(1, Math.ceil(waitMs / 1000)) + 's.' +
          queueRemainingText(), item.scanId);
        renderLive('Aguardando nova tentativa', item.code + ' · continua na fila.');
        return;
      }

      queueProcessing = true;
      item.state = 'queued';
      persistQueue();
      renderLive('Registrando…', item.code + (item.chosenService || item.serviceType
        ? ' · ' + labelFn(item.chosenService || item.serviceType) : ''));
      try {
        if (!item.chosenService) {
          var previewData = await rpcWithTimeout('bdc2027_partner_preview_voucher', {
            p_credential_code: item.code,
            p_establishment_id: estId,
            p_service_type: item.serviceType || null,
            p_device: 'web-scanner-queue'
          });
          var row = firstRow(previewData);
          if (!row || !row.status) throw uncertainError('Resposta inválida do servidor ao conferir o voucher.');
          item.preview = snapshotPreview(row, item.code);
          persistQueue();

          if (row.status !== 'ok' && row.status !== 'service_required') {
            if (['duplicate','already_redeemed','already_used','used','wrong_establishment','wrong_category','wrong_service','unauthorized','not_authorized','not_eligible','ineligible','blocked','suspended','denied','refused','service_unavailable','not_found','invalid','expired','cancelled'].indexOf(row.status) !== -1) {
              terminalRefusal(item, row);
              return;
            }
            throw uncertainError(row.message || 'Resposta inesperada do servidor ao conferir o voucher.');
          }

          var opts = item.preview.service_options;
          var available = opts.filter(function (o) { return o.available === true; });
          var chosen = null;
          if (item.serviceType) {
            var requested = opts.filter(function (o) { return o.service_type === item.serviceType; })[0];
            if (requested && !requested.available) {
              terminalRefusal(item, {
                status: requested.already_redeemed_at ? 'already_redeemed' : 'unauthorized',
                participant_name: row.participant_name,
                service_type: item.serviceType,
                message: requested.reason || 'Este serviço não está disponível para esta credencial.',
                already_redeemed_at: requested.already_redeemed_at
              });
              return;
            }
            if (row.service_type && row.service_type !== item.serviceType) {
              terminalRefusal(item, {
                status: 'wrong_category',
                participant_name: row.participant_name,
                service_type: item.serviceType,
                message: 'O servidor devolveu outro serviço; nada foi registrado no serviço trocado.'
              });
              return;
            }
            chosen = item.serviceType;
          } else if (needsDetail()) {
            if (!opts.length && !row.service_type) throw uncertainError('O servidor não informou o atendimento disponível.');
            if (opts.length && !available.length) {
              terminalRefusal(item, {
                status: 'unauthorized', participant_name: row.participant_name,
                message: 'Nenhum atendimento disponível para esta credencial neste estabelecimento.'
              });
              return;
            }
            item.state = 'awaiting_choice';
            persistQueue();
            renderChoiceCard(item);
            showFeedback('warning', '<strong>Escolha o atendimento abaixo.</strong><br>' +
              escapeFn(item.code) + ' fica na fila até confirmar ou cancelar.' + queueRemainingText());
            return;
          } else if (available.length === 1 && (!row.service_type || row.service_type === available[0].service_type)) {
            chosen = available[0].service_type;
          } else if (!opts.length && row.service_type) {
            chosen = row.service_type;
          } else if (opts.length && !available.length) {
            terminalRefusal(item, {
              status: 'unauthorized', participant_name: row.participant_name,
              message: 'Nenhum atendimento disponível para esta credencial neste estabelecimento.'
            });
            return;
          } else {
            item.state = 'awaiting_choice';
            persistQueue();
            renderChoiceCard(item);
            showFeedback('warning', '<strong>Escolha o atendimento abaixo.</strong><br>' +
              escapeFn(item.code) + ' fica na fila até confirmar ou cancelar.' + queueRemainingText());
            return;
          }
          item.chosenService = chosen;
          persistQueue();
        }

        var confirmData = await rpcWithTimeout('bdc2027_partner_confirm_voucher', {
          p_credential_code: item.code,
          p_establishment_id: estId,
          p_service_type: item.chosenService,
          p_device: item.source === 'camera' ? 'web-scanner-continuous' : 'web-scanner',
          p_service_detail: item.detail || null,
          p_scan_id: item.scanId,
          p_scanned_at: item.scannedAt
        });
        var conf = firstRow(confirmData);
        if (!conf || !conf.status) throw uncertainError('Resposta inválida do servidor ao confirmar; a leitura continua na fila.');
        if (conf.status === 'service_required') {
          item.preview = snapshotPreview(conf, item.code);
          if (item.preview.service_options.length) {
            item.chosenService = null;
            item.state = 'awaiting_choice';
            persistQueue();
            renderChoiceCard(item);
            showFeedback('warning', '<strong>Escolha o atendimento abaixo.</strong><br>' +
              escapeFn(item.code) + ' continua na fila.' + queueRemainingText());
          } else {
            item.state = 'failed';
            item.failedStage = 'confirm_service_required';
            item.lastError = conf.message || 'O servidor pediu a escolha do serviço sem listar as opções.';
            persistQueue();
            renderFailedCard(item);
          }
          return;
        }
        if (conf.status !== 'valid' && conf.status !== 'success') {
          if (['duplicate','already_redeemed','already_used','used','wrong_establishment','wrong_category','wrong_service','unauthorized','not_authorized','not_eligible','ineligible','blocked','suspended','denied','refused','service_unavailable','not_found','invalid','expired','cancelled'].indexOf(conf.status) !== -1) {
            terminalRefusal(item, conf);
            return;
          }
          throw uncertainError(conf.message || 'Resposta inesperada do servidor ao confirmar; a leitura continua na fila.');
        }
        var checked = validateConfirmation(item, conf);
        if (!checked.ok) {
          throw uncertainError('O servidor respondeu sucesso sem confirmar código, serviço e horário desta leitura; ela continua na fila para conferir com o mesmo registro.');
        }

        var participantName = conf.participant_name || (item.preview && item.preview.participant_name) || 'Participante';
        var confirmedLabel = conf.service_label || labelFn(checked.serviceType, conf);
        var confirmedDetail = conf.service_detail || '';
        removeQueueItem(item.scanId);
        queueOk += 1;
        scanSignal(true);
        showFeedback('success',
          '<strong>✓ Registrado: ' + escapeFn(participantName) + '</strong>' +
          '<br>Credencial: ' + escapeFn(checked.credentialCode) +
          '<br>Serviço: ' + escapeFn(confirmedLabel) + (confirmedDetail ? ' — ' + escapeFn(confirmedDetail) : '') +
          '<br>Horário: ' + escapeFn(formatFn(checked.redeemedAt)) +
          queueRemainingText());
        renderLive('✓ Registrado: ' + participantName,
          checked.credentialCode + ' · ' + confirmedLabel + ' · próximo QR Code.', 'ok');
        scheduleHistoryReload();
        renderHeadCard();
      } catch (err) {
        var current = headItem();
        if (!current || current.scanId !== item.scanId) return;
        if (isTransientError(err) && !(err.uncertain && item.attempts >= 5)) {
          item.attempts += 1;
          item.state = 'retry_wait';
          item.nextAttemptAt = Date.now() + backoffMs(item.attempts);
          item.lastError = (err && err.message) || 'Falha de comunicação.';
          persistQueue();
          scanSignal(false);
          var waitSec = Math.max(1, Math.ceil((item.nextAttemptAt - Date.now()) / 1000));
          showFeedback('warning',
            '<strong>Ainda não confirmado.</strong><br>' + escapeFn(item.code) +
            ' continua salvo na fila e tenta de novo em ' + waitSec + 's. Não precisa ler de novo.' +
            queueRemainingText(), item.scanId);
          renderLive('Aguardando nova tentativa', item.code + ' · continua na fila.', 'error');
          scheduleRetry(item);
        } else {
          item.state = 'failed';
          item.failedStage = item.chosenService ? 'confirm' : 'preview';
          item.lastError = (err && err.message) || 'Falha de comunicação.';
          persistQueue();
          scanSignal(false);
          showFeedback('danger',
            '<strong>Leitura não concluída.</strong><br>' + escapeFn(item.code) +
            ' continua na fila: tente de novo ou cancele no cartão abaixo.' + queueRemainingText());
          renderFailedCard(item);
          if (typeof global._gpVerifyLiveAccess === 'function' &&
              (String((err && err.code) || '') === '42501' || /permiss|autoriz|revog|desativ/i.test(String((err && err.message) || '')))) {
            global._gpVerifyLiveAccess();
          }
        }
      } finally {
        queueProcessing = false;
        renderLive();
        var next = headItem();
        if (next && next.state === 'queued' && !queuePaused) scheduleProcess(0);
      }
    }
    function enqueueCode(rawValue, source, scannedAt) {
      var code = normalizeCode(rawValue);
      if (!code) {
        showFeedback('danger', '<strong>Informe ou escaneie o código do voucher.</strong>');
        return false;
      }
      var serviceType = preselectedService();
      if (serviceRequired() && !serviceType) {
        showFeedback('warning', '<strong>Nenhum serviço disponível agora.</strong><br>' + noServiceMessage());
        renderLive('Nenhum serviço disponível agora', noServiceMessage(), 'error');
        return false;
      }
      var candidate = { code: code, serviceType: serviceType };
      var duplicate = queue.filter(function (item) { return queueItemsConflict(item, candidate); })[0];
      if (duplicate) {
        showFeedback('warning', '<strong>Já está na fila.</strong><br>' + escapeFn(code) +
          (duplicate.state === 'awaiting_choice' ? ' aguarda a escolha abaixo.' : ' não precisa ler de novo.') +
          queueRemainingText());
        renderHeadCard();
        return false;
      }
      if (queue.length >= 500) {
        showFeedback('danger', '<strong>Fila cheia.</strong><br>Resolva as leituras aguardando antes de ler mais.');
        return false;
      }
      var item = {
        scanId: newScanId(),
        code: code,
        serviceType: serviceType || null,
        chosenService: null,
        detail: null,
        source: source || 'manual',
        scannedAt: scannedAt || new Date().toISOString(),
        state: 'queued',
        attempts: 0,
        nextAttemptAt: 0,
        preview: null,
        lastError: null,
        failedStage: null
      };
      queue.push(item);
      var saved = persistQueue();
      if (codeInput) codeInput.value = code;
      var head = headItem();
      if (head && head.state === 'awaiting_choice' && head.scanId !== item.scanId) {
        showFeedback('info', '<strong>Na fila: ' + escapeFn(code) + '</strong><br>A escolha anterior continua abaixo.' + queueRemainingText());
        renderChoiceCard(head);
      } else if (queuePaused) {
        showFeedback('info', '<strong>Na fila: ' + escapeFn(code) + '</strong><br>Leitura pausada; registra ao continuar.' + queueRemainingText());
      } else if (saved) {
        showFeedback('info', '<strong>Na fila: ' + escapeFn(code) + '</strong>' + queueRemainingText());
      }
      renderLive('Na fila: ' + code, queuePaused ? 'Pausado · registra ao continuar.' : 'Registrando um por um.');
      scheduleProcess(0);
      return true;
    }
    function handleCameraCode(rawValue) {
      var code = normalizeCode(rawValue);
      if (!code) return false;
      var now = Date.now();
      var lastSeen = presentCodes[code] || 0;
      presentCodes[code] = now;
      Object.keys(presentCodes).forEach(function (key) {
        if (now - presentCodes[key] > 30000) delete presentCodes[key];
      });
      /* O mesmo QR parado nunca redispara — nem depois de trocar o
         serviço, nem pausando/continuando. Só volta a valer depois
         de sair do quadro por pelo menos 2,5s. */
      if (presenceSuppresses(lastSeen, now)) return false;
      if (queuePaused) {
        renderLive('Leitura pausada', code + ' no quadro · retire e apresente de novo ao continuar.');
        return false;
      }
      return enqueueCode(code, 'camera', new Date(now).toISOString());
    }
    function cancelQueueItem(scanId, message) {
      var item = queue.filter(function (entry) { return entry.scanId === scanId; })[0];
      if (!item) return;
      if (queueProcessing && headItem() && headItem().scanId === scanId) {
        showFeedback('warning', '<strong>Registrando agora.</strong><br>Aguarde a resposta antes de cancelar ' + escapeFn(item.code) + '.');
        return;
      }
      removeQueueItem(scanId);
      clearPreviewCard();
      showFeedback('info', '<strong>' + escapeFn(message || 'Leitura cancelada.') + '</strong><br>' +
        escapeFn(item.code) + ' saiu da fila.' + queueRemainingText());
      renderLive('Leitura cancelada', item.code + ' · fila continua.');
      renderHeadCard();
      scheduleProcess(0);
    }
    function toggleQueuePause() {
      if (!activeStream) return;
      queuePaused = !queuePaused;
      if (queuePaused) {
        renderLive('Leitura pausada', queueProcessing
          ? 'Termina a leitura atual e para; o restante fica na fila.'
          : 'Toque em Continuar para voltar a ler. A fila fica salva.');
        showFeedback('info', '<strong>Leitura pausada.</strong>' + queueRemainingText());
      } else {
        renderLive('Câmera aberta · lendo um por um', 'Retire o QR do quadro e apresente o próximo.');
        scheduleProcess(0);
      }
    }

    /* ---------- Câmera com guarda de corrida ---------- */
    function stopCameraStream(reason) {
      cameraGeneration += 1;
      if (scanTimer) { clearTimeout(scanTimer); scanTimer = null; }
      if (activeStream) {
        activeStream.getTracks().forEach(function (track) {
          try { track.stop(); } catch (_) {}
        });
        activeStream = null;
      }
      cameraStarting = false;
      queuePaused = false;
      presentCodes = {};
      if (videoEl) {
        try { videoEl.pause(); } catch (_) {}
        videoEl.srcObject = null;
      }
      if (camViewfinder) camViewfinder.hidden = true;
      if (camPlaceholder) camPlaceholder.hidden = false;
      if (btnStartCam) btnStartCam.disabled = false;
      renderLive();
      if (reason === 'track-ended') {
        showFeedback('warning', '<strong>Câmera encerrada.</strong><br>A fila continua salva e registrando.' + queueRemainingText());
      }
      /* Fechar a câmera não apaga nem trava a fila. */
      scheduleProcess(0);
    }
    function decodeWithJsQr(source, sourceWidth, sourceHeight) {
      if (typeof global.jsQR !== 'function' || !sourceWidth || !sourceHeight) return '';
      var canvas = qrCanvasEl || document.createElement('canvas');
      var scale = Math.min(1, 960 / Math.max(sourceWidth, sourceHeight));
      canvas.width = Math.max(1, Math.round(sourceWidth * scale));
      canvas.height = Math.max(1, Math.round(sourceHeight * scale));
      var ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return '';
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
      var imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      var found = global.jsQR(imageData.data, canvas.width, canvas.height, { inversionAttempts: 'attemptBoth' });
      return found && found.data ? String(found.data) : '';
    }
    function scheduleScan(generation, delay) {
      if (generation !== cameraGeneration || !activeStream) return;
      if (scanTimer) clearTimeout(scanTimer);
      scanTimer = setTimeout(function () { scanCameraFrame(generation); }, delay);
    }
    async function scanCameraFrame(generation) {
      if (generation !== cameraGeneration || !activeStream) return;
      if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth) {
        scheduleScan(generation, 180);
        return;
      }
      var decoded = '';
      if (barcodeDetector && !barcodeDetectorFailed) {
        try {
          var detectPromise = barcodeDetector.detect(videoEl);
          var codes = await Promise.race([
            detectPromise,
            new Promise(function (_, reject) {
              setTimeout(function () { reject(new Error('detector timeout')); }, 1800);
            })
          ]);
          if (codes && codes.length && codes[0].rawValue) decoded = String(codes[0].rawValue);
        } catch (_) {
          barcodeDetectorFailed = true;
          barcodeDetector = null;
        }
      }
      if (!decoded && generation === cameraGeneration && activeStream) {
        try { decoded = decodeWithJsQr(videoEl, videoEl.videoWidth, videoEl.videoHeight); } catch (_) {}
      }
      if (generation !== cameraGeneration || !activeStream) return;
      if (decoded) handleCameraCode(decoded);
      scheduleScan(generation, decoded ? 180 : 240);
    }
    async function createBarcodeDetector(generation) {
      if (barcodeDetectorFailed || typeof global.BarcodeDetector !== 'function') return;
      try {
        if (typeof global.BarcodeDetector.getSupportedFormats === 'function') {
          var formats = await global.BarcodeDetector.getSupportedFormats();
          if (!formats || formats.indexOf('qr_code') === -1) return;
        }
        if (generation !== cameraGeneration || !activeStream) return;
        barcodeDetector = new global.BarcodeDetector({ formats: ['qr_code'] });
      } catch (_) {
        barcodeDetectorFailed = true;
        barcodeDetector = null;
      }
    }
    async function startCameraScanner() {
      if (activeStream || cameraStarting) return;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        showFeedback('warning', '<strong>Câmera indisponível neste navegador.</strong><br>Digite o código ou envie a imagem do QR.');
        return;
      }
      if (typeof global.BarcodeDetector !== 'function' && typeof global.jsQR !== 'function') {
        showFeedback('warning', '<strong>Leitor de QR indisponível neste navegador.</strong><br>Digite o código do voucher.');
        return;
      }
      cameraStarting = true;
      var generation = ++cameraGeneration;
      if (btnStartCam) btnStartCam.disabled = true;
      var stream = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false
        });
        if (generation !== cameraGeneration) {
          stream.getTracks().forEach(function (track) { try { track.stop(); } catch (_) {} });
          return;
        }
        activeStream = stream;
        stream.getTracks().forEach(function (track) {
          var onEnded = function () {
            if (activeStream === stream && generation === cameraGeneration) stopCameraStream('track-ended');
          };
          if (typeof track.addEventListener === 'function') track.addEventListener('ended', onEnded);
          else track.onended = onEnded;
        });
        if (videoEl) {
          videoEl.srcObject = stream;
          await videoEl.play();
        }
        if (generation !== cameraGeneration || activeStream !== stream) return;
        cameraStarting = false;
        queuePaused = false;
        presentCodes = {};
        if (camPlaceholder) camPlaceholder.hidden = true;
        if (camViewfinder) camViewfinder.hidden = false;
        renderLive('Câmera aberta · lendo um por um', 'Aponte para o próximo QR Code.');
        createBarcodeDetector(generation);
        scheduleScan(generation, 80);
        scheduleProcess(0);
      } catch (_) {
        if (stream) stream.getTracks().forEach(function (track) { try { track.stop(); } catch (_) {} });
        if (generation === cameraGeneration) {
          cameraStarting = false;
          activeStream = null;
          if (btnStartCam) btnStartCam.disabled = false;
          if (camViewfinder) camViewfinder.hidden = true;
          if (camPlaceholder) camPlaceholder.hidden = false;
          showFeedback('danger', '<strong>Câmera indisponível.</strong><br>Permissão negada ou aparelho sem câmera. Digite o código ou envie a imagem do QR.');
        }
      }
    }

    /* ---------- Imagem do QR: mesma fila, erro visível ---------- */
    async function handleQrImage(file) {
      if (!file || imageInFlight) return;
      imageInFlight = true;
      var bitmap = null;
      var objectUrl = null;
      try {
        if (file.type && file.type.indexOf('image/') !== 0) throw new Error('O arquivo enviado não é uma imagem.');
        if (file.size && file.size > 20 * 1024 * 1024) throw new Error('Imagem muito grande; envie uma foto menor do QR Code.');
        var source = null;
        var width = 0;
        var height = 0;
        if (typeof global.createImageBitmap === 'function') {
          bitmap = await global.createImageBitmap(file);
          source = bitmap;
          width = bitmap.width;
          height = bitmap.height;
        } else {
          objectUrl = global.URL.createObjectURL(file);
          source = await new Promise(function (resolve, reject) {
            var img = new Image();
            img.onload = function () { resolve(img); };
            img.onerror = function () { reject(new Error('Não foi possível abrir a imagem.')); };
            img.src = objectUrl;
          });
          width = source.naturalWidth || source.width;
          height = source.naturalHeight || source.height;
        }
        var value = '';
        if (typeof global.BarcodeDetector === 'function') {
          try {
            var detector = new global.BarcodeDetector({ formats: ['qr_code'] });
            var codes = await detector.detect(source);
            if (codes && codes.length && codes[0].rawValue) value = String(codes[0].rawValue);
          } catch (_) {}
        }
        if (!value) value = decodeWithJsQr(source, width, height);
        var code = normalizeCode(value);
        if (!code) {
          showFeedback('danger', '<strong>QR Code não encontrado na imagem.</strong><br>Envie uma imagem mais nítida ou digite o código.');
          return;
        }
        enqueueCode(code, 'image', new Date().toISOString());
      } catch (err) {
        showFeedback('danger', '<strong>Não foi possível ler a imagem.</strong><br>' +
          escapeFn((err && err.message) || 'Tente outra imagem ou digite o código.'));
      } finally {
        imageInFlight = false;
        if (bitmap && typeof bitmap.close === 'function') bitmap.close();
        if (objectUrl && global.URL && global.URL.revokeObjectURL) global.URL.revokeObjectURL(objectUrl);
        if (fileInput) fileInput.value = '';
      }
    }

    /* ---------- Controles ---------- */
    if (btnStartCam) btnStartCam.addEventListener('click', startCameraScanner);
    if (btnStopCam) btnStopCam.addEventListener('click', function () { stopCameraStream('manual'); });
    if (btnPauseCam) btnPauseCam.addEventListener('click', toggleQueuePause);
    if (fileInput) {
      fileInput.addEventListener('change', function () {
        handleQrImage(fileInput.files && fileInput.files[0]);
      });
    }
    if (btnValidate && codeInput) {
      btnValidate.addEventListener('click', function () {
        enqueueCode(codeInput.value, 'manual', new Date().toISOString());
      });
      codeInput.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') {
          event.preventDefault();
          enqueueCode(codeInput.value, 'manual', new Date().toISOString());
        }
      });
    }
    if (btnClear && codeInput) {
      btnClear.addEventListener('click', function () {
        /* Limpar só limpa o campo: nunca apaga fila nem a escolha
           aguardando, senão a fila trava sem cartão para resolver. */
        codeInput.value = '';
        if (fileInput) fileInput.value = '';
        var item = headItem();
        if (item && (item.state === 'awaiting_choice' || item.state === 'failed')) {
          renderHeadCard();
          showFeedback('info', '<strong>Campo limpo.</strong><br>' + escapeFn(item.code) +
            ' continua aguardando sua decisão abaixo.' + queueRemainingText());
        } else if (feedbackBox) {
          feedbackBox.hidden = true;
          feedbackBox.innerHTML = '';
        }
        codeInput.focus();
      });
    }
    if (serviceSelect) {
      serviceSelect.addEventListener('change', function () {
        var label = labelFn(serviceSelect.value);
        if (activeStream) {
          showFeedback('info', '<strong>Próximo serviço: ' + escapeFn(label) + '</strong><br>' +
            'O QR que já está no quadro não registra de novo; retire e apresente o próximo.' + queueRemainingText());
          renderLive('Câmera aberta · ' + label, 'Retire o QR atual do quadro e apresente o próximo.');
        } else {
          renderLive();
        }
        /* Trocar o seletor não muda leitura já enfileirada nem o
           cartão de escolha aberto: cada item guarda o seu serviço. */
        renderHeadCard();
      });
    }
    if (previewCard) {
      previewCard.addEventListener('change', function (event) {
        if (!event.target || event.target.name !== 'preview-service-radio') return;
        var confirmBtn = previewCard.querySelector('[data-reader-confirm-choice]');
        if (confirmBtn) confirmBtn.disabled = !event.target.value;
      });
      previewCard.addEventListener('click', function (event) {
        var target = event.target;
        var actionEl = target && typeof target.closest === 'function'
          ? target.closest('[data-reader-confirm-choice],[data-reader-cancel-choice],[data-reader-retry-failed]')
          : null;
        if (!actionEl) return;
        var item = headItem();
        if (!item) return;
        if (actionEl.hasAttribute('data-reader-cancel-choice')) {
          cancelQueueItem(item.scanId, 'Leitura cancelada.');
          return;
        }
        if (actionEl.hasAttribute('data-reader-retry-failed')) {
          if (item.state !== 'failed') return;
          if (item.failedStage === 'confirm_service_required') item.chosenService = null;
          item.state = 'queued';
          item.attempts = 0;
          item.nextAttemptAt = 0;
          item.lastError = null;
          item.failedStage = null;
          persistQueue();
          clearPreviewCard();
          showFeedback('info', '<strong>Tentando de novo: ' + escapeFn(item.code) + '</strong>' + queueRemainingText());
          scheduleProcess(0);
          return;
        }
        if (item.state !== 'awaiting_choice') return;
        var row = item.preview || {};
        var opts = Array.isArray(row.service_options) ? row.service_options : [];
        var available = opts.filter(function (o) { return o.available === true; });
        var radio = previewCard.querySelector('input[name="preview-service-radio"]:checked');
        var chosen = radio && radio.value ? radio.value : null;
        if (!chosen && needsDetail() && available.length === 1 && opts.length === 1) {
          chosen = available[0].service_type;
        }
        if (!chosen && !opts.length && row.service_type) chosen = row.service_type;
        var chosenOption = opts.filter(function (o) { return o.service_type === chosen; })[0];
        if (!chosen || (chosenOption && !chosenOption.available)) {
          showFeedback('warning', '<strong>Escolha um atendimento disponível.</strong><br>' +
            escapeFn(item.code) + ' continua na fila.');
          return;
        }
        var detailInput = previewCard.querySelector('#voucher-service-detail');
        item.chosenService = chosen;
        item.detail = detailInput ? (detailInput.value || '').trim() || null : item.detail;
        item.state = 'queued';
        item.attempts = 0;
        item.nextAttemptAt = 0;
        persistQueue();
        clearPreviewCard();
        showFeedback('info', queuePaused
          ? '<strong>Escolha salva: ' + escapeFn(item.code) + '</strong><br>Registra ao continuar a leitura.' + queueRemainingText()
          : '<strong>Registrando: ' + escapeFn(item.code) + '</strong>' + queueRemainingText());
        scheduleProcess(0);
      });
    }
    if (feedbackBox) {
      feedbackBox.addEventListener('click', function (event) {
        var target = event.target;
        var cancelEl = target && typeof target.closest === 'function'
          ? target.closest('[data-reader-cancel-queue]') : null;
        if (cancelEl) cancelQueueItem(cancelEl.getAttribute('data-reader-cancel-queue'), 'Leitura cancelada.');
      });
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && (activeStream || cameraStarting)) stopCameraStream('hidden');
    });
    global.addEventListener('pagehide', function () {
      persistQueue();
      if (activeStream) {
        activeStream.getTracks().forEach(function (track) { try { track.stop(); } catch (_) {} });
      }
    });
    global.addEventListener('online', function () {
      var item = headItem();
      if (item && item.state === 'retry_wait') {
        item.nextAttemptAt = 0;
        persistQueue();
        scheduleProcess(0);
      }
    });
    global.addEventListener('offline', function () {
      if (queue.length) {
        showFeedback('warning', '<strong>Sem internet.</strong><br>' +
          queue.length + (queue.length === 1 ? ' leitura continua salva na fila.' : ' leituras continuam salvas na fila.'));
      }
    });

    /* Retoma fila de recarregamento/fechamento anterior. */
    if (queue.length) {
      var resumed = headItem();
      if (resumed.state === 'awaiting_choice') {
        renderChoiceCard(resumed);
        showFeedback('warning', '<strong>Fila retomada.</strong><br>Escolha o atendimento de ' +
          escapeFn(resumed.code) + ' para continuar.' + queueRemainingText());
      } else if (resumed.state === 'failed') {
        renderFailedCard(resumed);
        showFeedback('warning', '<strong>Fila retomada.</strong><br>' + escapeFn(resumed.code) +
          ' aguarda tentar de novo ou cancelar.' + queueRemainingText());
      } else {
        showFeedback('info', '<strong>Fila retomada.</strong>' + queueRemainingText());
      }
    }
    renderLive(queue.length ? 'Fila retomada' : 'Leitor pronto',
      queue.length ? queue.length + (queue.length === 1 ? ' leitura aguardando.' : ' leituras aguardando.')
        : 'Abra a câmera ou informe o código.');
    scheduleProcess(0);

  }

  function resolvePhotoUrl(client, photoPath) {
    if (global.GPPartnerCore && typeof global.GPPartnerCore.resolvePhotoUrl === 'function') {
      return global.GPPartnerCore.resolvePhotoUrl(client || currentClient, currentEstId, photoPath);
    }
    return global.GPRoomInventory.imageUrl(client || currentClient, currentEstId, photoPath);
  }

  function gpResolveOperationalInnId(est, fallbackId) {
    if (global.GPPartnerCore && typeof global.GPPartnerCore.resolveOperationalInnId === 'function') {
      return global.GPPartnerCore.resolveOperationalInnId(est || currentEstablishmentData, fallbackId || currentEstId);
    }
    var target = est || currentEstablishmentData;
    return (target && target.inn_id) || (target && target.id) || fallbackId || currentEstId || null;
  }

  function renderEstablishmentHeroPhoto(est) {
    var wrap = document.getElementById('est-hero-photo-wrap');
    var img = document.getElementById('est-hero-photo-img');
    if (!wrap || !img) return;

    var photos = Array.isArray(est && est.photos) ? est.photos : [];
    var mainPhoto = null;
    for (var i = 0; i < photos.length; i++) {
      var item = photos[i];
      if (item && typeof item === 'object' && (item.is_cover === true || item.is_main === true)) {
        mainPhoto = item;
        break;
      }
    }
    if (!mainPhoto && photos.length > 0) mainPhoto = photos[0];

    var url = mainPhoto ? gpUnitPhotoUrl(mainPhoto) : '';
    if (!url) {
      wrap.hidden = true;
      img.removeAttribute('src');
      return;
    }

    var estName = (est && (est.display_name || est.name)) || 'estabelecimento';
    img.alt = 'Foto principal de ' + estName;
    img.onerror = function () {
      wrap.hidden = true;
    };
    img.src = url;
    wrap.hidden = false;
  }

  function isTechnicalCurationLog(str) {
    if (!str || typeof str !== 'string') return true;
    var t = str.trim();
    if (!t) return true;
    return /\[\d{4}-\d{2}-\d{2}[^\]]*\]/.test(t) ||
      /auditoria automatizada/i.test(t) ||
      /homologação/i.test(t) ||
      /\bOS\s*\d+/i.test(t) ||
      /restaurado para/i.test(t) ||
      /pós-teste/i.test(t) ||
      /transição interna/i.test(t) ||
      /auto-curation/i.test(t);
  }

  function renderEstablishmentFullData(est) {
    currentEstablishmentData = est;
    renderEstablishmentHeroPhoto(est);
    var op = est.operational_details || {};
    if (typeof op === 'string') {
      try { op = JSON.parse(op); } catch (e) { op = {}; }
    }

    var curation = op.curation || {};
    var rawStatus = String(est.status || 'submitted').toLowerCase();

    // Status fica só no cabeçalho. Mensagem/parecer mora na Caixa de
    // entrada e no Histórico de pareceres — sem card duplicado aqui e
    // sem vazar log interno de auditoria (review_notes) na Visão Geral.
    var alertBox = document.getElementById('est-curation-alert-box');
    if (alertBox) {
      alertBox.hidden = true;
      alertBox.innerHTML = '';
    }

    // 1.1 Fotos do estabelecimento (a primeira e a capa)
    var genPhotosContainer = document.getElementById('est-general-photos-container');
    var genPhotos = Array.isArray(est.photos) ? est.photos : [];
    if (genPhotosContainer) {
      if (genPhotos.length === 0) {
        genPhotosContainer.innerHTML = '<p class="gp-muted gp-vg-empty">Nenhuma foto cadastrada.</p>';
      } else {
        genPhotosContainer.innerHTML = genPhotos.map(function (p, idx) {
          var pUrl = resolvePhotoUrl(null, p);
          var isCover = idx === 0;
          return (
            '<div class="gp-photo-card' + (isCover ? ' is-cover' : '') + '">' +
              '<img src="' + pUrl + '" alt="Foto ' + (idx + 1) + '" class="gp-photo-img">' +
              (isCover
                ? '<span class="gp-photo-badge">Capa</span>'
                : '<span class="gp-photo-num">#' + (idx + 1) + '</span>'
              ) +
            '</div>'
          );
        }).join('');
      }
    }

    // 2. Resumo Operacional (Métricas e Regras)
    var rooms = Array.isArray(op.rooms) ? op.rooms : [];
    var totalRoomTypes = rooms.length;
    var totalUnits = 0;
    var totalCapacity = 0;

    rooms.forEach(function (r) {
      var cap = parseInt(r.commercial_capacity || r.capacity || 2, 10);
      var units = Array.isArray(r.physical_units) && r.physical_units.length > 0 ? r.physical_units.length : parseInt(r.units_count || 1, 10);
      totalUnits += units;
      totalCapacity += (cap * units);
    });

    var statSystem = document.getElementById('stat-system');
    var statRooms = document.getElementById('stat-rooms');
    var statUnits = document.getElementById('stat-units');
    var statCapacity = document.getElementById('stat-capacity');

    var systemMap = {
      hibrido: 'Híbrido',
      coletivo: 'Coletivo',
      privativo: 'Privativo'
    };
    var rawSys = String(op.hospitality_system || 'hibrido').toLowerCase();
    if (statSystem) statSystem.textContent = systemMap[rawSys] || rawSys;
    if (statRooms) statRooms.textContent = totalRoomTypes + (totalRoomTypes === 1 ? ' tipo' : ' tipos');
    if (statUnits) statUnits.textContent = totalUnits + (totalUnits === 1 ? ' quarto' : ' quartos');
    if (statCapacity) statCapacity.textContent = totalCapacity + (totalCapacity === 1 ? ' hóspede' : ' hóspedes');

    var checkinEl = document.getElementById('est-op-checkin');
    var checkoutEl = document.getElementById('est-op-checkout');
    var collectiveEl = document.getElementById('est-op-collective');
    var collectiveBoxEl = document.getElementById('est-op-collective-box') || (collectiveEl && collectiveEl.closest ? collectiveEl.closest('.gp-info-box') : null);
    var privateTiersEl = document.getElementById('est-op-private-tiers');
    var privateTiersBoxEl = document.getElementById('est-op-private-tiers-box') || (privateTiersEl && privateTiersEl.closest ? privateTiersEl.closest('.gp-info-box') : null);
    var topRulesGridEl = document.getElementById('est-op-rules-top-grid');

    if (checkinEl) checkinEl.textContent = op.checkin_time || '11:00';
    if (checkoutEl) checkoutEl.textContent = op.checkout_time || '16:00';

    var showCollective = rawSys !== 'privativo';
    var showPrivate = rawSys !== 'coletivo';

    if (collectiveBoxEl) collectiveBoxEl.hidden = !showCollective;
    if (topRulesGridEl) {
      topRulesGridEl.style.gridTemplateColumns = showCollective ? '' : '1fr';
    }
    if (collectiveEl) {
      if (showCollective) {
        var colNum = parseFloat(op.pricing_collective);
        collectiveEl.textContent = (!isNaN(colNum) && colNum > 0)
          ? 'R$ ' + colNum.toFixed(2).replace('.', ',')
          : 'Sob consulta';
      } else {
        collectiveEl.textContent = '';
      }
    }

    if (privateTiersBoxEl) privateTiersBoxEl.hidden = !showPrivate;
    if (privateTiersEl) {
      if (!showPrivate) {
        privateTiersEl.innerHTML = '';
      } else {
        var tiers = op.pricing_private_tiers || {};
        var tierKeys = Object.keys(tiers).sort(function (a, b) { return Number(a) - Number(b); });
        if (tierKeys.length > 0) {
          privateTiersEl.innerHTML = tierKeys.map(function (k) {
            var val = parseFloat(tiers[k] || 0).toFixed(2).replace('.', ',');
            return '<div class="gp-vg-tier">' +
              '<span>' + k + (k === '1' ? ' hóspede' : ' hóspedes') + '</span>' +
              '<strong>R$ ' + val + '</strong>' +
            '</div>';
          }).join('');
        } else {
          privateTiersEl.innerHTML = '<span class="gp-muted gp-vg-empty">Sob consulta.</span>';
        }
      }
    }

    // 3. Mapa Operacional de Quartos e Unidades (OS 84729)
    renderUnitCardsMap(currentUnitsData);

    // 4. Histórico da Curadoria
    var historyList = document.getElementById('est-curation-history-list');
    if (historyList) {
      var history = Array.isArray(curation.history) ? curation.history.slice() : [];
      if (!history.length && (est.corrections_message || est.review_notes)) {
        history.push({
          action: est.status || 'submitted',
          reason: est.review_notes || '',
          corrections_message: est.corrections_message || '',
          decided_at: est.updated_at || est.created_at
        });
      }

      if (!history.length) {
        historyList.innerHTML = '<p class="gp-rep-empty gp-rep-empty--left">Nenhum parecer ainda.</p>';
      } else {
        history.sort(function (a, b) {
          return new Date(b.decided_at || 0) - new Date(a.decided_at || 0);
        });

        var actionLabels = {
          approved: { text: 'Aprovado', color: '#34D399' },
          awaiting_corrections: { text: 'Correções solicitadas', color: '#FCD34D' },
          rejected: { text: 'Rejeitado', color: '#FCA5A5' },
          suspended: { text: 'Suspenso', color: '#94A3B8' },
          submitted: { text: 'Em análise', color: '#7DD3FC' },
          message: { text: 'Mensagem', color: '#7DD3FC' },
          admin_message: { text: 'Mensagem', color: '#7DD3FC' },
          notice: { text: 'Comunicado', color: '#7DD3FC' }
        };

        historyList.innerHTML = history.map(function (item) {
          var act = actionLabels[item.action] || actionLabels[item.type] || actionLabels.submitted;
          var dt = item.decided_at || item.created_at
            ? new Date(item.decided_at || item.created_at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
            : '—';
          var msgBody = item.text || item.corrections_message || item.message || '';
          if (isTechnicalCurationLog(msgBody)) msgBody = '';
          var notesBody = item.review_notes || item.reason || '';
          if (isTechnicalCurationLog(notesBody)) notesBody = '';

          return (
            '<div class="gp-curation-item">' +
              '<div class="gp-rep-curation-head">' +
                '<span class="gp-rep-status" style="color:' + act.color + ';">' + act.text + '</span>' +
                '<span class="gp-rep-date">' + gpEscapeHtml(dt) + '</span>' +
              '</div>' +
              (msgBody ? '<p class="gp-rep-curation-msg">' + gpEscapeHtml(msgBody) + '</p>' : '') +
              (notesBody && notesBody !== msgBody ? '<p class="gp-rep-curation-notes">' + gpEscapeHtml(notesBody) + '</p>' : '') +
            '</div>'
          );
        }).join('');
      }
    }
  }

  // ============================================================
  // OS 84637 (FASE 3A.2) — INTEGRAÇÃO COM RPC DE RESERVAS E DISPONIBILIDADE
  // ============================================================
  function formatReservaDate(dStr) {
    if (!dStr) return '—';
    try {
      var parts = String(dStr).split('T')[0].split('-');
      if (parts.length === 3) {
        return parts[2] + '/' + parts[1] + '/' + parts[0];
      }
      return new Date(dStr).toLocaleDateString('pt-BR');
    } catch (e) {
      return dStr;
    }
  }

  // OS 84728: os relatórios usam formatDateBR, que não existia; o formatador real é formatReservaDate.
  function formatDateBR(dStr) {
    return formatReservaDate(dStr);
  }

  function formatReservaTime(tStr) {
    if (!tStr) return '';
    try {
      var parts = String(tStr).split(':');
      if (parts.length >= 2) {
        return parts[0] + ':' + parts[1];
      }
      return tStr;
    } catch (e) {
      return tStr;
    }
  }

  // ============================================================
  // OS 84638 (FASE 3B) — MAPA REAL, GESTÃO DE HÓSPEDES E CHECK-IN/OUT
  // ============================================================
  function gpShowToast(message, type) {
    var container = document.getElementById('gp-toast-container');
    if (!container) return;
    var toast = document.createElement('div');
    toast.className = 'gp-toast ' + (type === 'success' ? 'gp-toast--success' : type === 'danger' ? 'gp-toast--danger' : '');
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(function () {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.4s ease';
      setTimeout(function () {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 400);
    }, 4500);
  }

  function setupModalDismissals() {
    if (global._gpModalDismissalsSetup) return;
    global._gpModalDismissalsSetup = true;

    document.addEventListener('click', function (e) {
      var closeBtn = e.target.closest('[data-close-modal="true"]');
      if (closeBtn) {
        e.preventDefault();
        var m = closeBtn.closest('.gp-modal');
        if (m) m.hidden = true;
      }
    });

    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        document.querySelectorAll('.gp-modal:not([hidden])').forEach(function (m) {
          m.hidden = true;
        });
      }
    });
  }

  // ============================================================
  // OS 84729 - MAPA OPERACIONAL EM CARDS POR UNIDADE FISICA
  // ============================================================
  function gpEscapeHtml(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function gpResolveUnitPhotos(unit) {
    if (!unit) return [];
    // 1. Se o backend retornar fotos individuais da unidade (unit_photos), usa primeiro
    if (Array.isArray(unit.unit_photos) && unit.unit_photos.length > 0) {
      return unit.unit_photos;
    }
    // 2. Busca as fotos individuais cadastradas para esta unidade fisica em operational_details.rooms[].physical_units[]
    try {
      var op = currentEstablishmentData && currentEstablishmentData.operational_details;
      if (typeof op === 'string') op = JSON.parse(op);
      var opRooms = (op && Array.isArray(op.rooms)) ? op.rooms : [];
      var targetLabel = String(unit.unit_label || '').trim().toLowerCase();
      for (var ri = 0; ri < opRooms.length; ri++) {
        var r = opRooms[ri];
        var pUnits = (r && Array.isArray(r.physical_units)) ? r.physical_units : [];
        var sameRoom = (unit.room_id && r.catalog_room_id && String(r.catalog_room_id) === String(unit.room_id)) ||
          (unit.room_name && r.name && String(r.name).trim() === String(unit.room_name).trim());
        for (var ui = 0; ui < pUnits.length; ui++) {
          var pu = pUnits[ui];
          if (!pu) continue;
          var byCanonical = unit.unit_id && pu.canonical_unit_id && String(pu.canonical_unit_id) === String(unit.unit_id);
          var byLabel = sameRoom && targetLabel && pu.name && String(pu.name).trim().toLowerCase() === targetLabel;
          var byCode = sameRoom && unit.unit_code && (String(pu.unit_code || pu.code || '') === String(unit.unit_code));
          if (byCanonical || byLabel || byCode) {
            if (Array.isArray(pu.photos) && pu.photos.length > 0) {
              return pu.photos;
            }
          }
        }
      }
    } catch (_) {}
    // 3. Fallback: fotos do tipo de quarto (apenas quando a unidade nao tem foto individual propria)
    return Array.isArray(unit.photos) ? unit.photos : [];
  }

  function gpUnitPhotoUrl(photo) {
    if (!photo) return '';
    if (typeof photo === 'string') {
      if (/^https?:\/\//i.test(photo) || photo.charAt(0) === '/') return photo;
      if (!photo.includes('/') && global.GPRoomInventory && typeof global.GPRoomInventory.imageUrl === 'function') {
        var resolvedLegacy = global.GPRoomInventory.imageUrl(currentClient, currentEstId, photo);
        if (resolvedLegacy) return resolvedLegacy;
      }
      return resolvePhotoUrl(null, photo);
    }
    var type = String(photo.type || '').toLowerCase();
    var value = photo.value || photo.path || photo.url || photo.name || '';
    if (!value) return '';
    if (type === 'external' || /^https?:\/\//i.test(value)) return value;
    if (type === 'static' || value.indexOf('/assets/') === 0) return value;
    if (!value.includes('/') && global.GPRoomInventory && typeof global.GPRoomInventory.imageUrl === 'function') {
      var resolvedObjLegacy = global.GPRoomInventory.imageUrl(currentClient, currentEstId, photo);
      if (resolvedObjLegacy) return resolvedObjLegacy;
    }
    return resolvePhotoUrl(null, value);
  }

  function gpUnitBedsLabel(unit) {
    var beds = unit && unit.beds_configuration;
    if (Array.isArray(beds) && beds.length) {
      var parts = beds.map(function (bed) {
        var qty = Number(bed && bed.quantity);
        if (!(qty > 0)) qty = 1;
        var raw = String((bed && (bed.bed_type || bed.type)) || '').toLowerCase();
        var label = (bed && (bed.bed_type || bed.type)) || 'Cama';
        if (raw === 'casal' || raw === 'double') label = 'Cama de Casal';
        else if (raw === 'solteiro' || raw === 'single') label = 'Cama de Solteiro';
        return qty + 'x ' + label;
      });
      if (parts.length) return parts.join(' + ');
    }
    if (unit && unit.bed_setup) return String(unit.bed_setup);
    return 'Não informado';
  }

  function gpUnitBathroomLabel(unit) {
    if (unit && unit.bathroom_label) return String(unit.bathroom_label);
    var type = String((unit && unit.bathroom_type) || '').toLowerCase();
    if (type === 'shared' || type === 'compartilhado' || type === 'banheiro compartilhado') return 'Banheiro Compartilhado';
    if (type === 'private' || type === 'privativo' || type === 'banheiro privativo') return 'Banheiro Privativo';
    return 'Banheiro não informado';
  }

  function gpCapitalizeFirst(text) {
    var s = String(text || '').trim();
    if (!s) return '';
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function gpUnitBathroomShortLabel(unit) {
    var full = gpUnitBathroomLabel(unit);
    var cleaned = String(full || '').replace(/^banheiro\s+/i, '').trim();
    return cleaned ? gpCapitalizeFirst(cleaned) : 'Não informado';
  }

  function gpSimplifyBedType(rawLabel) {
    var trimmed = String(rawLabel || '').trim();
    var lower = trimmed.toLowerCase();
    if (!lower) return 'Cama';
    if (lower === 'casal' || lower === 'double' || lower === 'cama de casal') return 'Casal';
    if (lower === 'solteiro' || lower === 'single' || lower === 'cama de solteiro') return 'Solteiro';
    if (lower === 'beliche' || lower === 'bunk') return 'Beliche';
    var stripped = trimmed.replace(/^camas?\s+de\s+/i, '').trim();
    return gpCapitalizeFirst(stripped || trimmed);
  }

  function gpUnitBedsShortLabel(unit) {
    var beds = unit && unit.beds_configuration;
    if (Array.isArray(beds) && beds.length) {
      var parts = beds.map(function (bed) {
        var qty = Number(bed && bed.quantity);
        if (!(qty > 0)) qty = 1;
        var label = gpSimplifyBedType(bed && (bed.bed_type || bed.type));
        return qty + 'x ' + label;
      });
      if (parts.length) return parts.join(' + ');
    }
    if (unit && unit.bed_setup) {
      var rawParts = String(unit.bed_setup).split(/\s*\+\s*/).filter(Boolean);
      if (rawParts.length) {
        return rawParts.map(function (part) {
          var m = /^(\d+\s*[x×]\s*)?(.*)$/i.exec(part.trim());
          if (!m) return gpSimplifyBedType(part);
          var prefix = m[1] ? m[1].replace(/\s*[x×]\s*/i, 'x ') : '';
          return prefix + gpSimplifyBedType(m[2]);
        }).join(' + ');
      }
    }
    return 'Não informado';
  }

  function gpUnitCapacityValue(unit) {
    var cap = Number(unit && (unit.effective_capacity || unit.capacity));
    return cap > 0 ? Math.floor(cap) : null;
  }

  function gpUnitSelectOptionLabel(u, occurrenceIndex) {
    var roomTitle = (u && (u.room_name || u.unit_label || u.unit_code)) || 'Quarto';
    var cap = gpUnitCapacityValue(u);
    var vagasPart = cap ? (cap + (cap === 1 ? ' vaga' : ' vagas')) : '';
    var idx = Number(occurrenceIndex) || 1;
    var parts = [roomTitle];
    if (idx > 1) {
      parts.push('Quarto ' + idx);
    }
    if (vagasPart) {
      parts.push(vagasPart);
    }
    return parts.join(' - ');
  }

  function gpBuildUnitSelectOptionsHtml(units, forBlock) {
    var counts = {};
    return (Array.isArray(units) ? units : []).map(function (u) {
      var key = String((u && (u.room_name || u.unit_label || u.unit_code)) || 'Quarto').trim().toLowerCase();
      counts[key] = (counts[key] || 0) + 1;
      var label = gpUnitSelectOptionLabel(u, counts[key]);
      var disabled = '';
      if (forBlock && u && u.has_active_reservation) {
        label += u.awaiting_settlement ? ' — Aguardando quitação' : ' — Vendido';
        disabled = ' disabled';
      } else if (forBlock && u && (u.is_temporarily_blocked || u.unit_status === 'maintenance')) {
        label += ' — Bloqueado';
        disabled = ' disabled';
      }
      return '<option value="' + u.canonical_unit_id + '"' + disabled + '>' + gpEscapeHtml(label) + '</option>';
    }).join('');
  }

  function gpUnitCapacityLabel(unit) {
    var cap = gpUnitCapacityValue(unit);
    if (!cap) return 'Capacidade não informada';
    return cap + (cap === 1 ? ' vaga' : ' vagas');
  }

  function gpFormatShortDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    if (!m) return '';
    return m[3] + '/' + m[2] + '/' + m[1];
  }

  function gpLocalTodayIso() {
    var d = new Date();
    var mm = String(d.getMonth() + 1).padStart(2, '0');
    var dd = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + mm + '-' + dd;
  }

  function gpAddDaysIso(iso, days) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    if (!m) return iso;
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    d.setDate(d.getDate() + days);
    var mm = String(d.getMonth() + 1).padStart(2, '0');
    var dd = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + mm + '-' + dd;
  }

  function gpUnitMapPeriod() {
    var start = gpUnitMapPeriodFilters.startDate || gpLocalTodayIso();
    var end = gpUnitMapPeriodFilters.endDate || start;
    return {
      start: start,
      end: end,
      endExclusive: gpAddDaysIso(end, 1),
      filtered: !!(gpUnitMapPeriodFilters.startDate || gpUnitMapPeriodFilters.endDate)
    };
  }

  function gpPeriodLabel(period) {
    if (period && period.filtered && period.start && period.end && period.start !== period.end) {
      return gpFormatShortDate(period.start) + ' a ' + gpFormatShortDate(period.end);
    }
    return gpFormatShortDate(period && period.start);
  }

  function gpReservationOverlapsPeriod(r, period) {
    var ci = String((r && r.check_in_date) || '').slice(0, 10);
    var co = String((r && r.check_out_date) || '').slice(0, 10);
    if (!ci || !co) return false;
    if (ci === co) return ci >= period.start && ci < period.endExclusive;
    return ci < period.endExclusive && co > period.start;
  }

  function gpInHouseNow(r, todayIso) {
    if (!r) return false;
    if (r.status === 'checked_out') return false;
    if (r.status === 'checked_in') return true;
    var ci = String(r.check_in_date || '').slice(0, 10);
    var co = String(r.check_out_date || '').slice(0, 10);
    if (!ci || !co) return false;
    return ci <= todayIso && co > todayIso;
  }

  var gpSharingModeLabels = {
    female: 'Feminino',
    male: 'Masculino',
    mixed: 'Misto',
    feminino: 'Feminino',
    masculino: 'Masculino',
    misto: 'Misto',
    casal: 'Casal'
  };

  function gpNormalizeBookingMode(value) {
    var mode = String(value || '').toLowerCase();
    if (mode === 'private' || mode === 'exclusive' || mode === 'privativo') return 'private';
    if (mode === 'shared' || mode === 'collective' || mode === 'coletivo' || mode === 'compartilhado') return 'shared';
    return '';
  }

  function gpGenderLabel(value) {
    var key = String(value || '').toLowerCase();
    return gpSharingModeLabels[key] || '';
  }

  function gpGenderLabels(value) {
    var values = Array.isArray(value) ? value : [value];
    var labels = [];
    values.forEach(function (entry) {
      var label = gpGenderLabel(entry);
      if (label && labels.indexOf(label) === -1) labels.push(label);
    });
    return labels;
  }

  function gpModalityLabel(modes) {
    if (!modes || !modes.length) return '';
    if (modes.length > 1) return 'Privativo e Coletivo';
    return modes[0] === 'private' ? 'Privativo' : 'Coletivo';
  }

  function gpReservationMode(r) {
    return gpNormalizeBookingMode(r && r.booking_mode);
  }

  // Genero registrado na reserva. desired_sharing_mode e o campo de preferencia
  // da compra; sharing_mode e a configuracao gravada na reserva no momento da venda.
  function gpReservationGenderLabels(r) {
    if (!r || gpReservationMode(r) !== 'shared') return [];
    var preferred = gpGenderLabels(r.desired_sharing_mode);
    if (preferred.length) return preferred;
    return gpGenderLabels(r.sharing_mode);
  }

  function gpPushUnique(list, seen, value) {
    var key = String(value || '').toLowerCase();
    if (!key || seen[key]) return;
    seen[key] = true;
    list.push(String(value));
  }

  // Pessoas nomeadas dentro da unidade, na MESMA conta da Lista
  // por quarto (gpBuildRoomList): participantes pagos nomeados no
  // resumo + acompanhante vinculado pelo codigo, dedupe por
  // participante. Nao e seats/seats_taken: privativo vendido
  // bloqueia todas as vagas no inventario, mas com 1 comprador o
  // certo e "1 de 5 ocupadas" (Max, 12/12/2026). Mapa e Lista
  // bebem daqui para nunca discordarem.
  function gpUnitOccupiedPeople(unit, reservations) {
    if (unit && unit.canonical_unit_id
        && typeof gpBuildRoomList === 'function'
        && typeof currentUnitsData !== 'undefined'
        && Array.isArray(currentUnitsData) && currentUnitsData.length) {
      var orderedUnits = (typeof gpApplySavedUnitOrder === 'function')
        ? gpApplySavedUnitOrder(currentUnitsData)
        : currentUnitsData;
      var roomList = gpBuildRoomList(orderedUnits, reservations);
      for (var i = 0; i < roomList.rooms.length; i++) {
        if (roomList.rooms[i].unitId === unit.canonical_unit_id) {
          return roomList.rooms[i].names.length;
        }
      }
    }
    var seen = {};
    var people = 0;
    (Array.isArray(reservations) ? reservations : []).forEach(function (r) {
      if (!r || r.is_blocking !== true) return;
      if (!unit || r.canonical_unit_id !== unit.canonical_unit_id) return;
      (Array.isArray(r.guests) ? r.guests : []).forEach(function (g) {
        var name = String((g && (g.name || g.full_name)) || '').trim();
        if (!name) return;
        var key = (g && g.participant_id)
          ? 'p:' + g.participant_id
          : 'n:' + r.id + ':' + name.toLowerCase();
        if (seen[key]) return;
        seen[key] = true;
        people += 1;
      });
    });
    if (!people && unit && Array.isArray(unit.guest_names)) {
      var seenNames = {};
      unit.guest_names.forEach(function (n) {
        var name = String(n || '').trim();
        if (!name || seenNames[name.toLowerCase()]) return;
        seenNames[name.toLowerCase()] = true;
        people += 1;
      });
    }
    return people;
  }

  // Ocupacao, modalidade e disponibilidade calculadas a partir das reservas reais
  // que a tela ja carrega. O periodo de referencia e o filtro consultado;
  // sem filtro, a referencia e hoje.
  function gpUnitCardState(unit) {
    var period = gpUnitMapPeriod();
    var todayIso = gpLocalTodayIso();
    var capacity = gpUnitCapacityValue(unit);
    var reservations = Array.isArray(currentReservationsData) ? currentReservationsData : [];
    var occupiedPeriodSeats = 0;
    var hasPeriodReservation = false;
    var hasCurrentReservation = false;
    var currentSeats = 0;
    var currentNames = [];
    var currentSeen = {};
    var currentGuestCount = 0;
    var periodNames = [];
    var periodSeen = {};
    var periodGuestCount = 0;
    var periodModes = [];
    var periodGenders = [];

    reservations.forEach(function (r) {
      if (!r || !r.canonical_unit_id) return;
      if (r.canonical_unit_id !== unit.canonical_unit_id) return;
      if (r.is_blocking === false) return;
      if (['cancelled', 'expired'].indexOf(r.status) !== -1) return;

      var seats = Number(r.seats);
      if (!(seats > 0)) seats = 1;

      if (gpReservationOverlapsPeriod(r, period)) {
        occupiedPeriodSeats += seats;
        hasPeriodReservation = true;

        var mode = gpReservationMode(r);
        if (mode && periodModes.indexOf(mode) === -1) periodModes.push(mode);

        gpReservationGenderLabels(r).forEach(function (label) {
          if (periodGenders.indexOf(label) === -1) periodGenders.push(label);
        });

        var periodGuests = Array.isArray(r.guests) ? r.guests : [];
        periodGuests.forEach(function (g) {
          var n = String((g && (g.name || g.full_name)) || '').trim();
          if (!n) return;
          periodGuestCount++;
          if (r.partner_visible === false) return;
          gpPushUnique(periodNames, periodSeen, n);
        });
      }

      if (gpInHouseNow(r, todayIso)) {
        hasCurrentReservation = true;
        currentSeats += seats;

        var currentGuests = Array.isArray(r.guests) ? r.guests : [];
        currentGuests.forEach(function (g) {
          var n = String((g && (g.name || g.full_name)) || '').trim();
          if (!n) return;
          currentGuestCount++;
          if (r.partner_visible === false) return;
          gpPushUnique(currentNames, currentSeen, n);
        });
      }
    });

    // Fonte unica do periodo sem filtro: o backend ja consolida a
    // ocupacao do evento em period_availability / seats_taken /
    // guest_names (bdc2027_partner_get_lodging_reservations). O
    // periodo padrao do mapa era "hoje" e a reserva de 14-16/05/2027
    // nao caia nele — o card mentia "Disponivel" com "0 de 5
    // ocupadas" mesmo com a venda no banco (Max, 11/12/2026, prints
    // 3 e 4: Piraputanga vendida aparecia disponivel e sem ocupante).
    // Com filtro de periodo do usuario, vale o calculo local acima;
    // sem filtro, vale o consolidado do backend.
    var backendPeriodAvailability = (!period.filtered && unit && typeof unit.period_availability === 'string')
      ? unit.period_availability
      : '';
    if (backendPeriodAvailability === 'occupied' || backendPeriodAvailability === 'partially_available') {
      hasPeriodReservation = true;
      if (backendPeriodAvailability === 'occupied' && periodModes.indexOf('private') === -1) periodModes.push('private');
      if (backendPeriodAvailability === 'partially_available' && periodModes.indexOf('shared') === -1) periodModes.push('shared');
      var backendTaken = Number(unit.seats_taken);
      if (isFinite(backendTaken) && backendTaken > occupiedPeriodSeats) occupiedPeriodSeats = backendTaken;
      var backendNames = Array.isArray(unit.guest_names) ? unit.guest_names : [];
      backendNames.forEach(function (n) {
        var name = String(n || '').trim();
        if (name) gpPushUnique(periodNames, periodSeen, name);
      });
      if (backendNames.length > periodGuestCount) periodGuestCount = backendNames.length;
      // O genero da reserva coletiva vem da reserva, nao da unidade.
      reservations.forEach(function (r) {
        if (!r || r.canonical_unit_id !== unit.canonical_unit_id || r.is_blocking === false) return;
        if (['cancelled', 'expired'].indexOf(r.status) !== -1) return;
        gpReservationGenderLabels(r).forEach(function (label) {
          if (periodGenders.indexOf(label) === -1) periodGenders.push(label);
        });
      });
    }

    var hasPrivatePeriod = periodModes.indexOf('private') !== -1;
    var periodOnlyNames = [];
    var periodOnlySeen = {};
    periodNames.forEach(function (n) {
      var key = n.toLowerCase();
      if (currentSeen[key]) return;
      gpPushUnique(periodOnlyNames, periodOnlySeen, n);
    });

    if (!capacity) {
      var backendAvailable = Number(unit && unit.seats_available);
      var backendTaken = Number(unit && unit.seats_taken);
      if (isFinite(backendAvailable) && backendAvailable >= 0 && isFinite(backendTaken)) {
        capacity = backendAvailable + backendTaken;
      }
    }

    // seatsTaken/seatsAvailable = vagas bloqueadas no inventario
    // (status/disponibilidade). "Ocupadas" na tela conta pessoas
    // nomeadas: occupiedPeople, mesma conta da Lista.
    var seatsTaken = capacity ? Math.min(occupiedPeriodSeats, capacity) : occupiedPeriodSeats;
    var seatsAvailable = capacity ? Math.max(capacity - seatsTaken, 0) : null;
    var occupiedPeople = gpUnitOccupiedPeople(unit, reservations);

    var blockRange = unit && (unit.event_block || unit.current_block || unit.last_block);
    var blockRangeLabel = gpUnitBlockRangeLabel(blockRange);
    var status;
    if (unit && (unit.unit_status === 'maintenance' || unit.is_temporarily_blocked)) {
      status = { key: 'blocked', label: 'Bloqueado', pill: 'gp-status--rejected' };
    } else if (unit && (unit.unit_status === 'inactive' || unit.is_unavailable)) {
      status = { key: 'unavailable', label: 'Indisponível', pill: 'gp-status--archived' };
    } else if (hasPrivatePeriod || (seatsAvailable !== null && seatsAvailable <= 0 && hasPeriodReservation)) {
      status = { key: 'occupied', label: 'Indisponível', pill: 'gp-status--rejected' };
    } else if (hasPeriodReservation) {
      var left = seatsAvailable === null
        ? 'parcial'
        : (seatsAvailable + (seatsAvailable === 1 ? ' vaga' : ' vagas'));
      status = { key: 'partial', label: 'Disponível • ' + left, pill: 'gp-status--review' };
    } else {
      status = { key: 'available', label: 'Disponível', pill: 'gp-status--approved' };
    }

    return {
      period: period,
      capacity: capacity,
      seatsTaken: seatsTaken,
      seatsAvailable: seatsAvailable,
      occupiedPeople: occupiedPeople,
      hasPeriodReservation: hasPeriodReservation,
      hasCurrentReservation: hasCurrentReservation,
      currentSeats: currentSeats,
      names: currentNames,
      namesUnavailable: hasCurrentReservation && currentGuestCount === 0,
      periodNames: periodNames,
      periodOnlyNames: periodOnlyNames,
      periodGuestCount: periodGuestCount,
      periodModes: periodModes,
      periodGenders: periodGenders,
      blockRangeLabel: blockRangeLabel,
      sold: !!(unit && unit.has_active_reservation) || hasPeriodReservation,
      awaitingSettlement: !!(unit && unit.awaiting_settlement),
      modalityLabel: gpModalityLabel(periodModes),
      genderLabel: periodModes.indexOf('shared') !== -1
        ? (periodGenders.length ? periodGenders.join(' / ') : 'Não informado')
        : '',
      status: status
    };
  }

  function gpUnitNamesListHtml(names) {
    return '<ul class="gp-map-unit-occupants-list">' + names.map(function (n) {
      return '<li>' + gpEscapeHtml(n) + '</li>';
    }).join('') + '</ul>';
  }

  function gpUnitOccupantsHtml(state) {
    if (state.names.length) return gpUnitNamesListHtml(state.names);
    if (state.hasCurrentReservation) {
      return '<p class="gp-map-unit-occupants-empty">Ocupado agora, sem nomes.</p>';
    }
    return '<p class="gp-map-unit-occupants-empty">Ninguém agora.</p>';
  }

  function gpUnitPeriodGuestsHtml(state) {
    var show = state.hasPeriodReservation && (state.periodOnlyNames.length > 0 || !state.hasCurrentReservation);
    if (!show) return '';
    var body = state.periodOnlyNames.length
      ? gpUnitNamesListHtml(state.periodOnlyNames)
      : '<p class="gp-map-unit-occupants-empty">Sem nomes.</p>';
    return (
      '<div class="gp-map-unit-period-guests">' +
        '<h4>Hóspedes da reserva</h4>' +
        body +
      '</div>'
    );
  }

  // ============================================================
  // OS 84729 Etapa 4 - OBSERVACAO E BLOQUEIO INDIVIDUAL NO CARD
  // ============================================================
  function gpUnitNotesValue(unit) {
    if (!unit) return '';
    if (unit.unit_notes !== null && unit.unit_notes !== undefined) return String(unit.unit_notes);
    if (unit.notes !== null && unit.notes !== undefined) return String(unit.notes);
    return '';
  }

  var GP_UNIT_NOTES_MAX = 500;
  var gpMapModalLastFocus = null;
  var gpMapModalOpenIndex = null;

  function gpUnitNotesHtml(unit, index) {
    var notes = gpUnitNotesValue(unit);
    var notesId = 'gp-unit-notes-' + index;
    var isOver = notes.length > GP_UNIT_NOTES_MAX;
    return (
      '<div class="gp-map-unit-notes">' +
        '<div class="gp-map-unit-section-head">' +
          '<h4>Observação</h4>' +
          '<span class="gp-map-unit-notes-count' + (isOver ? ' is-over' : '') + '" data-gp-notes-count>' + notes.length + '/' + GP_UNIT_NOTES_MAX + '</span>' +
        '</div>' +
        '<textarea id="' + notesId + '" class="gp-input gp-map-unit-notes-input" data-gp-notes-input rows="2" aria-label="Observação da unidade" placeholder="Ex.: chave reserva na recepção">' + gpEscapeHtml(notes) + '</textarea>' +
        '<p class="gp-map-unit-notes-over-warn" data-gp-notes-over-warn' + (isOver ? '' : ' hidden') + '>Passou de ' + GP_UNIT_NOTES_MAX + ' caracteres. Ajuste para salvar.</p>' +
        '<div class="gp-map-unit-notes-main-actions" data-gp-notes-main-actions>' +
          '<button type="button" class="gp-btn gp-btn-primary gp-map-unit-notes-save">Salvar observação</button>' +
          '<button type="button" class="gp-btn gp-btn-ghost gp-btn-sm gp-map-unit-notes-delete"' + (notes ? '' : ' hidden') + '>Apagar</button>' +
        '</div>' +
        '<div class="gp-map-unit-notes-confirm" data-gp-notes-confirm hidden>' +
          '<p>Apagar a observação?</p>' +
          '<div class="gp-map-unit-notes-actions">' +
            '<button type="button" class="gp-btn gp-btn-sm gp-map-unit-notes-delete-confirm">Sim, apagar</button>' +
            '<button type="button" class="gp-btn gp-btn-ghost gp-btn-sm gp-map-unit-notes-delete-cancel">Cancelar</button>' +
          '</div>' +
        '</div>' +
        '<p class="gp-map-unit-feedback" role="status" aria-live="polite" data-gp-notes-feedback hidden></p>' +
      '</div>'
    );
  }

  function gpUnitBlockRangeLabel(range) {
    if (!range) return '';
    var start = String(range.start_date || range.start || '').slice(0, 10);
    var end = String(range.end_date || range.end || '').slice(0, 10);
    if (!start || !end) return '';
    return gpFormatShortDate(start) + ' a ' + gpFormatShortDate(end) +
      (range.reason ? ' • ' + range.reason : '');
  }

  function gpUnitBlockHtml(unit, index) {
    var today = gpLocalTodayIso();
    var startId = 'gp-unit-block-start-' + index;
    var endId = 'gp-unit-block-end-' + index;
    var reasonId = 'gp-unit-block-reason-' + index;
    var unitTitle = (unit && (unit.room_name || unit.unit_label || unit.unit_code)) || 'Unidade';
    var block = unit && (unit.event_block || unit.current_block || unit.last_block);
    var rangeLabel = gpUnitBlockRangeLabel(block);
    var isBlocked = !!(unit && (unit.unit_status === 'maintenance' || unit.is_temporarily_blocked));
    var state = gpUnitCardState(unit);
    var resultHtml;
    var actionHtml;
    if (state.sold) {
      // Quarto vendido/travado o dono nao mexe (regra de Max).
      resultHtml = '<p class="gp-map-unit-block-result" data-gp-block-result>' +
        (state.awaitingSettlement ? 'Aguardando quitação' : 'Vendido') + '</p>';
      actionHtml = '';
    } else if (isBlocked) {
      resultHtml = '<p class="gp-map-unit-block-result" data-gp-block-result>Bloqueado' +
        (rangeLabel ? ': ' + gpEscapeHtml(rangeLabel) : '') + '</p>';
      actionHtml = block && block.block_id
        ? '<button type="button" class="gp-btn gp-btn-primary gp-map-unit-block-release" data-gp-block-id="' + gpEscapeHtml(block.block_id) + '">Liberar bloqueio</button>'
        : '';
    } else {
      resultHtml = '<p class="gp-map-unit-block-result" data-gp-block-result hidden></p>';
      actionHtml = '<button type="button" class="gp-btn gp-btn-secondary gp-map-unit-block-open">Bloquear unidade</button>';
    }

    return (
      '<div class="gp-map-unit-block">' +
        '<div class="gp-map-unit-section-head">' +
          '<h4>Bloqueio</h4>' +
        '</div>' +
        resultHtml +
        actionHtml +
        '<div class="gp-map-unit-block-confirm" data-gp-block-confirm hidden>' +
          '<p class="gp-map-unit-block-confirm-title">Confirmar bloqueio de <strong>' + gpEscapeHtml(unitTitle) + '</strong>?</p>' +
          '<div class="gp-map-unit-block-fields">' +
            '<div class="gp-field">' +
              '<label class="gp-label" for="' + startId + '">Início</label>' +
              '<input type="date" id="' + startId + '" class="gp-input" data-gp-block-start value="' + gpEscapeHtml(today) + '">' +
            '</div>' +
            '<div class="gp-field">' +
              '<label class="gp-label" for="' + endId + '">Término</label>' +
              '<input type="date" id="' + endId + '" class="gp-input" data-gp-block-end value="' + gpEscapeHtml(today) + '">' +
            '</div>' +
            '<div class="gp-field gp-map-unit-block-reason-field">' +
              '<label class="gp-label" for="' + reasonId + '">Motivo</label>' +
              '<select id="' + reasonId + '" class="gp-input" data-gp-block-reason>' +
                '<option value="Manutenção preventiva / corretiva">Manutenção preventiva / corretiva</option>' +
                '<option value="Reforma estrutural">Reforma estrutural</option>' +
                '<option value="Problemas estruturais / hidráulicos">Problemas estruturais / hidráulicos</option>' +
                '<option value="Indisponibilidade operacional temporária">Indisponibilidade operacional temporária</option>' +
                '<option value="Uso interno da pousada">Uso interno da pousada</option>' +
                '<option value="Outro motivo justificado">Outro motivo justificado</option>' +
              '</select>' +
            '</div>' +
          '</div>' +
          '<div class="gp-map-unit-block-actions">' +
            '<button type="button" class="gp-btn gp-btn-sm gp-map-unit-block-confirm-btn">Confirmar bloqueio</button>' +
            '<button type="button" class="gp-btn gp-btn-ghost gp-btn-sm gp-map-unit-block-cancel">Cancelar</button>' +
          '</div>' +
          '<p class="gp-map-unit-feedback" role="status" aria-live="polite" data-gp-block-feedback hidden></p>' +
        '</div>' +
      '</div>'
    );
  }

  function gpUnitCardUnit(card) {
    if (!card || typeof card.getAttribute !== 'function') return null;
    var index = Number(card.getAttribute('data-gp-unit-index'));
    if (!isFinite(index) || index < 0) return null;
    return Array.isArray(gpRenderedUnits) ? (gpRenderedUnits[index] || null) : null;
  }

  function gpSetUnitFeedback(card, area, message, tone) {
    if (!card || typeof card.querySelector !== 'function') return;
    var selector = area === 'notes' ? '[data-gp-notes-feedback]' : '[data-gp-block-feedback]';
    var el = card.querySelector(selector);
    if (!el) return;
    el.hidden = false;
    el.textContent = message;
    el.className = 'gp-map-unit-feedback ' + (tone === 'success' ? 'is-success' : 'is-error');
  }

  function gpSetUnitButtonBusy(button, busy, busyText) {
    if (!button) return;
    if (busy) {
      if (!button.dataset.gpOriginalText) button.dataset.gpOriginalText = button.textContent;
      button.disabled = true;
      if (busyText) button.textContent = busyText;
    } else {
      button.disabled = false;
      if (button.dataset.gpOriginalText) {
        button.textContent = button.dataset.gpOriginalText;
        delete button.dataset.gpOriginalText;
      }
    }
  }

  function gpUpdateUnitNotesCounter(card) {
    if (!card || typeof card.querySelector !== 'function') return;
    var input = card.querySelector('[data-gp-notes-input]');
    var counter = card.querySelector('[data-gp-notes-count]');
    var warn = card.querySelector('[data-gp-notes-over-warn]');
    if (!input || !counter) return;
    var length = String(input.value || '').length;
    var isOver = length > GP_UNIT_NOTES_MAX;
    counter.textContent = length + '/' + GP_UNIT_NOTES_MAX;
    counter.classList.toggle('is-over', isOver);
    if (warn) warn.hidden = !isOver;
  }

  function gpToggleUnitNotesDeleteConfirm(card, show) {
    if (!card || typeof card.querySelector !== 'function') return;
    var confirm = card.querySelector('[data-gp-notes-confirm]');
    var actions = card.querySelector('[data-gp-notes-main-actions]');
    if (confirm) confirm.hidden = !show;
    if (actions) actions.hidden = !!show;
    if (show) {
      var feedback = card.querySelector('[data-gp-notes-feedback]');
      if (feedback) feedback.hidden = true;
    }
  }

  async function gpSaveUnitNotes(card, mode) {
    var unit = gpUnitCardUnit(card);
    if (!unit) return;
    var client = currentClient || (global.GPAuth && global.GPAuth.getClient());
    if (!client || !currentEstId) {
      gpSetUnitFeedback(card, 'notes', 'Sessão ou estabelecimento não inicializado. Nada foi salvo.', 'error');
      return;
    }

    var input = card.querySelector('[data-gp-notes-input]');
    var saveBtn = card.querySelector('.gp-map-unit-notes-save');
    var deleteBtn = card.querySelector('.gp-map-unit-notes-delete');
    var deleteConfirmBtn = card.querySelector('.gp-map-unit-notes-delete-confirm');
    var value = input ? String(input.value || '') : '';
    var normalized = mode === 'delete' ? '' : value.trim();

    if (mode === 'save' && !normalized) {
      gpSetUnitFeedback(card, 'notes', 'Digite uma observação antes de salvar. Para remover o texto, use Apagar.', 'error');
      return;
    }

    if (mode === 'save' && normalized.length > GP_UNIT_NOTES_MAX) {
      gpSetUnitFeedback(card, 'notes', 'A observação excede o limite de ' + GP_UNIT_NOTES_MAX + ' caracteres. Ajuste o texto para até ' + GP_UNIT_NOTES_MAX + ' caracteres antes de salvar. A observação atual foi preservada.', 'error');
      return;
    }

    gpSetUnitButtonBusy(saveBtn, true, 'Salvando...');
    gpSetUnitButtonBusy(deleteConfirmBtn, true, 'Apagando...');
    if (deleteBtn) deleteBtn.disabled = true;

    try {
      var res = await client.rpc('bdc2027_partner_update_unit_notes', {
        p_inn_id: currentEstId,
        p_unit_id: unit.canonical_unit_id,
        p_notes: normalized || null
      });

      if (res && res.error) throw res.error;
      var data = res && res.data;
      if (!data || data.success !== true) {
        throw new Error((data && (data.message || data.error)) || 'O servidor não confirmou a gravação da observação.');
      }

      var returned = (data.notes === null || data.notes === undefined) ? '' : String(data.notes);
      if (returned.trim() !== normalized) {
        throw new Error('O servidor respondeu, mas o texto salvo não confere com o enviado. A observação não foi confirmada.');
      }

      unit.unit_notes = normalized || null;
      if (input) input.value = returned;
      gpUpdateUnitNotesCounter(card);
      if (deleteBtn) deleteBtn.hidden = !normalized;
      gpToggleUnitNotesDeleteConfirm(card, false);
      gpSetUnitFeedback(card, 'notes', normalized ? 'Observação salva nesta unidade.' : 'Observação apagada desta unidade.', 'success');
      gpShowToast(normalized ? 'Observação salva com sucesso!' : 'Observação apagada.', 'success');
    } catch (err) {
      console.warn('Erro ao salvar observação da unidade:', err);
      gpSetUnitFeedback(card, 'notes', (err && err.message) || 'Falha ao salvar a observação. Nada foi confirmado como salvo.', 'error');
      gpShowToast('Falha ao salvar observação.', 'danger');
    } finally {
      gpSetUnitButtonBusy(saveBtn, false);
      gpSetUnitButtonBusy(deleteConfirmBtn, false);
      if (deleteBtn) deleteBtn.disabled = false;
    }
  }

  function gpOpenUnitBlockConfirm(card) {
    var confirm = card.querySelector('[data-gp-block-confirm]');
    var openBtn = card.querySelector('.gp-map-unit-block-open');
    var feedback = card.querySelector('[data-gp-block-feedback]');
    if (feedback) feedback.hidden = true;
    if (openBtn) openBtn.hidden = true;
    if (confirm) confirm.hidden = false;
  }

  function gpCloseUnitBlockConfirm(card) {
    var confirm = card.querySelector('[data-gp-block-confirm]');
    var openBtn = card.querySelector('.gp-map-unit-block-open');
    if (confirm) confirm.hidden = true;
    if (openBtn) openBtn.hidden = false;
  }

  function gpRefreshUnitCardStatus(scope, unit) {
    var state = gpUnitCardState(unit);
    var applyPill = function (root) {
      if (!root || typeof root.querySelector !== 'function') return;
      var pill = root.querySelector('[data-gp-status-pill]');
      if (pill) {
        pill.className = 'gp-status-text gp-map-unit-status ' + state.status.pill;
        pill.textContent = state.status.label;
      }
    };
    applyPill(scope);
    var idx = scope && typeof scope.getAttribute === 'function' ? scope.getAttribute('data-gp-unit-index') : null;
    if (idx !== null && idx !== '') {
      var gridCard = document.querySelector('#est-rooms-container .gp-map-unit-card[data-gp-unit-index="' + idx + '"]');
      if (gridCard && gridCard !== scope) applyPill(gridCard);
    }
  }

  async function gpExecuteUnitBlock(card) {
    var unit = gpUnitCardUnit(card);
    if (!unit) return;
    var client = currentClient || (global.GPAuth && global.GPAuth.getClient());
    if (!client || !currentEstId) {
      gpSetUnitFeedback(card, 'block', 'Sessão ou estabelecimento não inicializado. Nada foi bloqueado.', 'error');
      return;
    }

    var startInput = card.querySelector('[data-gp-block-start]');
    var endInput = card.querySelector('[data-gp-block-end]');
    var reasonSelect = card.querySelector('[data-gp-block-reason]');
    var startDate = startInput ? startInput.value : '';
    var endDate = endInput ? endInput.value : '';
    var reason = reasonSelect ? reasonSelect.value : '';

    if (!startDate || !endDate || !reason) {
      gpSetUnitFeedback(card, 'block', 'Informe início, término e motivo para confirmar o bloqueio.', 'error');
      return;
    }
    if (endDate < startDate) {
      gpSetUnitFeedback(card, 'block', 'A data de término não pode ser anterior à data de início.', 'error');
      return;
    }

    var confirmBtn = card.querySelector('.gp-map-unit-block-confirm-btn');
    gpSetUnitButtonBusy(confirmBtn, true, 'Bloqueando...');

    try {
      var res = await client.rpc('bdc2027_partner_create_unit_block', {
        p_inn_id: gpResolveOperationalInnId(currentEstablishmentData, currentEstId),
        p_unit_id: unit.canonical_unit_id,
        p_start_date: startDate,
        p_end_date: endDate,
        p_reason: reason,
        p_notes: null
      });

      if (res && res.error) throw res.error;
      var data = res && res.data;
      if (!data || data.success !== true) {
        throw new Error((data && (data.message || data.error)) || 'O servidor não confirmou o bloqueio da unidade.');
      }
      if (data.unit_id && data.unit_id !== unit.canonical_unit_id) {
        throw new Error('O servidor confirmou o bloqueio de outra unidade. O bloqueio não foi aceito.');
      }

      var confirmedStart = String(data.start_date || startDate).slice(0, 10);
      var confirmedEnd = String(data.end_date || endDate).slice(0, 10);
      var confirmedReason = data.reason || reason;
      var newBlock = {
        block_id: data.block_id || null,
        start_date: confirmedStart, end_date: confirmedEnd, reason: confirmedReason
      };
      unit.last_block = newBlock;
      if (confirmedStart <= '2027-05-16' && confirmedEnd >= '2027-05-14') {
        unit.event_block = newBlock;
      }
      var today = gpLocalTodayIso();
      if (confirmedStart <= today && confirmedEnd >= today) {
        unit.current_block = newBlock;
        unit.unit_status = 'maintenance';
      }
      unit.is_temporarily_blocked = true;
      unit.period_availability = 'blocked';
      unit.seats_available = 0;

      gpRefreshUnitCardStatus(card, unit);
      if (typeof gpRenderRoomList === 'function') gpRenderRoomList();

      var result = card.querySelector('[data-gp-block-result]');
      if (result) {
        result.textContent = 'Bloqueado: ' + gpFormatShortDate(confirmedStart) + ' a ' + gpFormatShortDate(confirmedEnd) + ' • ' + confirmedReason;
        result.hidden = false;
      }
      var openBtn = card.querySelector('.gp-map-unit-block-open');
      if (openBtn && newBlock.block_id) {
        openBtn.outerHTML = '<button type="button" class="gp-btn gp-btn-primary gp-map-unit-block-release" data-gp-block-id="' + gpEscapeHtml(newBlock.block_id) + '">Liberar bloqueio</button>';
      }

      gpCloseUnitBlockConfirm(card);
      gpShowToast('Quarto bloqueado.', 'success');
    } catch (err) {
      console.warn('Erro ao bloquear unidade:', err);
      gpSetUnitFeedback(card, 'block', (err && err.message) || 'Falha ao bloquear a unidade. Nada foi confirmado.', 'error');
      gpShowToast('Falha ao bloquear o quarto.', 'danger');
    } finally {
      gpSetUnitButtonBusy(confirmBtn, false);
    }
  }

  async function gpExecuteUnitRelease(card, blockId) {
    var unit = gpUnitCardUnit(card);
    if (!unit || !blockId) return;
    var client = currentClient || (global.GPAuth && global.GPAuth.getClient());
    if (!client || !currentEstId) {
      gpSetUnitFeedback(card, 'block', 'Sessão ou estabelecimento não inicializado.', 'error');
      return;
    }
    var releaseBtn = card.querySelector('.gp-map-unit-block-release');
    gpSetUnitButtonBusy(releaseBtn, true, 'Liberando...');
    try {
      var res = await client.rpc('bdc2027_partner_release_unit_block', {
        p_inn_id: gpResolveOperationalInnId(currentEstablishmentData, currentEstId),
        p_block_id: blockId,
        p_notes: null
      });
      if (res && res.error) throw res.error;
      var data = res && res.data;
      if (!data || data.success !== true) {
        throw new Error((data && (data.message || data.error)) || 'O servidor não confirmou a liberação.');
      }
      unit.event_block = null;
      unit.current_block = null;
      unit.last_block = null;
      unit.is_temporarily_blocked = false;
      if (unit.unit_status === 'maintenance') unit.unit_status = 'active';
      unit.period_availability = 'available';
      gpRefreshUnitCardStatus(card, unit);
      if (typeof gpRenderRoomList === 'function') gpRenderRoomList();
      var result = card.querySelector('[data-gp-block-result]');
      if (result) { result.textContent = ''; result.hidden = true; }
      if (releaseBtn) {
        releaseBtn.outerHTML = '<button type="button" class="gp-btn gp-btn-secondary gp-map-unit-block-open">Bloquear unidade</button>';
      }
      gpShowToast('Bloqueio liberado.', 'success');
    } catch (err) {
      console.warn('Erro ao liberar bloqueio:', err);
      gpSetUnitFeedback(card, 'block', (err && err.message) || 'Falha ao liberar o bloqueio.', 'error');
      gpShowToast('Falha ao liberar o bloqueio.', 'danger');
      gpSetUnitButtonBusy(releaseBtn, false);
    }
  }

  function gpEnsureUnitModal() {
    var modal = document.getElementById('gp-map-unit-modal');
    if (!modal && document.body) {
      modal = document.createElement('div');
      modal.id = 'gp-map-unit-modal';
      modal.className = 'gp-map-modal';
      modal.hidden = true;
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-labelledby', 'gp-map-unit-modal-title');
      modal.innerHTML =
        '<div class="gp-map-modal__backdrop" data-gp-modal-close="true"></div>' +
        '<div class="gp-map-modal__dialog" tabindex="-1">' +
          '<div class="gp-map-modal__content" id="gp-map-unit-modal-content"></div>' +
        '</div>';
      document.body.appendChild(modal);
    }
    if (modal) bindUnitModalInteractions(modal);
    return modal;
  }

  function gpResolveUnitDisplayName(unit) {
    if (!unit) return 'Quarto';
    // 1. Prioriza o nome individual cadastrado na unidade fisica (operational_details.rooms[].physical_units[])
    try {
      var op = currentEstablishmentData && currentEstablishmentData.operational_details;
      if (typeof op === 'string') op = JSON.parse(op);
      var opRooms = (op && Array.isArray(op.rooms)) ? op.rooms : [];
      for (var ri = 0; ri < opRooms.length; ri++) {
        var r = opRooms[ri];
        var pUnits = (r && Array.isArray(r.physical_units)) ? r.physical_units : [];
        for (var ui = 0; ui < pUnits.length; ui++) {
          var pu = pUnits[ui];
          if (!pu) continue;
          var byCanonical = unit.unit_id && pu.canonical_unit_id && String(pu.canonical_unit_id) === String(unit.unit_id);
          var sameRoom = (unit.room_id && r.catalog_room_id && String(r.catalog_room_id) === String(unit.room_id)) ||
            (unit.room_name && r.name && String(r.name).trim() === String(unit.room_name).trim());
          var byCode = sameRoom && unit.unit_code && (String(pu.unit_code || pu.code || '') === String(unit.unit_code));
          if (byCanonical || byCode) {
            var savedName = String(pu.name || '').trim();
            if (savedName) return savedName;
          }
        }
      }
    } catch (_) {}

    // 2. Prioriza unit_label (nome individual retornado pela RPC) sobre room_name generico
    var uLabel = String(unit.unit_label || '').trim();
    if (uLabel) return uLabel;
    return String(unit.room_name || unit.unit_code || 'Quarto').trim() || 'Quarto';
  }

  function gpBuildUnitModalHtml(unit, index) {
    var state = gpUnitCardState(unit);
    var cardTitle = gpEscapeHtml(gpResolveUnitDisplayName(unit));
    var cardCapacityLine = state.capacity
      ? state.capacity + (state.capacity === 1 ? ' vaga' : ' vagas')
      : 'Vagas não informadas';
    var cardOccupiedLine = state.capacity
      ? state.occupiedPeople + ' de ' + state.capacity + ' ocupadas'
      : state.occupiedPeople + ' ocupadas';
    var saleText = state.modalityLabel
      ? state.modalityLabel + (state.genderLabel ? ' • ' + state.genderLabel : '')
      : '';
    var futureNote = (!state.hasCurrentReservation && state.hasPeriodReservation)
      ? '<p class="gp-map-unit-period-note">Reservado no período.</p>'
      : '';

    return (
      '<div class="gp-map-modal__shell" data-gp-unit-index="' + index + '">' +
        '<div class="gp-map-modal__header">' +
          '<div class="gp-map-modal__title-wrap">' +
            '<h3 class="gp-map-modal__title" id="gp-map-unit-modal-title">' + cardTitle + '</h3>' +
            '<span class="gp-status-text gp-map-unit-status ' + state.status.pill + '" data-gp-status-pill>' + gpEscapeHtml(state.status.label) + '</span>' +
          '</div>' +
          '<button type="button" class="gp-map-modal__close" data-gp-modal-close="true" aria-label="Fechar detalhes">✕</button>' +
        '</div>' +
        '<div class="gp-map-modal__body">' +
          '<div class="gp-map-modal__summary-bar">' +
            '<span class="gp-map-modal__summary-item">' + gpEscapeHtml(cardCapacityLine) + '</span>' +
            '<span class="gp-map-modal__summary-sep" aria-hidden="true">•</span>' +
            '<span class="gp-map-modal__summary-item">' + gpEscapeHtml(cardOccupiedLine) + '</span>' +
            (saleText
              ? '<span class="gp-map-modal__summary-sep" aria-hidden="true">•</span>' +
                '<span class="gp-map-modal__summary-item">' + gpEscapeHtml(saleText) + '</span>'
              : '') +
          '</div>' +
          '<dl class="gp-map-modal__specs">' +
            '<div><dt>Banheiro</dt><dd>' + gpEscapeHtml(gpUnitBathroomShortLabel(unit)) + '</dd></div>' +
            '<div><dt>Camas</dt><dd>' + gpEscapeHtml(gpUnitBedsShortLabel(unit)) + '</dd></div>' +
          '</dl>' +
          '<div class="gp-map-modal__section">' +
            '<div class="gp-map-unit-occupants">' +
              '<h4>Ocupantes agora</h4>' +
              gpUnitOccupantsHtml(state) +
            '</div>' +
            gpUnitPeriodGuestsHtml(state) +
            futureNote +
          '</div>' +
          '<div class="gp-map-modal__section">' +
            gpUnitNotesHtml(unit, index) +
          '</div>' +
          '<div class="gp-map-modal__section">' +
            gpUnitBlockHtml(unit, index) +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  function gpOpenUnitModal(index, triggerEl) {
    var idx = Number(index);
    if (!isFinite(idx) || idx < 0 || !Array.isArray(gpRenderedUnits) || !gpRenderedUnits[idx]) return;
    var modal = gpEnsureUnitModal();
    if (!modal) return;
    var content = modal.querySelector('#gp-map-unit-modal-content');
    if (!content) return;

    gpMapModalLastFocus = triggerEl || document.activeElement || null;
    gpMapModalOpenIndex = idx;

    content.innerHTML = gpBuildUnitModalHtml(gpRenderedUnits[idx], idx);
    gpEnhanceAllSelectsAndDates(content);
    modal.hidden = false;
    if (document.body) document.body.classList.add('gp-map-modal-open');

    var closeBtn = modal.querySelector('.gp-map-modal__close');
    if (closeBtn && typeof closeBtn.focus === 'function') {
      closeBtn.focus();
    }
  }

  function gpCloseUnitModal(restoreFocus) {
    var modal = document.getElementById('gp-map-unit-modal');
    gpCloseAllCustomSelects(null, false);
    gpCloseAllCustomDates(null, false);
    if (modal) {
      modal.hidden = true;
      var content = modal.querySelector('#gp-map-unit-modal-content');
      if (content) content.innerHTML = '';
    }
    gpMapModalOpenIndex = null;
    if (document.body) document.body.classList.remove('gp-map-modal-open');
    if (restoreFocus !== false && gpMapModalLastFocus && typeof gpMapModalLastFocus.focus === 'function') {
      if (document.contains ? document.contains(gpMapModalLastFocus) : true) {
        gpMapModalLastFocus.focus();
      }
    }
    gpMapModalLastFocus = null;
  }

  function bindUnitModalInteractions(modal) {
    if (!modal || modal.dataset.gpModalBound === 'true') return;
    modal.dataset.gpModalBound = 'true';

    modal.addEventListener('input', function (e) {
      if (!e.target.closest('[data-gp-notes-input]')) return;
      var shell = e.target.closest('[data-gp-unit-index]');
      if (shell) gpUpdateUnitNotesCounter(shell);
    });

    modal.addEventListener('click', function (e) {
      if (e.target.closest('[data-gp-modal-close="true"]')) {
        e.preventDefault();
        gpCloseUnitModal(true);
        return;
      }

      var shell = e.target.closest('[data-gp-unit-index]');
      if (!shell) return;

      if (e.target.closest('.gp-map-unit-notes-save')) {
        e.preventDefault();
        gpSaveUnitNotes(shell, 'save');
        return;
      }

      if (e.target.closest('.gp-map-unit-notes-delete')) {
        e.preventDefault();
        gpToggleUnitNotesDeleteConfirm(shell, true);
        return;
      }

      if (e.target.closest('.gp-map-unit-notes-delete-cancel')) {
        e.preventDefault();
        gpToggleUnitNotesDeleteConfirm(shell, false);
        return;
      }

      if (e.target.closest('.gp-map-unit-notes-delete-confirm')) {
        e.preventDefault();
        gpSaveUnitNotes(shell, 'delete');
        return;
      }

      if (e.target.closest('.gp-map-unit-block-open')) {
        e.preventDefault();
        gpOpenUnitBlockConfirm(shell);
        return;
      }

      if (e.target.closest('.gp-map-unit-block-cancel')) {
        e.preventDefault();
        gpCloseUnitBlockConfirm(shell);
        return;
      }

      if (e.target.closest('.gp-map-unit-block-confirm-btn')) {
        e.preventDefault();
        gpExecuteUnitBlock(shell);
        return;
      }

      var releaseBtn = e.target.closest('.gp-map-unit-block-release');
      if (releaseBtn) {
        e.preventDefault();
        gpExecuteUnitRelease(shell, releaseBtn.getAttribute('data-gp-block-id'));
        return;
      }
    });

    if (!document.documentElement.dataset.gpMapModalEscBound) {
      document.documentElement.dataset.gpMapModalEscBound = 'true';
      document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape') return;
        var activeModal = document.getElementById('gp-map-unit-modal');
        if (activeModal && !activeModal.hidden) {
          e.preventDefault();
          gpCloseUnitModal(true);
        }
      });
    }
  }

  function gpUnitOrderKey(unit) {
    if (!unit) return '';
    return String(unit.unit_id || unit.canonical_unit_id || unit.id || ((unit.room_id || unit.room_name || '') + ':' + (unit.unit_code || unit.unit_label || ''))).trim();
  }

  function gpGetSavedUnitMapOrder() {
    try {
      var op = currentEstablishmentData && currentEstablishmentData.operational_details;
      if (typeof op === 'string') op = JSON.parse(op);
      if (op && Array.isArray(op.unit_map_order)) {
        return op.unit_map_order.map(function (id) { return String(id || '').trim(); }).filter(Boolean);
      }
    } catch (_) {}
    return [];
  }

  function gpApplySavedUnitOrder(units) {
    var arr = Array.isArray(units) ? units.slice() : [];
    var order = gpGetSavedUnitMapOrder();
    if (!order.length || arr.length <= 1) return arr;
    var rank = {};
    order.forEach(function (id, idx) { rank[id] = idx; });
    return arr.map(function (u, origIdx) {
      var key = gpUnitOrderKey(u);
      return { u: u, r: Object.prototype.hasOwnProperty.call(rank, key) ? rank[key] : (100000 + origIdx) };
    }).sort(function (a, b) { return a.r - b.r; }).map(function (x) { return x.u; });
  }

  async function gpPersistUnitMapOrder(orderedUnits) {
    if (!currentEstablishmentData || !Array.isArray(orderedUnits)) return;
    var orderKeys = orderedUnits.map(gpUnitOrderKey).filter(Boolean);
    try {
      var op = currentEstablishmentData.operational_details || {};
      if (typeof op === 'string') op = JSON.parse(op);
      op = Object.assign({}, op, { unit_map_order: orderKeys });
      currentEstablishmentData.operational_details = op;

      if (currentClient && currentEstId) {
        var uuidRx = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        var orderedUuids = orderedUnits.map(function (u) { return u && (u.unit_id || u.canonical_unit_id); }).filter(function (id) {
          return typeof id === 'string' && uuidRx.test(id);
        });
        var rpcSaved = false;
        if (orderedUuids.length === orderedUnits.length && orderedUuids.length > 0 && typeof currentClient.rpc === 'function') {
          var reorderRes = await currentClient.rpc('bdc2027_partner_reorder_units', {
            p_inn_id: currentEstId,
            p_unit_ids: orderedUuids
          });
          if (reorderRes && !reorderRes.error && reorderRes.data && reorderRes.data.success) {
            rpcSaved = true;
          }
        }
        var upd = await currentClient
          .from('app_bdc2027_owner_registrations')
          .update({ operational_details: op })
          .eq('id', currentEstId);
        if (rpcSaved || (upd && !upd.error)) {
          gpShowToast('Ordem dos quartos salva.', 'success');
        }
      }
    } catch (err) {
      console.warn('Não foi possível persistir a ordem dos quartos:', err && err.message);
    }
  }

  function gpReorderUnitCards(fromIdx, toIdx) {
    if (isNaN(fromIdx) || isNaN(toIdx) || fromIdx === toIdx) return;
    if (fromIdx < 0 || toIdx < 0 || fromIdx >= gpRenderedUnits.length || toIdx >= gpRenderedUnits.length) return;
    var next = gpRenderedUnits.slice();
    var moved = next.splice(fromIdx, 1)[0];
    next.splice(toIdx, 0, moved);
    currentUnitsData = next;
    // Atualiza ordem em memoria antes de re-renderizar
    try {
      var op = (currentEstablishmentData && currentEstablishmentData.operational_details) || {};
      if (typeof op === 'string') op = JSON.parse(op);
      if (currentEstablishmentData) {
        currentEstablishmentData.operational_details = Object.assign({}, op, {
          unit_map_order: next.map(gpUnitOrderKey).filter(Boolean)
        });
      }
    } catch (_) {}
    renderUnitCardsMap(next);
    if (typeof gpRenderRoomList === 'function') gpRenderRoomList();
    gpPersistUnitMapOrder(next);
  }

  function renderUnitCardsMap(units) {
    var container = document.getElementById('est-rooms-container');
    if (!container) return;

    if (gpMapModalOpenIndex !== null) {
      gpCloseUnitModal(false);
    }

    if (!unitMapLoaded) {
      container.innerHTML = '<div class="gp-map-unit-grid-empty">Carregando quartos...</div>';
      return;
    }

    var list = gpApplySavedUnitOrder(units);
    if (!list.length) {
      container.innerHTML = '<div class="gp-map-unit-grid-empty">Nenhum quarto cadastrado.</div>';
      return;
    }
    gpRenderedUnits = list;

    container.innerHTML = list.map(function (unit, index) {
      var state = gpUnitCardState(unit);
      var cardTitle = gpEscapeHtml(gpResolveUnitDisplayName(unit));
      var unitKey = gpEscapeHtml(gpUnitOrderKey(unit));
      var photos = gpResolveUnitPhotos(unit);
      var cover = photos.length ? gpUnitPhotoUrl(photos[0]) : '';
      var coverHtml = cover
        ? '<div class="gp-map-unit-cover"><img src="' + gpEscapeHtml(cover) + '" alt="Foto de ' + cardTitle + '" loading="lazy" draggable="false"></div>'
        : '<div class="gp-map-unit-cover gp-map-unit-cover--empty" aria-hidden="true"></div>';
      var cardCapacityLine = state.capacity
        ? state.capacity + (state.capacity === 1 ? ' vaga' : ' vagas')
        : 'Vagas não informadas';
      var cardOccupiedLine = state.capacity
        ? state.occupiedPeople + ' de ' + state.capacity + ' ocupadas'
        : state.occupiedPeople + ' ocupadas';

      return (
        '<article class="gp-map-unit-card" data-gp-unit-index="' + index + '" data-gp-unit-key="' + unitKey + '" draggable="true" tabindex="0">' +
          '<button type="button" class="gp-map-unit-drag-handle" title="Arrastar para reordenar" aria-label="Arrastar para reordenar ' + cardTitle + '">⋮⋮</button>' +
          coverHtml +
          '<div class="gp-map-unit-body">' +
            '<div class="gp-map-unit-top">' +
              '<div class="gp-map-unit-heading">' +
                '<h3 class="gp-map-unit-name">' + cardTitle + '</h3>' +
              '</div>' +
              '<span class="gp-status-text gp-map-unit-status ' + state.status.pill + '" data-gp-status-pill>' + gpEscapeHtml(state.status.label) + '</span>' +
            '</div>' +
            '<p class="gp-map-unit-summary">' + gpEscapeHtml(cardCapacityLine) + '</p>' +
            '<p class="gp-map-unit-summary">' + gpEscapeHtml(cardOccupiedLine) + '</p>' +
            (state.status.key === 'blocked' && state.blockRangeLabel
              ? '<p class="gp-map-unit-summary gp-map-unit-block-range">' + gpEscapeHtml(state.blockRangeLabel) + '</p>'
              : '') +
            (state.modalityLabel
              ? '<p class="gp-map-unit-summary gp-map-unit-sale"><span class="gp-status-text gp-status--modality">' + gpEscapeHtml(state.modalityLabel) + (state.genderLabel ? ' • ' + gpEscapeHtml(state.genderLabel) : '') + '</span></p>'
              : '') +
            '<button type="button" class="gp-btn gp-btn-secondary gp-map-unit-toggle">Ver detalhes</button>' +
          '</div>' +
        '</article>'
      );
    }).join('');

    bindUnitCardInteractions(container);
    gpEnsureUnitModal();
  }

  function bindUnitCardInteractions(container) {
    if (!container || container.dataset.unitCardsBound === 'true') return;
    container.dataset.unitCardsBound = 'true';

    var dragFromIdx = null;
    var touchDrag = null;

    function clearDragVisuals() {
      container.querySelectorAll('.gp-map-unit-card.is-dragging, .gp-map-unit-card.is-drag-over').forEach(function (el) {
        el.classList.remove('is-dragging', 'is-drag-over');
      });
    }

    container.addEventListener('click', function (e) {
      if (e.target.closest('.gp-map-unit-drag-handle')) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      var card = e.target.closest('.gp-map-unit-card');
      if (!card) return;
      if (e.target.closest('a, input, select, textarea')) return;
      var toggleBtn = e.target.closest('.gp-map-unit-toggle');
      gpOpenUnitModal(card.getAttribute('data-gp-unit-index'), toggleBtn || card);
    });

    container.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var card = e.target.closest('.gp-map-unit-card');
      if (!card) return;
      if (e.target.closest('button, a, input, select, textarea')) return;
      e.preventDefault();
      gpOpenUnitModal(card.getAttribute('data-gp-unit-index'), card);
    });

    // Desktop HTML5 Drag & Drop
    container.addEventListener('dragstart', function (e) {
      var card = e.target.closest('.gp-map-unit-card');
      if (!card) return;
      dragFromIdx = parseInt(card.getAttribute('data-gp-unit-index'), 10);
      card.classList.add('is-dragging');
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        try { e.dataTransfer.setData('text/plain', String(dragFromIdx)); } catch (_) {}
      }
    });

    container.addEventListener('dragover', function (e) {
      if (dragFromIdx === null) return;
      var targetCard = e.target.closest('.gp-map-unit-card');
      if (!targetCard) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      container.querySelectorAll('.gp-map-unit-card.is-drag-over').forEach(function (el) {
        if (el !== targetCard) el.classList.remove('is-drag-over');
      });
      var toIdx = parseInt(targetCard.getAttribute('data-gp-unit-index'), 10);
      if (toIdx !== dragFromIdx) targetCard.classList.add('is-drag-over');
    });

    container.addEventListener('dragleave', function (e) {
      var targetCard = e.target.closest('.gp-map-unit-card');
      if (targetCard && !targetCard.contains(e.relatedTarget)) {
        targetCard.classList.remove('is-drag-over');
      }
    });

    container.addEventListener('drop', function (e) {
      if (dragFromIdx === null) return;
      var targetCard = e.target.closest('.gp-map-unit-card');
      e.preventDefault();
      var from = dragFromIdx;
      var to = targetCard ? parseInt(targetCard.getAttribute('data-gp-unit-index'), 10) : from;
      dragFromIdx = null;
      clearDragVisuals();
      if (!isNaN(to) && to !== from) {
        gpReorderUnitCards(from, to);
      }
    });

    container.addEventListener('dragend', function () {
      dragFromIdx = null;
      clearDragVisuals();
    });

    // Mobile / Touch Drag via handle (.gp-map-unit-drag-handle)
    container.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
      var handle = e.target.closest('.gp-map-unit-drag-handle');
      if (!handle) return;
      var card = handle.closest('.gp-map-unit-card');
      if (!card) return;
      e.preventDefault();
      touchDrag = {
        pointerId: e.pointerId,
        fromIdx: parseInt(card.getAttribute('data-gp-unit-index'), 10),
        toIdx: parseInt(card.getAttribute('data-gp-unit-index'), 10),
        handle: handle
      };
      card.classList.add('is-dragging');
      try { handle.setPointerCapture(e.pointerId); } catch (_) {}
    });

    container.addEventListener('pointermove', function (e) {
      if (!touchDrag || e.pointerId !== touchDrag.pointerId) return;
      e.preventDefault();
      var hit = document.elementFromPoint(e.clientX, e.clientY);
      var targetCard = hit && hit.closest ? hit.closest('.gp-map-unit-card') : null;
      container.querySelectorAll('.gp-map-unit-card.is-drag-over').forEach(function (el) {
        if (el !== targetCard) el.classList.remove('is-drag-over');
      });
      if (targetCard && container.contains(targetCard)) {
        var idx = parseInt(targetCard.getAttribute('data-gp-unit-index'), 10);
        if (!isNaN(idx)) {
          touchDrag.toIdx = idx;
          if (idx !== touchDrag.fromIdx) targetCard.classList.add('is-drag-over');
        }
      }
    });

    function finishTouchDrag(e) {
      if (!touchDrag || e.pointerId !== touchDrag.pointerId) return;
      var from = touchDrag.fromIdx;
      var to = touchDrag.toIdx;
      try { touchDrag.handle.releasePointerCapture(e.pointerId); } catch (_) {}
      touchDrag = null;
      clearDragVisuals();
      if (!isNaN(to) && to !== from) {
        gpReorderUnitCards(from, to);
      }
    }

    container.addEventListener('pointerup', finishTouchDrag);
    container.addEventListener('pointercancel', function (e) {
      if (!touchDrag || e.pointerId !== touchDrag.pointerId) return;
      touchDrag = null;
      clearDragVisuals();
    });
  }

  function syncRoomMapUnits(unitsList) {
    if (Array.isArray(unitsList)) {
      currentUnitsData = unitsList;
      unitMapLoaded = true;
    }
    renderUnitCardsMap(currentUnitsData);
  }

  function openUnitDetailsModal(canonicalUnitId) {
    setupModalDismissals();
    var modal = document.getElementById('modal-unit-details');
    if (!modal) return;

    // Busca unidade física na memória
    var unitInfo = null;
    if (Array.isArray(currentUnitsData)) {
      unitInfo = currentUnitsData.find(function (u) { return u.canonical_unit_id === canonicalUnitId; });
    }

    // Busca acomodação pai correspondente
    var roomParent = null;
    var est = currentEstablishmentData || {};
    var op = est.operational_details || {};
    if (typeof op === 'string') {
      try { op = JSON.parse(op); } catch (e) { op = {}; }
    }
    var rooms = Array.isArray(op.rooms) ? op.rooms : [];
    for (var r = 0; r < rooms.length; r++) {
      var pus = Array.isArray(rooms[r].physical_units) ? rooms[r].physical_units : [];
      for (var u = 0; u < pus.length; u++) {
        if (pus[u].canonical_unit_id === canonicalUnitId || pus[u].id === canonicalUnitId) {
          roomParent = rooms[r];
          if (!unitInfo) {
            return; // A??es exigem uma unidade confirmada pelo invent?rio.
          }
          break;
        }
      }
      if (roomParent) break;
    }

    var titleEl = document.getElementById('unit-modal-title');
    var roomNameEl = document.getElementById('unit-modal-room-name');
    var canonicalIdEl = document.getElementById('unit-modal-canonical-id');
    var capInfoEl = document.getElementById('unit-modal-capacity-info');
    var statusBadgeEl = document.getElementById('unit-modal-status-badge');
    var resCountEl = document.getElementById('unit-modal-res-count');
    var resListEl = document.getElementById('unit-modal-reservations-list');

    var uName = (unitInfo && (unitInfo.unit_label || unitInfo.unit_code)) || 'Quarto';
    var rName = (roomParent && roomParent.name) || (unitInfo && unitInfo.room_name) || 'Acomodação';
    var capVal = (roomParent && (roomParent.commercial_capacity || roomParent.capacity)) || (unitInfo && unitInfo.capacity) || 2;
    var bathVal = roomParent ? (roomParent.bathroom_type === 'shared' || roomParent.bathroom_type === 'compartilhado' ? 'Banheiro Compartilhado' : 'Banheiro Privativo') : 'Privativo';

    if (titleEl) titleEl.textContent = (uName === rName ? uName : uName + ' — ' + rName);
    if (roomNameEl) roomNameEl.textContent = rName;
    if (canonicalIdEl) canonicalIdEl.textContent = canonicalUnitId;
    if (capInfoEl) capInfoEl.textContent = capVal + (capVal === 1 ? ' hóspede' : ' hóspedes') + ' • ' + bathVal;

    // Badge de status da unidade
    if (statusBadgeEl) {
      var stHtml = '';
      if (unitInfo && unitInfo.has_overlap) {
        stHtml = '<span class="gp-status-text gp-status--conflict">Conflito de período</span>';
      } else if (unitInfo && (unitInfo.is_temporarily_blocked || unitInfo.unit_status === 'maintenance' || unitInfo.is_unavailable)) {
        stHtml = '<span class="gp-status-text gp-status--suspended">Bloqueado</span>';
      } else if (unitInfo && (unitInfo.current_occupancy === 'occupied_current' || unitInfo.operational_state === 'checked_in')) {
        stHtml = '<span class="gp-status-text gp-status--occupied-now">Ocupado agora</span>';
      } else if (unitInfo && unitInfo.current_occupancy === 'reserved_future') {
        stHtml = '<span class="gp-status-text gp-status--reserved-future">Reserva futura</span>';
      } else if (unitInfo && unitInfo.period_availability === 'available') {
        stHtml = '<span class="gp-status-text gp-status--approved">Disponível</span>';
      } else {
        stHtml = '<span class="gp-status-text gp-status--suspended">Indisponível</span>';
      }
      statusBadgeEl.innerHTML = stHtml;
    }

    // Filtra reservas desta unidade física específica
    var unitRes = Array.isArray(currentReservationsData)
      ? currentReservationsData.filter(function (res) { return res.canonical_unit_id === canonicalUnitId; })
      : [];

    if (resCountEl) resCountEl.textContent = unitRes.length + (unitRes.length === 1 ? ' reserva' : ' reservas');

    if (resListEl) {
      if (!unitRes.length) {
        resListEl.innerHTML =
          '<div class="gp-empty-state" style="padding: 1.25rem 1rem; background: rgba(0,0,0,0.2); border-radius: 6px;">' +
            '<p class="gp-muted">Nenhuma reserva neste quarto.</p>' +
          '</div>';
      } else {
        resListEl.innerHTML = unitRes.map(function (r) {
          var gNames = Array.isArray(r.guests) && r.guests.length > 0
            ? r.guests.map(function (g) { return g.name || 'Participante'; }).join(', ')
            : 'Participante Confirmado';

          var cin = formatReservaDate(r.check_in_date) + (r.check_in_time ? ' às ' + formatReservaTime(r.check_in_time) : '');
          var cout = formatReservaDate(r.check_out_date) + (r.check_out_time ? ' às ' + formatReservaTime(r.check_out_time) : '');

          // Decisao 53 (Max, 11/12/2026): sem check-in por reserva. O unico
          // mecanismo de check e o leitor/validador de voucher; a caixinha
          // da lista de check-in/out marca o resgate por pessoa. So o selo
          // de checkout concluido permanece (indicacao de estado, nao acao).
          var actionBtn = '';
          if (r.operational_state === 'checked_out') {
            actionBtn = '<span class="gp-status-text gp-status--archived">Check-out concluído</span>';
          }

          var stBadge = r.operational_state === 'checked_in'
            ? '<span class="gp-status-text gp-status--review">Check-in feito</span>'
            : r.operational_state === 'checked_out'
            ? '<span class="gp-status-text gp-status--archived">Check-out feito</span>'
            : '<span class="gp-status-text gp-status--approved">' + (r.status || 'Confirmado') + '</span>';

          return (
            '<div style="background: rgba(15,23,42,0.85); border: 1px solid rgba(56,189,248,0.25); border-radius: 8px; padding: 0.85rem; display: flex; flex-direction: column; gap: 0.5rem;">' +
              '<div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem;">' +
                '<strong class="gp-unit-res-guest">' + gpEscapeHtml(gNames) + '</strong>' +
                stBadge +
              '</div>' +
              '<div style="font-size: 0.82rem; color: #CBD5E1; display: flex; gap: 1rem; flex-wrap: wrap;">' +
                '<span><strong>Entrada:</strong> ' + cin + '</span>' +
                '<span><strong>Saída:</strong> ' + cout + '</span>' +
                '<span><strong>Vagas:</strong> ' + (r.seats || 1) + '</span>' +
              '</div>' +
              '<div style="margin-top: 0.25rem; display: flex; justify-content: flex-end;">' +
                actionBtn +
              '</div>' +
            '</div>'
          );
        }).join('');
      }
    }

    // Ação rápida de bloqueio/liberação da unidade (OS 84639)
    var blockActionContainer = document.getElementById('unit-modal-block-action-container');
    if (blockActionContainer) {
      var isBlocked = unitInfo && (unitInfo.is_temporarily_blocked || unitInfo.unit_status === 'maintenance');
      var unitSold = !!(unitInfo && unitInfo.has_active_reservation);
      if (unitSold) {
        blockActionContainer.innerHTML = '<span class="gp-status-text gp-status--suspended">' +
          (unitInfo.awaiting_settlement ? 'Aguardando quitação' : 'Vendido') + '</span>';
      } else if (isBlocked) {
        var ownBlock = unitInfo.event_block || unitInfo.current_block || unitInfo.last_block;
        var activeBlock = (ownBlock && ownBlock.block_id)
          ? ownBlock
          : (Array.isArray(currentBlocksData) ? currentBlocksData.find(function (b) { return (b.canonical_unit_id === canonicalUnitId || b.unit_id === canonicalUnitId) && b.status === 'active'; }) : null);
        if (activeBlock) {
          blockActionContainer.innerHTML = '<button type="button" class="gp-btn gp-btn-primary btn-action-release-block" data-block-id="' + activeBlock.block_id + '">Liberar bloqueio</button>';
        } else {
          blockActionContainer.innerHTML = '<span class="gp-status-text gp-status--suspended">Bloqueado</span>';
        }
      } else {
        blockActionContainer.innerHTML = '<button type="button" class="gp-btn gp-btn-secondary btn-unit-modal-block" data-unit-id="' + canonicalUnitId + '">Bloquear quarto</button>';
      }
    }

    modal.hidden = false;
  }


  // ============================================================
  // OS 84639 (FASE 3C) — GESTÃO DE BLOQUEIOS DE UNIDADES FÍSICAS
  // ============================================================
  async function loadUnitBlocks(client, estId, filters) {
    var loadingEl = document.getElementById('blocks-loading');
    var errorEl = document.getElementById('blocks-error');
    var errorMsgEl = document.getElementById('blocks-error-msg');
    var emptyEl = document.getElementById('blocks-empty');
    var listEl = document.getElementById('blocks-list');

    var totalEl = document.getElementById('block-summary-total');
    var activeEl = document.getElementById('block-summary-active');
    var releasedEl = document.getElementById('block-summary-released');
    var unitFilterSelect = document.getElementById('filter-block-unit');
    var blockModalUnitSelect = document.getElementById('block-unit-select');

    if (loadingEl) loadingEl.hidden = false;
    if (errorEl) errorEl.hidden = true;
    if (emptyEl) emptyEl.hidden = true;
    if (listEl) listEl.hidden = true;

    try {
      var rpcParams = {
        p_inn_id: gpResolveOperationalInnId(currentEstablishmentData, estId),
        p_unit_id: (filters && filters.unitId) ? filters.unitId : null,
        p_status: (filters && filters.status) ? filters.status : null
      };

      var res = await client.rpc('bdc2027_partner_list_unit_blocks', rpcParams);

      if (loadingEl) loadingEl.hidden = true;

      if (res.error || !res.data || res.data.success !== true) {
        console.warn('Erro ao consultar bloqueios:', res.error || (res.data && res.data.message));
        if (errorEl) {
          errorEl.hidden = false;
          if (errorMsgEl) errorMsgEl.textContent = (res.error && res.error.message) || 'Falha ao consultar bloqueios.';
        }
        return;
      }

      var blocks = Array.isArray(res.data.blocks) ? res.data.blocks : [];
      currentBlocksData = blocks;

      // Popula selects de unidades com canonical_unit_id
      if (Array.isArray(currentUnitsData) && currentUnitsData.length > 0) {
        var optionsHtml = gpBuildUnitSelectOptionsHtml(currentUnitsData);

        if (unitFilterSelect && (!unitFilterSelect.dataset.populated || unitFilterSelect.options.length <= 1)) {
          var curVal = unitFilterSelect.value;
          unitFilterSelect.innerHTML = '<option value="">Todas as Unidades</option>' + optionsHtml;
          unitFilterSelect.value = curVal;
          unitFilterSelect.dataset.populated = 'true';
        }

        if (blockModalUnitSelect) {
          var curMVal = blockModalUnitSelect.value;
          blockModalUnitSelect.innerHTML = '<option value="">Selecione a unidade...</option>' + gpBuildUnitSelectOptionsHtml(currentUnitsData, true);
          blockModalUnitSelect.value = curMVal;
          blockModalUnitSelect.dataset.populated = 'true';
        }
      }

      // Atualiza métricas de bloqueios
      var totalCount = blocks.length;
      var activeCount = blocks.filter(function (b) { return b.status === 'active'; }).length;
      var releasedCount = blocks.filter(function (b) { return b.status === 'released'; }).length;

      if (totalEl) totalEl.textContent = totalCount;
      if (activeEl) activeEl.textContent = activeCount;
      if (releasedEl) releasedEl.textContent = releasedCount;

      // Filtros adicionais de data no cliente se fornecidos
      var filtered = blocks.slice();
      if (filters && filters.startDate) {
        filtered = filtered.filter(function (b) { return b.end_date >= filters.startDate; });
      }
      if (filters && filters.endDate) {
        filtered = filtered.filter(function (b) { return b.start_date <= filters.endDate; });
      }

      renderUnitBlocksList(filtered);
    } catch (err) {
      console.warn('Exceção ao listar bloqueios:', err);
      if (loadingEl) loadingEl.hidden = true;
      if (errorEl) {
        errorEl.hidden = false;
        if (errorMsgEl) errorMsgEl.textContent = err.message || 'Erro inesperado ao consultar bloqueios.';
      }
    }
  }

  function renderUnitBlocksList(blocks) {
    var emptyEl = document.getElementById('blocks-empty');
    var listEl = document.getElementById('blocks-list');
    if (!emptyEl || !listEl) return;

    if (!blocks || !blocks.length) {
      emptyEl.hidden = false;
      listEl.hidden = true;
      return;
    }

    emptyEl.hidden = true;
    listEl.hidden = false;

    listEl.innerHTML = blocks.map(function (b) {
      var isActive = b.status === 'active';
      var statusBadge = isActive
        ? '<span class="gp-status-text gp-status--suspended">Bloqueado</span>'
        : '<span class="gp-status-text gp-status--approved">Liberado</span>';

      var periodStr = formatReservaDate(b.start_date) + ' a ' + formatReservaDate(b.end_date);
      var unitLabel = b.unit_label || 'Quarto';
      var reasonStr = b.reason || 'Manutenção';
      var notesStr = b.notes ? '<div style="margin-top:0.25rem;color:#94A3B8;font-size:0.83rem;"><em>Obs: ' + b.notes + '</em></div>' : '';
      var creatorStr = b.created_by_label ? ' • Criado por: ' + b.created_by_label : '';
      var createdDateStr = b.created_at ? ' em ' + formatReservaDate(b.created_at.split('T')[0]) : '';

      var releaseInfo = '';
      if (!isActive && b.released_at) {
        releaseInfo =
          '<div style="margin-top:0.35rem;font-size:0.8rem;color:#34D399;">' +
            'Liberado em ' + formatReservaDate(b.released_at.split('T')[0]) +
            (b.released_by_label ? ' por ' + b.released_by_label : '') +
            (b.release_notes ? ' (' + b.release_notes + ')' : '') +
          '</div>';
      }

      var actionBtn = '';
      if (isActive) {
        actionBtn =
          '<button type="button" class="gp-btn gp-btn-primary btn-action-release-block" data-block-id="' + b.block_id + '">' +
            'Liberar bloqueio' +
          '</button>';
      }

      return (
        '<div class="gp-block-card ' + (isActive ? '' : 'is-released') + '">' +
          '<div class="gp-block-card-header">' +
            '<div>' +
              '<div style="font-weight:700;font-size:1rem;color:#F8FAFC;">' +
                gpEscapeHtml(unitLabel) +
              '</div>' +
              '<div style="font-size:0.82rem;color:#94A3B8;margin-top:0.2rem;">' +
                'Motivo: <strong style="color:#F59E0B;">' + reasonStr + '</strong>' +
                creatorStr + createdDateStr +
              '</div>' +
              notesStr +
              releaseInfo +
            '</div>' +
            '<div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">' +
              statusBadge +
            '</div>' +
          '</div>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;border-top:1px solid rgba(255,255,255,0.06);padding-top:0.65rem;">' +
            '<div style="font-size:0.85rem;color:#E2E8F0;">' +
              '<strong>Período:</strong> ' + periodStr +
            '</div>' +
            '<div>' +
              actionBtn +
            '</div>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function openCreateBlockModal(preselectedUnitId) {
    setupModalDismissals();
    var modal = document.getElementById('modal-create-block');
    if (!modal) return;

    var unitSelect = document.getElementById('block-unit-select');
    var startDateInput = document.getElementById('block-start-date');
    var endDateInput = document.getElementById('block-end-date');
    var reasonSelect = document.getElementById('block-reason-select');
    var notesInput = document.getElementById('block-notes-input');
    var fbBox = document.getElementById('create-block-feedback-box');
    var execBtn = document.getElementById('btn-confirm-create-block-exec');

    if (fbBox) fbBox.hidden = true;
    if (notesInput) notesInput.value = '';
    if (reasonSelect) reasonSelect.selectedIndex = 0;
    if (execBtn) {
      execBtn.disabled = false;
      execBtn.textContent = 'Confirmar bloqueio';
    }

    var today = gpLocalTodayIso();
    if (startDateInput && !startDateInput.value) startDateInput.value = today;
    if (endDateInput && !endDateInput.value) endDateInput.value = today;

    if (unitSelect && preselectedUnitId) {
      unitSelect.value = preselectedUnitId;
    }
    modal.hidden = false;
  }

  async function executeCreateBlockOperation() {
    var client = currentClient || (global.GPAuth && global.GPAuth.getClient());
    if (!client || !currentEstId) {
      alert('Sessão ou estabelecimento não inicializado.');
      return;
    }

    var unitSelect = document.getElementById('block-unit-select');
    var startDateInput = document.getElementById('block-start-date');
    var endDateInput = document.getElementById('block-end-date');
    var reasonSelect = document.getElementById('block-reason-select');
    var notesInput = document.getElementById('block-notes-input');
    var fbBox = document.getElementById('create-block-feedback-box');
    var execBtn = document.getElementById('btn-confirm-create-block-exec');

    var unitId = unitSelect ? unitSelect.value : '';
    var startDate = startDateInput ? startDateInput.value : '';
    var endDate = endDateInput ? endDateInput.value : '';
    var reason = reasonSelect ? reasonSelect.value : '';
    var notes = notesInput ? notesInput.value.trim() : '';

    if (!unitId || !startDate || !endDate || !reason) {
      if (fbBox) {
        fbBox.hidden = false;
        fbBox.textContent = 'Por favor, preencha todos os campos obrigatórios (Unidade, Datas e Motivo).';
      }
      return;
    }

    if (endDate < startDate) {
      if (fbBox) {
        fbBox.hidden = false;
        fbBox.textContent = 'A data de término não pode ser anterior à data de início.';
      }
      return;
    }

    if (execBtn) {
      execBtn.disabled = true;
      execBtn.textContent = 'Bloqueando...';
    }

    try {
      var res = await client.rpc('bdc2027_partner_create_unit_block', {
        p_inn_id: gpResolveOperationalInnId(currentEstablishmentData, currentEstId),
        p_unit_id: unitId,
        p_start_date: startDate,
        p_end_date: endDate,
        p_reason: reason,
        p_notes: notes || null
      });

      if (res.error) {
        throw res.error;
      }

      if (!res.data || res.data.success !== true) {
        throw new Error((res.data && res.data.message) ? res.data.message : 'Falha na confirmação de bloqueio pelo servidor.');
      }

      var modal = document.getElementById('modal-create-block');
      if (modal) modal.hidden = true;

      gpShowToast('Quarto bloqueado.', 'success');

      // Atualiza bloqueios e dados gerais
      refreshOpenSummary();
      await loadUnitBlocks(client, currentEstId);
      await loadEstablishmentReservations(client, currentEstId);
    } catch (err) {
      console.warn('Erro ao criar bloqueio:', err);
      if (fbBox) {
        fbBox.hidden = false;
        fbBox.textContent = err.message || 'Falha ao registrar bloqueio no servidor.';
      }
      if (execBtn) {
        execBtn.disabled = false;
        execBtn.textContent = 'Confirmar bloqueio';
      }
    }
  }

  function openReleaseBlockModal(blockId) {
    setupModalDismissals();
    var modal = document.getElementById('modal-release-block');
    if (!modal) return;

    var block = Array.isArray(currentBlocksData) ? currentBlocksData.find(function (b) { return b.block_id === blockId; }) : null;
    pendingBlockActionData = { blockId: blockId, block: block };

    var unitPreview = document.getElementById('release-block-unit-preview');
    var datesPreview = document.getElementById('release-block-dates-preview');
    var reasonPreview = document.getElementById('release-block-reason-preview');
    var notesInput = document.getElementById('release-block-notes-input');
    var fbBox = document.getElementById('release-block-feedback-box');
    var execBtn = document.getElementById('btn-confirm-release-block-exec');

    if (unitPreview) unitPreview.textContent = (block && block.unit_label) || 'Quarto';
    if (datesPreview) datesPreview.textContent = block ? (formatReservaDate(block.start_date) + ' a ' + formatReservaDate(block.end_date)) : '—';
    if (reasonPreview) reasonPreview.textContent = (block && block.reason) || 'Manutenção';
    if (notesInput) notesInput.value = '';
    if (fbBox) fbBox.hidden = true;
    if (execBtn) {
      execBtn.disabled = false;
      execBtn.textContent = 'Confirmar liberação';
    }
    modal.hidden = false;
  }

  async function executeReleaseBlockOperation() {
    if (!pendingBlockActionData || !pendingBlockActionData.blockId) return;
    var client = currentClient || (global.GPAuth && global.GPAuth.getClient());
    if (!client || !currentEstId) {
      alert('Sessão ou estabelecimento não inicializado.');
      return;
    }

    var notesInput = document.getElementById('release-block-notes-input');
    var fbBox = document.getElementById('release-block-feedback-box');
    var execBtn = document.getElementById('btn-confirm-release-block-exec');
    var notes = notesInput ? notesInput.value.trim() : '';

    if (execBtn) {
      execBtn.disabled = true;
      execBtn.textContent = 'Liberando...';
    }

    try {
      var res = await client.rpc('bdc2027_partner_release_unit_block', {
        p_inn_id: gpResolveOperationalInnId(currentEstablishmentData, currentEstId),
        p_block_id: pendingBlockActionData.blockId,
        p_notes: notes || null
      });

      if (res.error) {
        throw res.error;
      }

      if (!res.data || res.data.success !== true) {
        throw new Error((res.data && res.data.message) ? res.data.message : 'Falha na confirmação de liberação pelo servidor.');
      }

      var modal = document.getElementById('modal-release-block');
      if (modal) modal.hidden = true;

      // Se modal de detalhes da unidade estiver aberto, fecha também
      var uModal = document.getElementById('modal-unit-details');
      if (uModal) uModal.hidden = true;

      gpShowToast('Bloqueio liberado.', 'success');

      // Atualiza bloqueios e dados gerais
      refreshOpenSummary();
      await loadUnitBlocks(client, currentEstId);
      await loadEstablishmentReservations(client, currentEstId);
    } catch (err) {
      console.warn('Erro ao liberar bloqueio:', err);
      if (fbBox) {
        fbBox.hidden = false;
        fbBox.textContent = err.message || 'Falha ao liberar bloqueio no servidor.';
      }
      if (execBtn) {
        execBtn.disabled = false;
        execBtn.textContent = 'Confirmar liberação';
      }
    }
  }

  // ============================================================
  // OS 84639 (FASE 3C) — GESTÃO DE TROCAS DE ACOMODAÇÃO
  // ============================================================
  async function loadRoomExchanges(client, estId, filters) {
    var loadingEl = document.getElementById('exchanges-loading');
    var errorEl = document.getElementById('exchanges-error');
    var errorMsgEl = document.getElementById('exchanges-error-msg');
    var emptyEl = document.getElementById('exchanges-empty');
    var listEl = document.getElementById('exchanges-list');

    var totalEl = document.getElementById('exchange-summary-total');
    var pendingEl = document.getElementById('exchange-summary-pending');
    var approvedEl = document.getElementById('exchange-summary-approved');
    var executedEl = document.getElementById('exchange-summary-executed');

    if (loadingEl) loadingEl.hidden = false;
    if (errorEl) errorEl.hidden = true;
    if (emptyEl) emptyEl.hidden = true;
    if (listEl) listEl.hidden = true;

    try {
      var rpcParams = {
        p_inn_id: gpResolveOperationalInnId(currentEstablishmentData, estId),
        p_reservation_id: (filters && filters.reservationId) ? filters.reservationId : null,
        p_state: (filters && filters.state) ? filters.state : null
      };

      var res = await client.rpc('bdc2027_partner_list_room_exchanges', rpcParams);

      if (loadingEl) loadingEl.hidden = true;

      if (res.error || !res.data || res.data.success !== true) {
        console.warn('Erro ao consultar trocas:', res.error || (res.data && res.data.message));
        if (errorEl) {
          errorEl.hidden = false;
          if (errorMsgEl) errorMsgEl.textContent = (res.error && res.error.message) || 'Falha ao consultar solicitações de troca.';
        }
        return;
      }

      var exchanges = Array.isArray(res.data.exchanges) ? res.data.exchanges : [];
      currentExchangesData = exchanges;

      // Métricas
      var totalCount = exchanges.length;
      var pendingCount = exchanges.filter(function (e) { return e.state === 'pending'; }).length;
      var approvedCount = exchanges.filter(function (e) { return e.state === 'approved'; }).length;
      var executedCount = exchanges.filter(function (e) { return e.state === 'executed'; }).length;

      if (totalEl) totalEl.textContent = totalCount;
      if (pendingEl) pendingEl.textContent = pendingCount;
      if (approvedEl) approvedEl.textContent = approvedCount;
      if (executedEl) executedEl.textContent = executedCount;

      // Filtro de busca textual no cliente
      var filtered = exchanges.slice();
      if (filters && filters.searchTerm) {
        var term = filters.searchTerm.toLowerCase().trim();
        filtered = filtered.filter(function (e) {
          var origin = (e.from_unit_label || '').toLowerCase();
          var target = (e.to_unit_label || '').toLowerCase();
          var reason = (e.reason || '').toLowerCase();
          var reqNotes = (e.request_notes || '').toLowerCase();
          var reqBy = (e.requested_by_label || '').toLowerCase();
          var resId = (e.reservation_id || '').toLowerCase();
          var guest = (resolveReservationGuestLabel(e.reservation_id) || '').toLowerCase();
          return origin.includes(term) || target.includes(term) || reason.includes(term) || reqNotes.includes(term) || reqBy.includes(term) || resId.includes(term) || guest.includes(term);
        });
      }

      renderRoomExchangesList(filtered);
    } catch (err) {
      console.warn('Exceção ao listar trocas:', err);
      if (loadingEl) loadingEl.hidden = true;
      if (errorEl) {
        errorEl.hidden = false;
        if (errorMsgEl) errorMsgEl.textContent = err.message || 'Erro inesperado ao consultar trocas.';
      }
    }
  }

  function resolveReservationGuestLabel(resId) {
    if (resId && Array.isArray(currentReservationsData)) {
      var r = currentReservationsData.find(function (item) { return item.id === resId; });
      if (r && Array.isArray(r.guests) && r.guests.length > 0) {
        var names = r.guests.map(function (g) { return g.name || ''; }).filter(Boolean).join(', ');
        if (names) return names;
      }
    }
    return '';
  }

  function formatDateTime(ts) {
    if (!ts) return '';
    try {
      var parts = String(ts).split('T');
      var d = formatReservaDate(parts[0]);
      var t = parts[1] ? parts[1].substring(0, 5) : '';
      return t ? (d + ' às ' + t) : d;
    } catch (e) {
      return String(ts);
    }
  }

  function renderRoomExchangesList(exchanges) {
    var emptyEl = document.getElementById('exchanges-empty');
    var listEl = document.getElementById('exchanges-list');
    if (!emptyEl || !listEl) return;

    if (!exchanges || !exchanges.length) {
      emptyEl.hidden = false;
      listEl.hidden = true;
      return;
    }

    emptyEl.hidden = true;
    listEl.hidden = false;

    listEl.innerHTML = exchanges.map(function (ex) {
      var stateBadges = {
        pending: '<span class="gp-status-text gp-status--pending">Pendente</span>',
        approved: '<span class="gp-status-text gp-status--review">Aprovada</span>',
        executed: '<span class="gp-status-text gp-status--approved">Executada</span>',
        rejected: '<span class="gp-status-text gp-status--rejected">Recusada</span>',
        cancelled: '<span class="gp-status-text gp-status--suspended">Cancelada</span>'
      };

      var stBadge = stateBadges[ex.state] || ('<span class="gp-status-text gp-status--pending">' + gpEscapeHtml(ex.state || 'Pendente') + '</span>');
      var fromLabel = ex.from_unit_label || 'Quarto Atual';
      var toLabel = ex.to_unit_label || 'Quarto Destino';
      var guestLabel = resolveReservationGuestLabel(ex.reservation_id);
      var reasonStr = ex.reason || 'Necessidade operacional';

      // Histórico do ciclo da operação (solicitação, decisão, cancelamento, execução)
      var historyItems = [];

      // 1. Etapa de Solicitação
      var requestDateStr = formatDateTime(ex.requested_at);
      var requesterStr = ex.requested_by_label ? (' por ' + ex.requested_by_label) : '';
      var requestNotesHtml = ex.request_notes
        ? '<div style="margin-top:0.25rem;color:#CBD5E1;font-size:0.82rem;"><em>Obs: ' + ex.request_notes + '</em></div>'
        : '';

      historyItems.push(
        '<div class="gp-exchange-history-step">' +
          '<div style="display:flex;align-items:center;gap:0.4rem;font-weight:600;color:#F8FAFC;">' +
            '<span>Solicitação</span>' +
          '</div>' +
          '<div style="font-size:0.8rem;color:#94A3B8;margin-top:0.15rem;">' +
            'Registrada' + (requestDateStr ? ' em ' + requestDateStr : '') + requesterStr +
          '</div>' +
          requestNotesHtml +
        '</div>'
      );

      // 2. Etapa de Decisão (Aprovação ou Recusa)
      if (ex.decided_at || ex.decided_by_label || ex.decision_notes || ex.state === 'approved' || ex.state === 'rejected' || ex.state === 'executed') {
        var isApproved = (ex.state === 'approved' || ex.state === 'executed');
        var isRejected = (ex.state === 'rejected');
        var decideTitle = isApproved ? 'Aprovada' : (isRejected ? 'Recusada' : 'Decisão');
        var decideColor = isApproved ? '#38BDF8' : (isRejected ? '#F87171' : '#E2E8F0');
        var decideDateStr = formatDateTime(ex.decided_at);
        var deciderStr = ex.decided_by_label ? (' por ' + ex.decided_by_label) : '';
        var decisionNotesHtml = ex.decision_notes
          ? '<div style="margin-top:0.25rem;color:#CBD5E1;font-size:0.82rem;"><em>Parecer: ' + ex.decision_notes + '</em></div>'
          : '';

        historyItems.push(
          '<div class="gp-exchange-history-step" style="border-top:1px solid rgba(255,255,255,0.06);padding-top:0.5rem;margin-top:0.5rem;">' +
            '<div style="display:flex;align-items:center;gap:0.4rem;font-weight:600;color:' + decideColor + ';">' +
              '<span>' + decideTitle + '</span>' +
            '</div>' +
            '<div style="font-size:0.8rem;color:#94A3B8;margin-top:0.15rem;">' +
              (decideDateStr ? ('Decidido em ' + decideDateStr + deciderStr) : (deciderStr ? ('Decidido' + deciderStr) : 'Decisão registrada')) +
            '</div>' +
            decisionNotesHtml +
          '</div>'
        );
      }

      // 3. Etapa de Cancelamento (quando houver)
      if (ex.cancelled_at || ex.cancelled_by_label || ex.cancel_notes || ex.state === 'cancelled') {
        var cancelDateStr = formatDateTime(ex.cancelled_at);
        var cancellerStr = ex.cancelled_by_label ? (' por ' + ex.cancelled_by_label) : '';
        var cancelNotesHtml = ex.cancel_notes
          ? '<div style="margin-top:0.25rem;color:#CBD5E1;font-size:0.82rem;"><em>Motivo: ' + ex.cancel_notes + '</em></div>'
          : '';

        historyItems.push(
          '<div class="gp-exchange-history-step" style="border-top:1px solid rgba(255,255,255,0.06);padding-top:0.5rem;margin-top:0.5rem;">' +
            '<div style="display:flex;align-items:center;gap:0.4rem;font-weight:600;color:#FCA5A5;">' +
              '<span>Cancelada</span>' +
            '</div>' +
            '<div style="font-size:0.8rem;color:#94A3B8;margin-top:0.15rem;">' +
              (cancelDateStr ? ('Cancelado em ' + cancelDateStr + cancellerStr) : (cancellerStr ? ('Cancelado' + cancellerStr) : 'Cancelamento registrado')) +
            '</div>' +
            cancelNotesHtml +
          '</div>'
        );
      }

      // 4. Etapa de Execução (quando houver)
      if (ex.executed_at || ex.executed_by_label || ex.execution_notes || ex.state === 'executed') {
        var execDateStr = formatDateTime(ex.executed_at);
        var executorStr = ex.executed_by_label ? (' por ' + ex.executed_by_label) : '';
        var execNotesHtml = ex.execution_notes
          ? '<div style="margin-top:0.25rem;color:#CBD5E1;font-size:0.82rem;"><em>Obs: ' + ex.execution_notes + '</em></div>'
          : '';

        historyItems.push(
          '<div class="gp-exchange-history-step" style="border-top:1px solid rgba(255,255,255,0.06);padding-top:0.5rem;margin-top:0.5rem;">' +
            '<div style="display:flex;align-items:center;gap:0.4rem;font-weight:600;color:#34D399;">' +
              '<span>Troca executada</span>' +
            '</div>' +
            '<div style="font-size:0.8rem;color:#94A3B8;margin-top:0.15rem;">' +
              (execDateStr ? ('Executada em ' + execDateStr + executorStr) : (executorStr ? ('Efetivado' + executorStr) : 'Executada')) +
            '</div>' +
            execNotesHtml +
          '</div>'
        );
      }

      // Ações contextuais de acordo com o estado
      var actionButtons = '';
      if (ex.state === 'pending') {
        actionButtons =
          '<button type="button" class="gp-btn gp-btn-primary btn-action-approve-exchange" data-exchange-id="' + ex.exchange_id + '">Aprovar</button>' +
          '<button type="button" class="gp-btn gp-btn-secondary gp-btn-danger-outline btn-action-reject-exchange" data-exchange-id="' + ex.exchange_id + '">Recusar</button>' +
          '<button type="button" class="gp-btn gp-btn-ghost btn-action-cancel-exchange" data-exchange-id="' + ex.exchange_id + '">Cancelar</button>';
      } else if (ex.state === 'approved') {
        actionButtons =
          '<button type="button" class="gp-btn gp-btn-primary btn-action-execute-exchange" data-exchange-id="' + ex.exchange_id + '">Executar troca</button>' +
          '<button type="button" class="gp-btn gp-btn-ghost btn-action-cancel-exchange" data-exchange-id="' + ex.exchange_id + '">Cancelar solicitação</button>';
      } else if (ex.state === 'executed') {
        var execDateBadge = ex.executed_at ? formatDateTime(ex.executed_at) : '';
        actionButtons = '<span class="gp-status-text gp-status--approved">Troca concluída' + (execDateBadge ? ' em ' + execDateBadge : '') + '</span>';
      } else if (ex.state === 'rejected') {
        actionButtons = '<span class="gp-status-text gp-status--rejected">Recusada</span>';
      } else if (ex.state === 'cancelled') {
        actionButtons = '<span class="gp-status-text gp-status--archived">Cancelada</span>';
      }

      return (
        '<div class="gp-exchange-card">' +
          '<div class="gp-exchange-card-header">' +
            '<div>' +
              '<div class="gp-exchange-route">' +
                '<span>' + gpEscapeHtml(fromLabel) + '</span>' +
                '<span class="gp-exchange-route-arrow" aria-hidden="true">→</span>' +
                '<span>' + gpEscapeHtml(toLabel) + '</span>' +
              '</div>' +
              (guestLabel ? '<div class="gp-exchange-guest">Hóspede: <strong>' + gpEscapeHtml(guestLabel) + '</strong></div>' : '') +
            '</div>' +
            '<div>' +
              stBadge +
            '</div>' +
          '</div>' +
          '<div class="gp-exchange-reason">' +
            '<div><strong>Motivo:</strong> ' + reasonStr + '</div>' +
          '</div>' +
          '<div class="gp-exchange-history-timeline">' +
            '<div class="gp-exchange-history-title">' +
              'Histórico' +
            '</div>' +
            historyItems.join('') +
          '</div>' +
          '<div class="gp-exchange-actions">' +
            actionButtons +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function openRequestExchangeModal(preselectedResId) {
    setupModalDismissals();
    var modal = document.getElementById('modal-request-exchange');
    if (!modal) return;

    var resSelect = document.getElementById('exchange-reservation-select');
    var originBox = document.getElementById('exchange-origin-preview-box');
    var originGuest = document.getElementById('exchange-origin-guest');
    var originUnit = document.getElementById('exchange-origin-unit');
    var originDates = document.getElementById('exchange-origin-dates');
    var targetSelect = document.getElementById('exchange-target-unit-select');
    var reasonSelect = document.getElementById('exchange-reason-select');
    var notesInput = document.getElementById('exchange-notes-input');
    var fbBox = document.getElementById('request-exchange-feedback-box');
    var execBtn = document.getElementById('btn-confirm-request-exchange-exec');

    if (fbBox) fbBox.hidden = true;
    if (notesInput) notesInput.value = '';
    if (reasonSelect) reasonSelect.selectedIndex = 0;
    if (execBtn) {
      execBtn.disabled = false;
      execBtn.textContent = 'Enviar solicitação';
    }

    var eligibleReservations = Array.isArray(currentReservationsData)
      ? currentReservationsData.filter(function (r) {
          return r.status === 'confirmed' || r.status === 'pending' || r.operational_state === 'checked_in';
        })
      : [];

    if (resSelect) {
      resSelect.innerHTML = '<option value="">Selecione a reserva...</option>' +
        eligibleReservations.map(function (r) {
          var g = Array.isArray(r.guests) && r.guests.length > 0 ? r.guests.map(function (x) { return x.name; }).join(', ') : 'Hóspede';
          var u = r.unit_label || r.unit_code || 'Quarto';
          return '<option value="' + r.id + '">' + g + ' — ' + u + '</option>';
        }).join('');

      if (preselectedResId) {
        resSelect.value = preselectedResId;
      }
    }

    function updateTargetUnits(resId) {
      var r = eligibleReservations.find(function (x) { return x.id === resId; });
      if (!r) {
        if (originBox) originBox.hidden = true;
        if (targetSelect) targetSelect.innerHTML = '<option value="">Selecione a reserva primeiro...</option>';
        return;
      }

      var gNames = Array.isArray(r.guests) && r.guests.length > 0 ? r.guests.map(function (x) { return x.name; }).join(', ') : 'Participante';
      var uLbl = r.unit_label || r.unit_code || 'Quarto';
      var dStr = formatReservaDate(r.check_in_date) + ' a ' + formatReservaDate(r.check_out_date);

      if (originGuest) originGuest.textContent = gNames;
      if (originUnit) originUnit.textContent = uLbl;
      if (originDates) originDates.textContent = dStr;
      if (originBox) originBox.hidden = false;

      var originUnitId = r.canonical_unit_id || r.unit_id;
      var targetUnits = Array.isArray(currentUnitsData)
        ? currentUnitsData.filter(function (u) { return u.canonical_unit_id !== originUnitId; })
        : [];

      if (targetSelect) {
        targetSelect.innerHTML = '<option value="">Selecione a unidade de destino...</option>' +
          targetUnits.map(function (u) {
            var label = (u.unit_label || u.unit_code || 'Quarto') + ' (' + (u.room_name || 'Acomodação') + ' - Cap: ' + (u.capacity || 2) + ')';
            return '<option value="' + u.canonical_unit_id + '">' + label + '</option>';
          }).join('');
      }
    }

    if (resSelect && !resSelect.dataset.bound) {
      resSelect.dataset.bound = 'true';
      resSelect.addEventListener('change', function () {
        updateTargetUnits(resSelect.value);
      });
    }

    if (resSelect && resSelect.value) {
      updateTargetUnits(resSelect.value);
    }
    modal.hidden = false;
  }

  async function executeRequestExchangeOperation() {
    var client = currentClient || (global.GPAuth && global.GPAuth.getClient());
    if (!client || !currentEstId) {
      alert('Sessão ou estabelecimento não inicializado.');
      return;
    }

    var resSelect = document.getElementById('exchange-reservation-select');
    var targetSelect = document.getElementById('exchange-target-unit-select');
    var reasonSelect = document.getElementById('exchange-reason-select');
    var notesInput = document.getElementById('exchange-notes-input');
    var fbBox = document.getElementById('request-exchange-feedback-box');
    var execBtn = document.getElementById('btn-confirm-request-exchange-exec');

    var resId = resSelect ? resSelect.value : '';
    var targetUnitId = targetSelect ? targetSelect.value : '';
    var reason = reasonSelect ? reasonSelect.value : '';
    var notes = notesInput ? notesInput.value.trim() : '';

    if (!resId || !targetUnitId || !reason) {
      if (fbBox) {
        fbBox.hidden = false;
        fbBox.textContent = 'Por favor, selecione a reserva, a unidade de destino e o motivo da troca.';
      }
      return;
    }

    if (execBtn) {
      execBtn.disabled = true;
      execBtn.textContent = 'Enviando...';
    }

    try {
      var res = await client.rpc('bdc2027_partner_request_room_exchange', {
        p_inn_id: currentEstId,
        p_reservation_id: resId,
        p_target_unit_id: targetUnitId,
        p_reason: reason,
        p_notes: notes || null
      });

      if (res.error) {
        throw res.error;
      }

      if (!res.data || res.data.success !== true) {
        throw new Error((res.data && res.data.message) ? res.data.message : 'Falha ao registrar solicitação de troca.');
      }

      var modal = document.getElementById('modal-request-exchange');
      if (modal) modal.hidden = true;

      gpShowToast('Solicitação enviada.', 'success');

      // Atualiza lista de trocas
      refreshOpenSummary();
      await loadRoomExchanges(client, currentEstId);
    } catch (err) {
      console.warn('Erro ao solicitar troca:', err);
      if (fbBox) {
        fbBox.hidden = false;
        fbBox.textContent = err.message || 'Falha ao solicitar troca no servidor.';
      }
      if (execBtn) {
        execBtn.disabled = false;
        execBtn.textContent = 'Enviar solicitação';
      }
    }
  }

  function openDecideExchangeModal(exchangeId, decision) {
    setupModalDismissals();
    var modal = document.getElementById('modal-decide-exchange');
    if (!modal) return;

    var ex = Array.isArray(currentExchangesData) ? currentExchangesData.find(function (x) { return x.exchange_id === exchangeId; }) : null;
    pendingExchangeActionData = { exchangeId: exchangeId, decision: decision, item: ex };

    var eyebrowEl = document.getElementById('decide-exchange-eyebrow');
    var titleEl = document.getElementById('decide-exchange-modal-title');
    var descEl = document.getElementById('decide-exchange-desc');
    var routePreview = document.getElementById('decide-exchange-route-preview');
    var guestPreview = document.getElementById('decide-exchange-guest-preview');
    var reasonPreview = document.getElementById('decide-exchange-reason-preview');
    var notesInput = document.getElementById('decide-exchange-notes-input');
    var fbBox = document.getElementById('decide-exchange-feedback-box');
    var execBtn = document.getElementById('btn-confirm-decide-exchange-exec');

    var isApproved = decision === 'approved';
    if (eyebrowEl) eyebrowEl.textContent = 'Troca';
    if (titleEl) {
      titleEl.textContent = isApproved ? 'Aprovar solicitação' : 'Recusar solicitação';
    }
    if (descEl) {
      descEl.textContent = isApproved
        ? 'Aprovar não executa a troca.'
        : 'A reserva fica no quarto atual.';
    }

    if (routePreview) routePreview.textContent = (ex ? ex.from_unit_label : 'Origem') + ' → ' + (ex ? ex.to_unit_label : 'Destino');
    if (guestPreview) guestPreview.textContent = resolveReservationGuestLabel(ex && ex.reservation_id);
    if (reasonPreview) reasonPreview.textContent = (ex && ex.reason) || 'Motivo operacional';
    if (notesInput) notesInput.value = '';
    if (fbBox) fbBox.hidden = true;

    if (execBtn) {
      execBtn.disabled = false;
      execBtn.textContent = isApproved ? 'Confirmar aprovação' : 'Confirmar recusa';
      execBtn.classList.toggle('gp-btn-danger', !isApproved);
    }
    modal.hidden = false;
  }

  async function executeDecideExchangeOperation() {
    if (!pendingExchangeActionData || !pendingExchangeActionData.exchangeId) return;
    var client = currentClient || (global.GPAuth && global.GPAuth.getClient());
    if (!client || !currentEstId) {
      alert('Sessão ou estabelecimento não inicializado.');
      return;
    }

    var notesInput = document.getElementById('decide-exchange-notes-input');
    var fbBox = document.getElementById('decide-exchange-feedback-box');
    var execBtn = document.getElementById('btn-confirm-decide-exchange-exec');
    var notes = notesInput ? notesInput.value.trim() : '';

    if (execBtn) {
      execBtn.disabled = true;
      execBtn.textContent = 'Salvando...';
    }

    try {
      var res = await client.rpc('bdc2027_partner_decide_room_exchange', {
        p_inn_id: currentEstId,
        p_exchange_id: pendingExchangeActionData.exchangeId,
        p_decision: pendingExchangeActionData.decision,
        p_notes: notes || null
      });

      if (res.error) {
        throw res.error;
      }

      if (!res.data || res.data.success !== true) {
        throw new Error((res.data && res.data.message) ? res.data.message : 'Falha na confirmação da decisão pelo servidor.');
      }

      var modal = document.getElementById('modal-decide-exchange');
      if (modal) modal.hidden = true;

      var decStr = pendingExchangeActionData.decision === 'approved' ? 'aprovada' : 'recusada';
      gpShowToast('Solicitação ' + decStr + '.', 'success');

      // Atualiza lista de trocas
      refreshOpenSummary();
      await loadRoomExchanges(client, currentEstId);
    } catch (err) {
      console.warn('Erro ao decidir troca:', err);
      if (fbBox) {
        fbBox.hidden = false;
        fbBox.textContent = err.message || 'Falha ao registrar decisão no servidor.';
      }
      if (execBtn) {
        execBtn.disabled = false;
        execBtn.textContent = 'Confirmar decisão';
      }
    }
  }

  function openExecuteExchangeModal(exchangeId) {
    setupModalDismissals();
    var modal = document.getElementById('modal-execute-exchange');
    if (!modal) return;

    var ex = Array.isArray(currentExchangesData) ? currentExchangesData.find(function (x) { return x.exchange_id === exchangeId; }) : null;
    pendingExchangeActionData = { exchangeId: exchangeId, item: ex };

    var routePreview = document.getElementById('execute-exchange-route-preview');
    var guestPreview = document.getElementById('execute-exchange-guest-preview');
    var datesPreview = document.getElementById('execute-exchange-dates-preview');
    var notesInput = document.getElementById('execute-exchange-notes-input');
    var fbBox = document.getElementById('execute-exchange-feedback-box');
    var execBtn = document.getElementById('btn-confirm-execute-exchange-exec');

    if (routePreview) routePreview.textContent = (ex ? ex.from_unit_label : 'Origem') + ' → ' + (ex ? ex.to_unit_label : 'Destino');
    if (guestPreview) guestPreview.textContent = resolveReservationGuestLabel(ex && ex.reservation_id);
    if (datesPreview) datesPreview.textContent = ex && ex.requested_at ? ('Solicitado em ' + formatDateTime(ex.requested_at)) : 'Período oficial do evento';
    if (notesInput) notesInput.value = '';
    if (fbBox) fbBox.hidden = true;

    if (execBtn) {
      execBtn.disabled = false;
      execBtn.textContent = 'Confirmar e executar';
    }
    modal.hidden = false;
  }

  async function executeAtomicExchangeOperation() {
    if (!pendingExchangeActionData || !pendingExchangeActionData.exchangeId) return;
    var client = currentClient || (global.GPAuth && global.GPAuth.getClient());
    if (!client || !currentEstId) {
      alert('Sessão ou estabelecimento não inicializado.');
      return;
    }

    var notesInput = document.getElementById('execute-exchange-notes-input');
    var fbBox = document.getElementById('execute-exchange-feedback-box');
    var execBtn = document.getElementById('btn-confirm-execute-exchange-exec');
    var notes = notesInput ? notesInput.value.trim() : '';

    if (execBtn) {
      execBtn.disabled = true;
      execBtn.textContent = 'Executando troca...';
    }

    try {
      var res = await client.rpc('bdc2027_partner_execute_room_exchange', {
        p_inn_id: currentEstId,
        p_exchange_id: pendingExchangeActionData.exchangeId,
        p_notes: notes || null
      });

      if (res.error) {
        throw res.error;
      }

      if (!res.data || res.data.success !== true) {
        throw new Error((res.data && res.data.message) ? res.data.message : 'Falha na execução da troca pelo servidor.');
      }

      var modal = document.getElementById('modal-execute-exchange');
      if (modal) modal.hidden = true;

      gpShowToast('Troca executada.', 'success');

      // Recarrega trocas, reservas e mapa em tempo real
      refreshOpenSummary();
      await loadRoomExchanges(client, currentEstId);
      await loadEstablishmentReservations(client, currentEstId);
    } catch (err) {
      console.warn('Erro ao executar troca:', err);
      if (fbBox) {
        fbBox.hidden = false;
        fbBox.textContent = err.message || 'Falha ao executar troca no servidor.';
      }
      if (execBtn) {
        execBtn.disabled = false;
        execBtn.textContent = 'Confirmar e executar';
      }
    }
  }

  function openCancelExchangeModal(exchangeId) {
    setupModalDismissals();
    var modal = document.getElementById('modal-cancel-exchange');
    if (!modal) return;

    var ex = Array.isArray(currentExchangesData) ? currentExchangesData.find(function (x) { return x.exchange_id === exchangeId; }) : null;
    pendingExchangeActionData = { exchangeId: exchangeId, item: ex };

    var routePreview = document.getElementById('cancel-exchange-route-preview');
    var guestPreview = document.getElementById('cancel-exchange-guest-preview');
    var notesInput = document.getElementById('cancel-exchange-notes-input');
    var fbBox = document.getElementById('cancel-exchange-feedback-box');
    var execBtn = document.getElementById('btn-confirm-cancel-exchange-exec');

    if (routePreview) routePreview.textContent = (ex ? ex.from_unit_label : 'Origem') + ' → ' + (ex ? ex.to_unit_label : 'Destino');
    if (guestPreview) guestPreview.textContent = resolveReservationGuestLabel(ex && ex.reservation_id);
    if (notesInput) notesInput.value = '';
    if (fbBox) fbBox.hidden = true;

    if (execBtn) {
      execBtn.disabled = false;
      execBtn.textContent = 'Confirmar cancelamento';
    }
    modal.hidden = false;
  }

  async function executeCancelExchangeOperation() {
    if (!pendingExchangeActionData || !pendingExchangeActionData.exchangeId) return;
    var client = currentClient || (global.GPAuth && global.GPAuth.getClient());
    if (!client || !currentEstId) {
      alert('Sessão ou estabelecimento não inicializado.');
      return;
    }

    var notesInput = document.getElementById('cancel-exchange-notes-input');
    var fbBox = document.getElementById('cancel-exchange-feedback-box');
    var execBtn = document.getElementById('btn-confirm-cancel-exchange-exec');
    var notes = notesInput ? notesInput.value.trim() : '';

    if (execBtn) {
      execBtn.disabled = true;
      execBtn.textContent = 'Cancelando...';
    }

    try {
      var res = await client.rpc('bdc2027_partner_cancel_room_exchange', {
        p_inn_id: currentEstId,
        p_exchange_id: pendingExchangeActionData.exchangeId,
        p_notes: notes || null
      });

      if (res.error) {
        throw res.error;
      }

      if (!res.data || res.data.success !== true) {
        throw new Error((res.data && res.data.message) ? res.data.message : 'Falha ao cancelar solicitação pelo servidor.');
      }

      var modal = document.getElementById('modal-cancel-exchange');
      if (modal) modal.hidden = true;

      gpShowToast('Solicitação cancelada.', 'success');

      // Atualiza lista de trocas
      refreshOpenSummary();
      await loadRoomExchanges(client, currentEstId);
    } catch (err) {
      console.warn('Erro ao cancelar troca:', err);
      if (fbBox) {
        fbBox.hidden = false;
        fbBox.textContent = err.message || 'Falha ao cancelar solicitação no servidor.';
      }
      if (execBtn) {
        execBtn.disabled = false;
        execBtn.textContent = 'Confirmar Cancelamento';
      }
    }
  }

  function setupSubtabNavigation() {
    var subtabBtns = document.querySelectorAll('.gp-subtab-btn[data-parent-panel]');
    if (!subtabBtns.length) return;

    subtabBtns.forEach(function (btn) {
      if (btn.dataset.bound) return;
      btn.dataset.bound = 'true';
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        var subtabId = btn.getAttribute('data-subtab');
        var parentPanelId = btn.getAttribute('data-parent-panel');
        switchSubtab(parentPanelId, subtabId);
      });
    });
  }

  function switchSubtab(parentPanelId, subtabId) {
    var parentPanel = document.getElementById('panel-' + parentPanelId);
    if (!parentPanel) return;

    parentPanel.querySelectorAll('.gp-subtab-btn').forEach(function (b) {
      if (b.getAttribute('data-parent-panel') !== parentPanelId) return;
      var isCurrent = b.getAttribute('data-subtab') === subtabId;
      b.classList.toggle('active', isCurrent);
      b.setAttribute('aria-selected', isCurrent ? 'true' : 'false');
    });

    parentPanel.querySelectorAll('.gp-subpanel').forEach(function (p) {
      if (p.closest('[id^="panel-"]') !== parentPanel) return;
      var isTarget = p.id === ('subpanel-' + subtabId);
      p.classList.toggle('active', isTarget);
    });

    if (subtabId === 'bloqueios' && currentClient && currentEstId) {
      loadUnitBlocks(currentClient, currentEstId);
    } else if (subtabId === 'trocas' && currentClient && currentEstId) {
      loadRoomExchanges(currentClient, currentEstId);
    }
  }

  function setupBlockAndExchangeActions() {
    var newBlockBtn = document.getElementById('btn-open-create-block-modal');
    if (newBlockBtn && !newBlockBtn.dataset.bound) {
      newBlockBtn.dataset.bound = 'true';
      newBlockBtn.addEventListener('click', function () { openCreateBlockModal(); });
    }
    var quickNewBlockBtn = document.getElementById('btn-quick-new-block');
    if (quickNewBlockBtn && !quickNewBlockBtn.dataset.bound) {
      quickNewBlockBtn.dataset.bound = 'true';
      quickNewBlockBtn.addEventListener('click', function () { openCreateBlockModal(); });
    }

    var newExchangeBtn = document.getElementById('btn-open-request-exchange-modal');
    if (newExchangeBtn && !newExchangeBtn.dataset.bound) {
      newExchangeBtn.dataset.bound = 'true';
      newExchangeBtn.addEventListener('click', function () { openRequestExchangeModal(); });
    }
    var quickNewExchangeBtn = document.getElementById('btn-quick-new-exchange');
    if (quickNewExchangeBtn && !quickNewExchangeBtn.dataset.bound) {
      quickNewExchangeBtn.dataset.bound = 'true';
      quickNewExchangeBtn.addEventListener('click', function () { openRequestExchangeModal(); });
    }

    var confirmBlockBtn = document.getElementById('btn-confirm-create-block-exec');
    if (confirmBlockBtn && !confirmBlockBtn.dataset.bound) {
      confirmBlockBtn.dataset.bound = 'true';
      confirmBlockBtn.addEventListener('click', executeCreateBlockOperation);
    }

    var confirmReleaseBtn = document.getElementById('btn-confirm-release-block-exec');
    if (confirmReleaseBtn && !confirmReleaseBtn.dataset.bound) {
      confirmReleaseBtn.dataset.bound = 'true';
      confirmReleaseBtn.addEventListener('click', executeReleaseBlockOperation);
    }

    var confirmRequestExBtn = document.getElementById('btn-confirm-request-exchange-exec');
    if (confirmRequestExBtn && !confirmRequestExBtn.dataset.bound) {
      confirmRequestExBtn.dataset.bound = 'true';
      confirmRequestExBtn.addEventListener('click', executeRequestExchangeOperation);
    }

    var confirmDecideExBtn = document.getElementById('btn-confirm-decide-exchange-exec');
    if (confirmDecideExBtn && !confirmDecideExBtn.dataset.bound) {
      confirmDecideExBtn.dataset.bound = 'true';
      confirmDecideExBtn.addEventListener('click', executeDecideExchangeOperation);
    }

    var confirmExecExBtn = document.getElementById('btn-confirm-execute-exchange-exec');
    if (confirmExecExBtn && !confirmExecExBtn.dataset.bound) {
      confirmExecExBtn.dataset.bound = 'true';
      confirmExecExBtn.addEventListener('click', executeAtomicExchangeOperation);
    }

    var confirmCancelExBtn = document.getElementById('btn-confirm-cancel-exchange-exec');
    if (confirmCancelExBtn && !confirmCancelExBtn.dataset.bound) {
      confirmCancelExBtn.dataset.bound = 'true';
      confirmCancelExBtn.addEventListener('click', executeCancelExchangeOperation);
    }

    var filterBlockBtn = document.getElementById('btn-filter-blocks');
    if (filterBlockBtn && !filterBlockBtn.dataset.bound) {
      filterBlockBtn.dataset.bound = 'true';
      filterBlockBtn.addEventListener('click', function () {
        var u = document.getElementById('filter-block-unit');
        var s = document.getElementById('filter-block-status');
        var st = document.getElementById('filter-block-start');
        var en = document.getElementById('filter-block-end');
        var f = {
          unitId: u ? u.value : null,
          status: s ? s.value : null,
          startDate: st ? st.value : null,
          endDate: en ? en.value : null
        };
        loadUnitBlocks(currentClient, currentEstId, f);
      });
    }

    var clearBlockFilterBtn = document.getElementById('btn-clear-filter-blocks');
    if (clearBlockFilterBtn && !clearBlockFilterBtn.dataset.bound) {
      clearBlockFilterBtn.dataset.bound = 'true';
      clearBlockFilterBtn.addEventListener('click', function () {
        var u = document.getElementById('filter-block-unit');
        var s = document.getElementById('filter-block-status');
        var st = document.getElementById('filter-block-start');
        var en = document.getElementById('filter-block-end');
        if (u) u.value = '';
        if (s) s.value = '';
        if (st) st.value = '';
        if (en) en.value = '';
        loadUnitBlocks(currentClient, currentEstId, null);
      });
    }

    var filterExBtn = document.getElementById('btn-filter-exchanges');
    if (filterExBtn && !filterExBtn.dataset.bound) {
      filterExBtn.dataset.bound = 'true';
      filterExBtn.addEventListener('click', function () {
        var s = document.getElementById('filter-exchange-status');
        var q = document.getElementById('filter-exchange-search');
        var f = {
          state: s ? s.value : null,
          searchTerm: q ? q.value : null
        };
        loadRoomExchanges(currentClient, currentEstId, f);
      });
    }

    var clearExFilterBtn = document.getElementById('btn-clear-filter-exchanges');
    if (clearExFilterBtn && !clearExFilterBtn.dataset.bound) {
      clearExFilterBtn.dataset.bound = 'true';
      clearExFilterBtn.addEventListener('click', function () {
        var s = document.getElementById('filter-exchange-status');
        var q = document.getElementById('filter-exchange-search');
        if (s) s.value = '';
        if (q) q.value = '';
        loadRoomExchanges(currentClient, currentEstId, null);
      });
    }

    document.addEventListener('click', function (e) {
      var relBtn = e.target.closest('.btn-action-release-block');
      if (relBtn) {
        e.preventDefault();
        var blkId = relBtn.getAttribute('data-block-id');
        if (blkId) openReleaseBlockModal(blkId);
        return;
      }

      var appExBtn = e.target.closest('.btn-action-approve-exchange');
      if (appExBtn) {
        e.preventDefault();
        var exIdA = appExBtn.getAttribute('data-exchange-id');
        openDecideExchangeModal(exIdA, 'approved');
        return;
      }

      var rejExBtn = e.target.closest('.btn-action-reject-exchange');
      if (rejExBtn) {
        e.preventDefault();
        var exIdR = rejExBtn.getAttribute('data-exchange-id');
        openDecideExchangeModal(exIdR, 'rejected');
        return;
      }

      var execExBtn = e.target.closest('.btn-action-execute-exchange');
      if (execExBtn) {
        e.preventDefault();
        var exIdE = execExBtn.getAttribute('data-exchange-id');
        openExecuteExchangeModal(exIdE);
        return;
      }

      var cancelExBtn = e.target.closest('.btn-action-cancel-exchange');
      if (cancelExBtn) {
        e.preventDefault();
        var exIdC = cancelExBtn.getAttribute('data-exchange-id');
        openCancelExchangeModal(exIdC);
        return;
      }

      var unitModalBlockBtn = e.target.closest('.btn-unit-modal-block');
      if (unitModalBlockBtn) {
        e.preventDefault();
        var uId = unitModalBlockBtn.getAttribute('data-unit-id');
        openCreateBlockModal(uId);
        return;
      }
    });
  }

  // ============================================================
  // LISTA POR QUARTO (Max, 12/12/2026): Filtros e card do
  // hospede morreram desta aba. Seletor [Mapa | Lista]; a lista
  // nasce do cadastro (todos os quartos, vagas numeradas) e os
  // nomes preenchem os numeros conforme a venda. Fonte unica,
  // sem ilha: as MESMAS units + reservations de
  // bdc2027_partner_get_lodging_reservations que alimentam o
  // Mapa — quartos/capacidades do cadastro, nomes vivos de
  // app_bdc2027_participants (nomeados no resumo depois de pago
  // + acompanhante vinculado pelo codigo do quarto; declarado
  // sem comprar/vincular nao ocupa numero; cancelado fora).
  // ============================================================
  function gpBuildRoomList(units, reservations) {
    var unitList = Array.isArray(units) ? units : [];
    var resList = (Array.isArray(reservations) ? reservations : []).filter(function (r) {
      // So reserva viva ocupa numero: confirmada, check-in ou hold
      // valido (aguardando quitacao). Cancelada/expirada/check-out
      // nao preenchem (is_blocking da RPC, mesma regra do mapa).
      return r && r.is_blocking === true;
    });

    var seenGuests = {};
    var hospedes = 0;
    function collectNames(res) {
      var out = [];
      (Array.isArray(res.guests) ? res.guests : []).forEach(function (g) {
        var name = String((g && (g.name || g.full_name)) || '').trim();
        if (!name) return;
        // Dedupe por participante: o acompanhante vinculado aparece
        // na reserva da dona e pode ter reserva propria — um numero
        // so. Sem participant_id (payload antigo), dedupe por nome
        // dentro da mesma reserva.
        var key = (g && g.participant_id)
          ? 'p:' + g.participant_id
          : 'n:' + res.id + ':' + name.toLowerCase();
        if (seenGuests[key]) return;
        seenGuests[key] = true;
        hospedes += 1;
        out.push({
          name: name,
          participantId: (g && g.participant_id) || null,
          isCompanion: !!(g && g.is_companion),
          hold: res.status === 'hold'
        });
      });
      return out;
    }

    var rooms = unitList.map(function (unit) {
      var capacity = gpUnitCapacityValue(unit);
      if (!capacity) {
        var avail = Number(unit && unit.seats_available);
        var taken = Number(unit && unit.seats_taken);
        if (isFinite(avail) && avail >= 0 && isFinite(taken)) capacity = avail + taken;
      }
      var unitRes = resList.filter(function (r) {
        return r.canonical_unit_id && unit.canonical_unit_id
          && r.canonical_unit_id === unit.canonical_unit_id;
      });
      var modes = [];
      var names = [];
      unitRes.forEach(function (r) {
        var mode = gpReservationMode(r);
        if (mode && modes.indexOf(mode) === -1) modes.push(mode);
        names = names.concat(collectNames(r));
      });
      var blocked = unit.unit_status === 'maintenance' || unit.is_temporarily_blocked;
      var inactive = unit.unit_status === 'inactive' || unit.is_unavailable;
      var blockRange = gpUnitBlockRangeLabel(unit.event_block || unit.current_block || unit.last_block);
      return {
        unitId: unit.canonical_unit_id || null,
        name: gpResolveUnitDisplayName(unit),
        capacity: capacity || 0,
        // Como foi vendido; quarto nao vendido nao ganha
        // modalidade inventada.
        modeLabel: gpModalityLabel(modes),
        blockedLabel: blocked
          ? 'Bloqueado' + (blockRange ? ' · ' + blockRange : '')
          : (inactive ? 'Indisponível' : ''),
        blocked: !!blocked,
        sold: unitRes.length > 0,
        names: names
      };
    });

    // Coletivo ainda sem alocacao (Max aloca depois, na Central):
    // o nome comprado nao some da lista.
    var awaiting = resList.filter(function (r) { return !r.canonical_unit_id; })
      .map(function (r) {
        return {
          roomName: String(r.room_name || 'Quarto').trim(),
          modeLabel: gpModalityLabel([gpReservationMode(r)].filter(Boolean)) || 'Coletivo',
          names: collectNames(r)
        };
      });

    var vendidos = rooms.filter(function (room) { return room.sold; }).length;
    var bloqueados = rooms.filter(function (room) { return room.blocked && !room.sold; }).length;
    return {
      rooms: rooms,
      awaiting: awaiting,
      metrics: {
        // Vagas do cadastro, sem subtracao de disponiveis:
        // privativo de 5 vendido para um casal nao e 50-5 nem 50-2.
        vagas: rooms.reduce(function (sum, room) { return sum + room.capacity; }, 0),
        // Nomes dentro, incluindo aguardando alocacao.
        hospedes: hospedes,
        quartos: rooms.length,
        vendidos: vendidos,
        bloqueados: bloqueados,
        faltam: rooms.length - vendidos - bloqueados
      }
    };
  }

  function gpListaRowsHtml(names, capacity) {
    // Vagas numeradas do cadastro; nome pago preenche o numero.
    // Nome alem da capacidade nao some: o numero continua.
    var total = Math.max(capacity || 0, names.length);
    if (!total) return '<p class="gp-lista-empty">Vagas não informadas.</p>';
    var rows = '';
    for (var i = 0; i < total; i++) {
      var guest = names[i];
      rows += '<li class="gp-lista-row' + (guest ? ' is-filled' : '') + '">' +
        '<span class="gp-lista-num">' + (i + 1) + '</span>' +
        (guest
          ? '<span class="gp-lista-name">' + gpEscapeHtml(guest.name) + '</span>' +
            (guest.hold ? '<span class="gp-lista-flag">Aguardando quitação</span>' : '')
          : '<span class="gp-lista-dash" aria-hidden="true">—</span>') +
        '</li>';
    }
    return '<ol class="gp-lista-rows">' + rows + '</ol>';
  }

  function gpRoomListBlockHtml(room) {
    var meta = room.blockedLabel && !room.sold
      ? '<span class="gp-lista-blocked">' + gpEscapeHtml(room.blockedLabel) + '</span>'
      : (room.modeLabel
        ? '<span class="gp-status-text gp-status--modality">' + gpEscapeHtml(room.modeLabel) + '</span>'
        : (room.blockedLabel
          ? '<span class="gp-lista-blocked">' + gpEscapeHtml(room.blockedLabel) + '</span>'
          : ''));
    return (
      '<article class="gp-lista-room">' +
        '<div class="gp-lista-room-head">' +
          '<div class="gp-lista-room-titles">' +
            '<h4 class="gp-lista-room-name">' + gpEscapeHtml(room.name) + '</h4>' +
            (meta ? '<p class="gp-lista-room-meta">' + meta + '</p>' : '') +
          '</div>' +
          '<div class="gp-lista-room-capacity" aria-label="' + room.capacity + (room.capacity === 1 ? ' vaga' : ' vagas') + '">' +
            '<strong>' + room.capacity + '</strong>' +
            '<span>' + (room.capacity === 1 ? 'vaga' : 'vagas') + '</span>' +
          '</div>' +
        '</div>' +
        gpListaRowsHtml(room.names, room.capacity) +
      '</article>'
    );
  }

  function gpAwaitingListBlockHtml(group) {
    return (
      '<article class="gp-lista-room is-awaiting">' +
        '<div class="gp-lista-room-head">' +
          '<div class="gp-lista-room-titles">' +
            '<h4 class="gp-lista-room-name">Aguardando alocação</h4>' +
            '<p class="gp-lista-room-meta">' +
              '<span class="gp-status-text gp-status--modality">' + gpEscapeHtml(group.modeLabel) + '</span>' +
              '<span class="gp-lista-awaiting-room">' + gpEscapeHtml(group.roomName) + '</span>' +
            '</p>' +
          '</div>' +
        '</div>' +
        gpListaRowsHtml(group.names, group.names.length) +
      '</article>'
    );
  }

  function gpRenderRoomList() {
    var orderedUnits = (typeof gpApplySavedUnitOrder === 'function')
      ? gpApplySavedUnitOrder(currentUnitsData)
      : currentUnitsData;
    var data = gpBuildRoomList(orderedUnits, currentReservationsData);
    var setMetric = function (id, value) {
      var el = document.getElementById(id);
      if (el) el.textContent = value;
    };
    setMetric('hosp-summary-vagas', data.metrics.vagas);
    setMetric('hosp-summary-hospedes', data.metrics.hospedes);
    setMetric('hosp-summary-quartos', data.metrics.quartos);
    setMetric('hosp-summary-vendidos', data.metrics.vendidos);
    setMetric('hosp-summary-faltam', data.metrics.faltam);
    setMetric('hosp-count-mapa', data.metrics.quartos || '');
    setMetric('hosp-count-lista', data.metrics.hospedes || '');
    var container = document.getElementById('est-lista-quartos');
    if (container) {
      container.innerHTML = data.rooms.length || data.awaiting.length
        ? data.rooms.map(gpRoomListBlockHtml).join('') + data.awaiting.map(gpAwaitingListBlockHtml).join('')
        : '<p class="gp-lista-empty">Nenhum quarto cadastrado.</p>';
    }
    return data;
  }

  function gpListaCsvCell(value) {
    return '"' + String(value == null ? '' : value).replace(/"/g, '""') + '"';
  }

  // Planilha da lista ja carregada, mesmo padrao do CSV do
  // check-in: vaga vazia entra com hospede em branco.
  function gpExportRoomListCsv() {
    var orderedUnits = (typeof gpApplySavedUnitOrder === 'function')
      ? gpApplySavedUnitOrder(currentUnitsData)
      : currentUnitsData;
    var data = gpBuildRoomList(orderedUnits, currentReservationsData);
    if (!data.rooms.length && !data.awaiting.length) {
      alert('A lista de quartos ainda não foi carregada.');
      return;
    }
    var rows = [['Quarto', 'Vaga', 'Hóspede', 'Modalidade', 'Situação'].map(gpListaCsvCell).join(',')];
    var pushRoom = function (roomName, modeLabel, names, capacity) {
      var total = Math.max(capacity || 0, names.length);
      for (var i = 0; i < total; i++) {
        var guest = names[i];
        rows.push([
          roomName,
          i + 1,
          guest ? guest.name : '',
          modeLabel || '',
          guest ? (guest.hold ? 'Aguardando quitação' : 'Confirmado') : ''
        ].map(gpListaCsvCell).join(','));
      }
    };
    data.rooms.forEach(function (room) {
      pushRoom(room.name, room.modeLabel || room.blockedLabel, room.names, room.capacity);
    });
    data.awaiting.forEach(function (group) {
      pushRoom('Aguardando alocação — ' + group.roomName, group.modeLabel, group.names, group.names.length);
    });
    var now = new Date();
    var pad = function (n) { return String(n).padStart(2, '0'); };
    var stamp = now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate()) + '_' + pad(now.getHours()) + pad(now.getMinutes()) + pad(now.getSeconds());
    var csv = '\uFEFF' + rows.join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'lista_quartos_' + stamp + '.csv');
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  // Seletor [Mapa | Lista | Relatorios] (Max, 12/12/2026):
  // Relatorios saiu da Visao Geral e mora aqui.
  var gpHospView = 'mapa';

  function gpApplyHospView() {
    var viewMapa = document.getElementById('hosp-view-mapa');
    var viewLista = document.getElementById('hosp-view-lista');
    var viewRelatorios = document.getElementById('hosp-view-relatorios');
    if (viewMapa) viewMapa.hidden = gpHospView !== 'mapa';
    if (viewLista) viewLista.hidden = gpHospView !== 'lista';
    if (viewRelatorios) viewRelatorios.hidden = gpHospView !== 'relatorios';
    ['mapa', 'lista', 'relatorios'].forEach(function (view) {
      var btn = document.getElementById('hosp-switch-' + view);
      if (!btn) return;
      var active = gpHospView === view;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  function gpSetHospView(view) {
    gpHospView = view;
    gpApplyHospView();
    if (view === 'relatorios') loadAllReportsData();
  }

  function gpBindHospSwitch() {
    ['mapa', 'lista', 'relatorios'].forEach(function (view) {
      var btn = document.getElementById('hosp-switch-' + view);
      if (!btn || btn.dataset.bound === 'true') return;
      btn.dataset.bound = 'true';
      btn.addEventListener('click', function () {
        gpSetHospView(view);
      });
    });
    var exportBtn = document.getElementById('btn-export-lista-quartos-csv');
    if (exportBtn && exportBtn.dataset.bound !== 'true') {
      exportBtn.dataset.bound = 'true';
      exportBtn.addEventListener('click', gpExportRoomListCsv);
    }
    gpApplyHospView();
  }

  var inventoryRequest = 0;

  // ============================================================
  // COMPONENTE MODERNO DE SELECT CUSTOMIZADO (FILTROS RESPONSIVOS)
  // ============================================================
  var gpCustomSelectRegistry = [];

  function gpCloseAllCustomSelects(exceptRoot, restoreFocus) {
    gpCustomSelectRegistry.forEach(function (entry) {
      if (exceptRoot && entry.root === exceptRoot) return;
      if (!entry.root.classList.contains('is-open')) return;
      entry.root.classList.remove('is-open');
      entry.trigger.setAttribute('aria-expanded', 'false');
      entry.menu.hidden = true;
      entry.backdrop.hidden = true;
      if (restoreFocus && typeof entry.trigger.focus === 'function') {
        entry.trigger.focus();
      }
    });
    var anyOpen = gpCustomSelectRegistry.some(function (entry) {
      return entry.root.classList.contains('is-open');
    });
    gpUpdateMobilePickerBodyLock();
  }

  function gpSyncCustomSelect(entry) {
    if (!entry || !entry.select) return;
    var select = entry.select;
    var options = Array.from(select.options || []);
    var selectedOpt = options[select.selectedIndex] || options[0] || null;
    entry.labelSpan.textContent = selectedOpt ? selectedOpt.textContent.trim() : 'Selecionar';

    entry.list.innerHTML = options.map(function (opt, idx) {
      var isSelected = opt.value === select.value && (selectedOpt ? opt === selectedOpt : idx === 0);
      return (
        '<button type="button" class="gp-cselect__option' + (isSelected ? ' is-selected' : '') + '"' +
          ' role="option" aria-selected="' + (isSelected ? 'true' : 'false') + '"' +
          ' data-gp-opt-value="' + gpEscapeHtml(opt.value) + '">' +
          '<span class="gp-cselect__option-text">' + gpEscapeHtml(opt.textContent.trim()) + '</span>' +
          '<span class="gp-cselect__option-check" aria-hidden="true">' + (isSelected ? '✓' : '') + '</span>' +
        '</button>'
      );
    }).join('');
  }

  function gpSyncAllCustomSelects() {
    gpCustomSelectRegistry.forEach(gpSyncCustomSelect);
  }

  function gpEnhanceCustomSelect(select) {
    if (!select || select.dataset.gpCustomSelect === 'true') return;
    select.dataset.gpCustomSelect = 'true';

    var field = select.closest('.gp-field');
    var labelEl = field ? field.querySelector('label[for="' + select.id + '"]') : null;
    var titleText = labelEl ? labelEl.textContent.trim() : 'Selecionar opção';

    var root = document.createElement('div');
    root.className = 'gp-cselect';

    var trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'gp-input gp-cselect__trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-label', titleText);
    trigger.innerHTML =
      '<span class="gp-cselect__value"></span>' +
      '<span class="gp-cselect__chevron" aria-hidden="true">' +
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>' +
      '</span>';

    var backdrop = document.createElement('div');
    backdrop.className = 'gp-cselect__backdrop';
    backdrop.hidden = true;

    var menu = document.createElement('div');
    menu.className = 'gp-cselect__menu';
    menu.setAttribute('role', 'listbox');
    menu.setAttribute('aria-label', titleText);
    menu.hidden = true;
    menu.innerHTML =
      '<div class="gp-cselect__menu-head">' +
        '<span class="gp-cselect__menu-title">' + gpEscapeHtml(titleText) + '</span>' +
        '<button type="button" class="gp-cselect__menu-close" aria-label="Fechar opções">✕</button>' +
      '</div>' +
      '<div class="gp-cselect__list"></div>';

    var parent = select.parentNode;
    parent.insertBefore(root, select);
    select.classList.add('gp-cselect-native');
    select.setAttribute('tabindex', '-1');
    select.setAttribute('aria-hidden', 'true');
    root.appendChild(select);
    root.appendChild(trigger);
    root.appendChild(backdrop);
    root.appendChild(menu);

    var entry = {
      select: select,
      root: root,
      trigger: trigger,
      labelSpan: trigger.querySelector('.gp-cselect__value'),
      backdrop: backdrop,
      menu: menu,
      list: menu.querySelector('.gp-cselect__list')
    };
    gpCustomSelectRegistry.push(entry);
    gpSyncCustomSelect(entry);

    if (labelEl && !labelEl.dataset.gpCselectLabelBound) {
      labelEl.dataset.gpCselectLabelBound = 'true';
      labelEl.addEventListener('click', function (e) {
        e.preventDefault();
        trigger.click();
      });
    }

    trigger.addEventListener('click', function (e) {
      e.preventDefault();
      var willOpen = !root.classList.contains('is-open');
      gpCloseAllCustomDates(null, false);
      gpCloseAllCustomSelects(willOpen ? root : null, false);
      if (willOpen) {
        gpSyncCustomSelect(entry);
        root.classList.add('is-open');
        trigger.setAttribute('aria-expanded', 'true');
        menu.hidden = false;
        backdrop.hidden = false;

        var selectedBtn = entry.list.querySelector('.gp-cselect__option.is-selected');
        if (selectedBtn && typeof selectedBtn.scrollIntoView === 'function') {
          selectedBtn.scrollIntoView({ block: 'nearest' });
        }
      } else {
        gpCloseAllCustomSelects(null, false);
      }
    });

    backdrop.addEventListener('click', function () {
      gpCloseAllCustomSelects(null, true);
    });

    var closeBtn = menu.querySelector('.gp-cselect__menu-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', function () {
        gpCloseAllCustomSelects(null, true);
      });
    }

    entry.list.addEventListener('click', function (e) {
      var optBtn = e.target.closest('.gp-cselect__option');
      if (!optBtn) return;
      var newVal = optBtn.getAttribute('data-gp-opt-value');
      if (newVal === null) newVal = '';
      if (select.value !== newVal) {
        select.value = newVal;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
      gpSyncCustomSelect(entry);
      gpCloseAllCustomSelects(null, true);
    });

    select.addEventListener('change', function () {
      gpSyncCustomSelect(entry);
    });

    if (typeof MutationObserver === 'function') {
      var observer = new MutationObserver(function () {
        gpSyncCustomSelect(entry);
      });
      observer.observe(select, { childList: true, subtree: true, characterData: true });
    }

    if (!document.documentElement.dataset.gpCselectGlobalBound) {
      document.documentElement.dataset.gpCselectGlobalBound = 'true';
      document.addEventListener('click', function (e) {
        if (!e.target.closest('.gp-cselect')) {
          gpCloseAllCustomSelects(null, false);
        }
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
          var hadOpen = gpCustomSelectRegistry.some(function (it) { return it.root.classList.contains('is-open'); });
          if (hadOpen) {
            e.preventDefault();
            gpCloseAllCustomSelects(null, true);
          }
        }
      });
    }
  }


  // ============================================================
  // COMPONENTE MODERNO DE SELETOR DE DATA (DESKTOP + MOBILE)
  // ============================================================
  var gpCustomDateRegistry = [];
  var GP_MONTH_NAMES_PT = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];
  var GP_WEEKDAY_SHORT_PT = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

  function gpPruneDetachedCustomControls() {
    if (!document.contains) return;
    gpCustomSelectRegistry = gpCustomSelectRegistry.filter(function (entry) {
      return entry && entry.select && document.contains(entry.select);
    });
    gpCustomDateRegistry = gpCustomDateRegistry.filter(function (entry) {
      return entry && entry.input && document.contains(entry.input);
    });
  }

  function gpCloseAllCustomDates(exceptRoot, restoreFocus) {
    gpPruneDetachedCustomControls();
    gpCustomDateRegistry.forEach(function (entry) {
      if (exceptRoot && entry.root === exceptRoot) return;
      if (!entry.root.classList.contains('is-open')) return;
      entry.root.classList.remove('is-open');
      entry.trigger.setAttribute('aria-expanded', 'false');
      entry.menu.hidden = true;
      entry.backdrop.hidden = true;
      entry.menu.style.left = '';
      entry.menu.style.right = '';
      entry.menu.style.top = '';
      entry.menu.style.bottom = '';
      if (restoreFocus && typeof entry.trigger.focus === 'function') {
        entry.trigger.focus();
      }
    });
    gpUpdateMobilePickerBodyLock();
  }

  function gpUpdateMobilePickerBodyLock() {
    if (!document.body) return;
    var anyDateOpen = gpCustomDateRegistry.some(function (e) { return e.root && e.root.classList.contains('is-open'); });
    if (window.innerWidth <= 640 && anyDateOpen) {
      document.body.classList.add('gp-cselect-mobile-open');
    } else {
      document.body.classList.remove('gp-cselect-mobile-open');
    }
  }

  function gpParseIsoDateParts(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '').trim());
    if (!m) return null;
    var y = Number(m[1]), mo = Number(m[2]) - 1, d = Number(m[3]);
    var dt = new Date(y, mo, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo || dt.getDate() !== d) return null;
    return { year: y, month: mo, day: d };
  }

  function gpToIsoDate(year, month, day) {
    return String(year).padStart(4, '0') + '-' + String(month + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
  }

  function gpPositionDesktopDateMenu(entry) {
    if (window.innerWidth <= 640) {
      entry.menu.style.left = '';
      entry.menu.style.right = '';
      entry.menu.style.top = '';
      entry.menu.style.bottom = '';
      return;
    }
    var tRect = entry.trigger.getBoundingClientRect();
    var menuW = Math.min(286, window.innerWidth - 24);
    var menuH = entry.menu.offsetHeight || 310;
    var left = tRect.left;
    if (left + menuW > window.innerWidth - 12) {
      left = window.innerWidth - 12 - menuW;
    }
    if (left < 12) left = 12;

    var top = tRect.bottom + 6;
    if (top + menuH > window.innerHeight - 12 && tRect.top - 6 - menuH >= 12) {
      top = tRect.top - 6 - menuH;
    } else if (top + menuH > window.innerHeight - 12) {
      top = Math.max(12, window.innerHeight - 12 - menuH);
    }

    entry.menu.style.left = Math.round(left) + 'px';
    entry.menu.style.top = Math.round(top) + 'px';
    entry.menu.style.right = 'auto';
    entry.menu.style.bottom = 'auto';
  }

  function gpRenderCustomDateCalendar(entry) {
    var year = entry.viewYear;
    var month = entry.viewMonth;
    var selectedIso = String(entry.input.value || '').trim();
    var todayIso = gpLocalTodayIso();

    entry.monthLabel.textContent = GP_MONTH_NAMES_PT[month] + ' ' + year;

    var firstDow = new Date(year, month, 1).getDay();
    var daysInMonth = new Date(year, month + 1, 0).getDate();
    var cells = [];

    for (var i = 0; i < firstDow; i++) {
      cells.push('<span class="gp-cdate__day is-empty" aria-hidden="true"></span>');
    }
    for (var d = 1; d <= daysInMonth; d++) {
      var iso = gpToIsoDate(year, month, d);
      var cls = 'gp-cdate__day';
      if (iso === selectedIso) cls += ' is-selected';
      if (iso === todayIso) cls += ' is-today';
      cells.push(
        '<button type="button" class="' + cls + '" data-gp-date-iso="' + iso + '" aria-label="' + gpFormatShortDate(iso) + '">' + d + '</button>'
      );
    }
    entry.grid.innerHTML = cells.join('');
  }

  function gpSyncCustomDate(entry) {
    if (!entry || !entry.input) return;
    var val = String(entry.input.value || '').trim();
    var formatted = val ? gpFormatShortDate(val) : '';
    entry.valueSpan.textContent = formatted || 'dd/mm/aaaa';
    entry.valueSpan.classList.toggle('is-placeholder', !formatted);
  }

  function gpSyncAllCustomControls() {
    gpPruneDetachedCustomControls();
    gpCustomSelectRegistry.forEach(gpSyncCustomSelect);
    gpCustomDateRegistry.forEach(gpSyncCustomDate);
  }

  function gpEnhanceCustomDate(input) {
    if (!input || input.type !== 'date' || input.dataset.gpCustomDate === 'true') return;
    input.dataset.gpCustomDate = 'true';

    var field = input.closest('.gp-field');
    var labelEl = field ? field.querySelector('label[for="' + input.id + '"]') : null;
    var titleText = labelEl ? labelEl.textContent.trim() : 'Selecionar data';
    var allowClear = !input.hasAttribute('data-gp-block-start') && !input.hasAttribute('data-gp-block-end');

    var root = document.createElement('div');
    root.className = 'gp-cdate';

    var trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'gp-input gp-cdate__trigger';
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-label', titleText);
    trigger.innerHTML =
      '<span class="gp-cdate__value"></span>' +
      '<span class="gp-cdate__icon" aria-hidden="true">' +
        '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
          '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>' +
          '<line x1="16" y1="2" x2="16" y2="6"></line>' +
          '<line x1="8" y1="2" x2="8" y2="6"></line>' +
          '<line x1="3" y1="10" x2="21" y2="10"></line>' +
        '</svg>' +
      '</span>';

    var backdrop = document.createElement('div');
    backdrop.className = 'gp-cdate__backdrop';
    backdrop.hidden = true;

    var menu = document.createElement('div');
    menu.className = 'gp-cdate__menu';
    menu.setAttribute('role', 'dialog');
    menu.setAttribute('aria-label', titleText);
    menu.hidden = true;
    menu.innerHTML =
      '<div class="gp-cdate__menu-head">' +
        '<span class="gp-cdate__menu-title">' + gpEscapeHtml(titleText) + '</span>' +
        '<button type="button" class="gp-cdate__menu-close" aria-label="Fechar calendário">✕</button>' +
      '</div>' +
      '<div class="gp-cdate__nav">' +
        '<button type="button" class="gp-cdate__nav-btn" data-gp-date-nav="-1" aria-label="Mês anterior">‹</button>' +
        '<span class="gp-cdate__month-label"></span>' +
        '<button type="button" class="gp-cdate__nav-btn" data-gp-date-nav="1" aria-label="Próximo mês">›</button>' +
      '</div>' +
      '<div class="gp-cdate__weekdays">' +
        GP_WEEKDAY_SHORT_PT.map(function (w) { return '<span>' + w + '</span>'; }).join('') +
      '</div>' +
      '<div class="gp-cdate__grid"></div>' +
      '<div class="gp-cdate__foot">' +
        '<button type="button" class="gp-cdate__foot-btn" data-gp-date-today="true">Hoje</button>' +
        (allowClear ? '<button type="button" class="gp-cdate__foot-btn gp-cdate__foot-clear" data-gp-date-clear="true">Limpar</button>' : '') +
      '</div>';

    var parent = input.parentNode;
    parent.insertBefore(root, input);
    input.classList.add('gp-cselect-native');
    input.setAttribute('tabindex', '-1');
    input.setAttribute('aria-hidden', 'true');
    root.appendChild(input);
    root.appendChild(trigger);
    root.appendChild(backdrop);
    root.appendChild(menu);

    var initialParts = gpParseIsoDateParts(input.value) || gpParseIsoDateParts(gpLocalTodayIso());
    var entry = {
      input: input,
      root: root,
      trigger: trigger,
      valueSpan: trigger.querySelector('.gp-cdate__value'),
      backdrop: backdrop,
      menu: menu,
      monthLabel: menu.querySelector('.gp-cdate__month-label'),
      grid: menu.querySelector('.gp-cdate__grid'),
      viewYear: initialParts.year,
      viewMonth: initialParts.month
    };
    gpCustomDateRegistry.push(entry);
    gpSyncCustomDate(entry);

    if (labelEl && !labelEl.dataset.gpCdateLabelBound) {
      labelEl.dataset.gpCdateLabelBound = 'true';
      labelEl.addEventListener('click', function (e) {
        e.preventDefault();
        trigger.click();
      });
    }

    trigger.addEventListener('click', function (e) {
      e.preventDefault();
      var willOpen = !root.classList.contains('is-open');
      gpCloseAllCustomSelects(null, false);
      gpCloseAllCustomDates(willOpen ? root : null, false);
      if (willOpen) {
        var parts = gpParseIsoDateParts(input.value) || gpParseIsoDateParts(gpLocalTodayIso());
        entry.viewYear = parts.year;
        entry.viewMonth = parts.month;
        gpRenderCustomDateCalendar(entry);
        root.classList.add('is-open');
        trigger.setAttribute('aria-expanded', 'true');
        menu.hidden = false;
        backdrop.hidden = false;
        gpPositionDesktopDateMenu(entry);
        gpUpdateMobilePickerBodyLock();
      } else {
        gpCloseAllCustomDates(null, false);
      }
    });

    backdrop.addEventListener('click', function () {
      gpCloseAllCustomDates(null, true);
    });

    var closeBtn = menu.querySelector('.gp-cdate__menu-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', function () {
        gpCloseAllCustomDates(null, true);
      });
    }

    menu.addEventListener('click', function (e) {
      var navBtn = e.target.closest('[data-gp-date-nav]');
      if (navBtn) {
        e.preventDefault();
        var delta = Number(navBtn.getAttribute('data-gp-date-nav'));
        entry.viewMonth += delta;
        if (entry.viewMonth < 0) { entry.viewMonth = 11; entry.viewYear -= 1; }
        if (entry.viewMonth > 11) { entry.viewMonth = 0; entry.viewYear += 1; }
        gpRenderCustomDateCalendar(entry);
        return;
      }

      var dayBtn = e.target.closest('[data-gp-date-iso]');
      if (dayBtn) {
        e.preventDefault();
        var iso = dayBtn.getAttribute('data-gp-date-iso');
        if (input.value !== iso) {
          input.value = iso;
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
        }
        gpSyncCustomDate(entry);
        gpCloseAllCustomDates(null, true);
        return;
      }

      if (e.target.closest('[data-gp-date-today="true"]')) {
        e.preventDefault();
        var today = gpLocalTodayIso();
        if (input.value !== today) {
          input.value = today;
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
        }
        gpSyncCustomDate(entry);
        gpCloseAllCustomDates(null, true);
        return;
      }

      if (e.target.closest('[data-gp-date-clear="true"]')) {
        e.preventDefault();
        if (input.value !== '') {
          input.value = '';
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
        }
        gpSyncCustomDate(entry);
        gpCloseAllCustomDates(null, true);
      }
    });

    input.addEventListener('change', function () {
      gpSyncCustomDate(entry);
    });

    if (!document.documentElement.dataset.gpCdateGlobalBound) {
      document.documentElement.dataset.gpCdateGlobalBound = 'true';
      document.addEventListener('click', function (e) {
        if (!e.target.closest('.gp-cdate')) {
          gpCloseAllCustomDates(null, false);
        }
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
          var hadOpen = gpCustomDateRegistry.some(function (it) { return it.root && it.root.classList.contains('is-open'); });
          if (hadOpen) {
            e.preventDefault();
            e.stopPropagation();
            gpCloseAllCustomDates(null, true);
          }
        }
      });
    }
  }

  function gpEnhanceAllSelectsAndDates(root) {
    gpPruneDetachedCustomControls();
    var scope = root || document;
    if (!scope || typeof scope.querySelectorAll !== 'function') return;
    scope.querySelectorAll('select.gp-input').forEach(gpEnhanceCustomSelect);
    scope.querySelectorAll('input[type="date"].gp-input').forEach(gpEnhanceCustomDate);
  }

  // ============================================================
  // LISTA DE CHECK-IN / CHECK-OUT (Decisao 53 — Max, 11/12/2026)
  // A caixinha marca o resgate do voucher por pessoa
  // (hospedagem_checkin / hospedagem_checkout em
  // app_bdc2027_voucher_redemptions). NAO ha check-in por reserva:
  // o unico mecanismo de check e o leitor/validador de voucher
  // (setupVoucherValidation). Tocar na linha do hospede preenche o
  // validador com o codigo curto dele e o servico; validou, a lista
  // e relida e o check aparece na linha. Fonte unica:
  // bdc2027_partner_get_checkin_list (nomes desde a venda, sem
  // trava — regra geral de Max, 11/12/2026; o voucher/codigo so e
  // liberado apos a quitacao, mas a pousada nao tem trava).
  // ============================================================
  var GP_CHECKIN_NAME_PARTICLES = ['da', 'de', 'do', 'das', 'dos', 'e'];

  // Decisao 60 (Max, 11/12/2026): nome curto = primeiro nome +
  // ULTIMO sobrenome; o nome completo fica no title da linha.
  function gpShortGuestName(fullName) {
    var parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'Hóspede';
    if (parts.length === 1) return parts[0];
    var i = parts.length - 1;
    var last = parts[i];
    while (i > 1 && GP_CHECKIN_NAME_PARTICLES.indexOf(last.toLowerCase()) !== -1) {
      i -= 1;
      last = parts[i];
    }
    if (last === parts[0]) return parts[0];
    return parts[0] + ' ' + last;
  }

  function gpIsUuidLike(value) {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(value || '').trim());
  }

  function gpFormatRedemptionTime(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }

  // Linha compacta de lista (Max, 12/12/2026): nome do hospede
  // como informacao principal; quarto, modalidade e pedido em
  // texto minusculo logo abaixo, numa linha so. Sem numero de
  // vagas, sem papel (Comprador/Acompanhante) — varios clientes
  // cabendo na tela do celular.
  function gpCheckinGuestRowHtml(guest, kind, meta) {
    var isIn = kind === 'in';
    var at = isIn ? guest.checkin_at : guest.checkout_at;
    var by = isIn ? guest.checkin_by : guest.checkout_by;
    var done = !!at;
    var fullName = String(guest.full_name || 'Hóspede').trim() || 'Hóspede';
    var shortName = gpShortGuestName(fullName);
    // Micro 7: codigo curto nao desce mais na lista; a recepcao
    // valida o codigo/QR apresentado pelo hospede no leitor.
    var hasCode = false;
    var stateText = done ? '✓ ' + gpFormatRedemptionTime(at) : '';
    var byText = (done && by && !gpIsUuidLike(by)) ? ' por ' + String(by).trim() : '';
    var clickable = hasCode && !done;
    var metaParts = [];
    if (meta && meta.room) metaParts.push(gpEscapeHtml(meta.room));
    if (meta && meta.mode) metaParts.push(gpEscapeHtml(meta.mode));
    if (meta && meta.order) metaParts.push('Pedido ' + gpEscapeHtml(meta.order));
    var metaHtml = metaParts.length
      ? '<span class="gp-checkin-guest-meta">' + metaParts.join(' · ') +
          (meta.hold ? ' · <span class="gp-checkin-flag gp-checkin-flag--hold">Aguardando quitação</span>' : '') +
        '</span>'
      : '';
    // Linha validada nao e "desabilitada": ela contem o botao Desmarcar
    // (Decisao 58). So a linha sem codigo fica is-disabled.
    var cls = 'gp-checkin-guest' + (done ? ' is-done' : '') + (clickable ? ' is-clickable' : (!done ? ' is-disabled' : ''));
    var title = done
      ? (isIn ? 'Check-in' : 'Check-out') + ' validado às ' + gpFormatRedemptionTime(at) + byText
      : 'Valide o código/QR apresentado pelo hóspede no leitor acima';
    var inner =
        '<span class="gp-checkin-box" aria-hidden="true">' + (done ? '✓' : '') + '</span>' +
        '<span class="gp-checkin-guest-main">' +
          '<span class="gp-checkin-guest-name" title="' + gpEscapeHtml(fullName) + '">' + gpEscapeHtml(shortName) + '</span>' +
          metaHtml +
        '</span>' +
        (stateText ? '<span class="gp-checkin-guest-state">' + gpEscapeHtml(stateText + byText) + '</span>' : '');
    if (done) {
      // Decisao 58 (Max, 11/12/2026): a recepcao tambem pode desmarcar
      // um check marcado por engano. A linha validada vira div (botao
      // nao pode conter botao) com o Desmarcar dentro; o resgate e
      // desfeito pela RPC, sem criar check novo (Decisao 53).
      var voidService = isIn ? 'hospedagem_checkin' : 'hospedagem_checkout';
      return (
        '<div class="' + cls + '" title="' + gpEscapeHtml(title) + '">' + inner +
          '<button type="button" class="gp-checkin-unvoid" title="Desmarcar ' + (isIn ? 'check-in' : 'check-out') + ' de ' + gpEscapeHtml(fullName) + '"' +
            ' data-gp-void-participant="' + gpEscapeHtml(guest.participant_id || '') + '"' +
            ' data-gp-void-service="' + voidService + '"' +
            ' data-gp-void-name="' + gpEscapeHtml(fullName) + '">Desmarcar</button>' +
        '</div>'
      );
    }
    return '<div class="' + cls + '" title="' + gpEscapeHtml(title) + '">' + inner + '</div>';
  }

  // Lista compacta (Max, 12/12/2026): sem card grande por
  // quarto — uma linha por hospede, nome principal e quarto +
  // modalidade + pedido minusculos na mesma linha. O selo
  // "Aguardando quitacao" segue em texto, sem moldura.
  function gpCheckinUnitCardHtml(unit, kind) {
    var isPrivate = gpNormalizeBookingMode(unit.booking_mode) === 'private';
    var modeLabel = isPrivate ? 'Privativo' : 'Coletivo';
    var roomName = String(unit.room_name || 'Quarto').trim();
    var unitLabel = String(unit.unit_label || '').trim();
    // Quarto e unidade sao a mesma coisa na tela: mostra um nome so.
    var displayName = (unitLabel && unitLabel !== roomName) ? unitLabel : roomName;
    var guests = Array.isArray(unit.guests) ? unit.guests.slice() : [];
    // Comprador primeiro; depois acompanhantes por nome.
    guests.sort(function (a, b) {
      if (!!b.is_buyer !== !!a.is_buyer) return b.is_buyer ? 1 : -1;
      return String(a.full_name || '').localeCompare(String(b.full_name || ''), 'pt-BR');
    });
    var meta = {
      room: displayName,
      mode: modeLabel,
      order: String(unit.order_code || '').trim(),
      hold: unit.status === 'hold'
    };
    if (!guests.length) {
      return '<div class="gp-checkin-guest is-disabled"><span class="gp-checkin-guest-main">' +
        '<span class="gp-checkin-guest-name gp-checkin-empty-name">Sem hóspedes vinculados</span>' +
        '<span class="gp-checkin-guest-meta">' + gpEscapeHtml(displayName) + ' · ' + modeLabel +
          (meta.order ? ' · Pedido ' + gpEscapeHtml(meta.order) : '') +
          (meta.hold ? ' · <span class="gp-checkin-flag gp-checkin-flag--hold">Aguardando quitação</span>' : '') +
        '</span></span></div>';
    }
    return guests.map(function (g) { return gpCheckinGuestRowHtml(g, kind, meta); }).join('');
  }

  // Reserva coletiva sem unidade: mesma linha compacta, sem
  // caixinha — a alocacao e feita na Central do admin.
  function gpCheckinAwaitingCardHtml(res) {
    var roomName = String(res.room_name || 'Quarto').trim();
    var guests = Array.isArray(res.guests) ? res.guests : [];
    var meta = roomName + ' · Coletivo · Sem quarto designado' +
      (res.order_code ? ' · Pedido ' + String(res.order_code).trim() : '');
    if (!guests.length) {
      return '<div class="gp-checkin-guest is-disabled"><span class="gp-checkin-guest-main">' +
        '<span class="gp-checkin-guest-name gp-checkin-empty-name">Sem hóspedes vinculados</span>' +
        '<span class="gp-checkin-guest-meta">' + gpEscapeHtml(meta) + '</span></span></div>';
    }
    return guests.map(function (g) {
      var fullName = String(g.full_name || 'Hóspede');
      return '<div class="gp-checkin-guest is-awaiting-row"><span class="gp-checkin-guest-main">' +
        '<span class="gp-checkin-guest-name" title="' + gpEscapeHtml(fullName) + '">' +
          gpEscapeHtml(gpShortGuestName(fullName)) + '</span>' +
        '<span class="gp-checkin-guest-meta">' + gpEscapeHtml(meta) + '</span>' +
        '</span></div>';
    }).join('');
  }

  function gpCheckinBlockedRowHtml(unit) {
    var roomName = String(unit.room_name || 'Quarto').trim();
    var unitLabel = String(unit.unit_label || '').trim();
    var displayName = (unitLabel && unitLabel !== roomName) ? unitLabel : roomName;
    var range = gpUnitBlockRangeLabel(unit);
    var meta = 'Bloqueado' + (range ? ' · ' + range : '');
    return '<div class="gp-checkin-guest is-disabled is-blocked-row"><span class="gp-checkin-guest-main">' +
      '<span class="gp-checkin-guest-name">' + gpEscapeHtml(displayName) + '</span>' +
      '<span class="gp-checkin-guest-meta">' + gpEscapeHtml(meta) + '</span>' +
      '</span></div>';
  }

  function gpRenderCheckinList() {
    var data = currentCheckinListData;
    var contentEl = document.getElementById('checkin-list-content');
    var emptyEl = document.getElementById('checkin-list-empty');
    var loadingEl = document.getElementById('checkin-list-loading');
    var errorEl = document.getElementById('checkin-list-error');
    var retryBtn = document.getElementById('btn-retry-checkin-list');
    if (loadingEl) loadingEl.hidden = true;
    if (errorEl) errorEl.hidden = true;
    if (retryBtn) retryBtn.hidden = true;
    if (!contentEl || !data) return;
    var units = Array.isArray(data.units) ? data.units : [];
    var awaiting = Array.isArray(data.awaiting_allocation) ? data.awaiting_allocation : [];
    var blockedUnits = Array.isArray(data.blocked_units) ? data.blocked_units : [];
    if (!units.length && !awaiting.length && !blockedUnits.length) {
      contentEl.hidden = true;
      if (emptyEl) emptyEl.hidden = false;
      return;
    }
    if (emptyEl) emptyEl.hidden = true;
    contentEl.hidden = false;
    // Titulos simples (Max, 12/12/2026): sem data nem horario
    // repetidos — o seletor Check-in | Check-out e quem nomeia
    // a tela aberta.
    var inTitle = document.getElementById('checkin-group-in-title');
    var outTitle = document.getElementById('checkin-group-out-title');
    if (inTitle) inTitle.textContent = 'Check-in';
    if (outTitle) outTitle.textContent = 'Check-out';
    var gridIn = document.getElementById('checkin-grid-in');
    var gridOut = document.getElementById('checkin-grid-out');
    var gridAwaiting = document.getElementById('checkin-grid-awaiting');
    var awaitingSection = document.getElementById('checkin-group-awaiting');
    var gridBlocked = document.getElementById('checkin-grid-blocked');
    var blockedSection = document.getElementById('checkin-group-blocked');
    if (gridIn) gridIn.innerHTML = units.map(function (u) { return gpCheckinUnitCardHtml(u, 'in'); }).join('');
    if (gridOut) gridOut.innerHTML = units.map(function (u) { return gpCheckinUnitCardHtml(u, 'out'); }).join('');
    if (awaitingSection) awaitingSection.hidden = !awaiting.length;
    if (gridAwaiting) gridAwaiting.innerHTML = awaiting.map(gpCheckinAwaitingCardHtml).join('');
    if (blockedSection) blockedSection.hidden = !blockedUnits.length;
    if (gridBlocked) gridBlocked.innerHTML = blockedUnits.map(gpCheckinBlockedRowHtml).join('');
    // Contadores do seletor: validados / total de hospedes.
    var countFor = function (key) {
      var total = 0;
      var done = 0;
      units.forEach(function (u) {
        (Array.isArray(u.guests) ? u.guests : []).forEach(function (g) {
          total += 1;
          if (g[key]) done += 1;
        });
      });
      return total ? done + '/' + total : '';
    };
    var countIn = document.getElementById('checkin-count-in');
    var countOut = document.getElementById('checkin-count-out');
    if (countIn) countIn.textContent = countFor('checkin_at');
    if (countOut) countOut.textContent = countFor('checkout_at');
    gpApplyCheckinView();
  }

  // Duas telas lado a lado (Max, 12/12/2026): o seletor alterna
  // entre a lista de check-in e a de check-out, uma de cada vez.
  // A lista e a mesma; muda o uso (o servico que a linha preenche
  // no validador). "Aguardando alocacao" fica visivel nas duas.
  var gpCheckinView = 'in';

  function gpApplyCheckinView() {
    var groupIn = document.getElementById('checkin-group-in');
    var groupOut = document.getElementById('checkin-group-out');
    var viewLista = document.getElementById('checkin-view-lista');
    var viewEquipe = document.getElementById('panel-cadastro-equipe');
    if (groupIn) groupIn.hidden = gpCheckinView !== 'in';
    if (groupOut) groupOut.hidden = gpCheckinView !== 'out';
    if (viewLista) viewLista.hidden = gpCheckinView === 'equipe';
    if (viewEquipe) viewEquipe.hidden = gpCheckinView !== 'equipe';
    ['in', 'out', 'equipe'].forEach(function (view) {
      var btn = document.getElementById('checkin-switch-' + view);
      if (!btn) return;
      var active = gpCheckinView === view;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  function gpSetCheckinView(view) {
    // Equipe so existe para dono/admin: sem o botao, nao abre.
    if (view === 'equipe' && !document.getElementById('checkin-switch-equipe')) view = 'in';
    gpCheckinView = view;
    gpApplyCheckinView();
  }

  function gpBindCheckinSwitch() {
    ['in', 'out', 'equipe'].forEach(function (view) {
      var btn = document.getElementById('checkin-switch-' + view);
      if (!btn || btn.dataset.bound === 'true') return;
      btn.dataset.bound = 'true';
      btn.addEventListener('click', function () {
        gpSetCheckinView(view);
      });
    });
  }

  // Decisao 58 (Max, 11/12/2026): a recepcao tambem pode desmarcar um
  // check marcado por engano. Pede confirmacao + motivo (minimo 5
  // caracteres, mesma regra do admin), chama
  // bdc2027_partner_void_redemption e rele a lista — o check some da
  // linha. Erro aparece no mesmo lugar dos erros da lista
  // (#checkin-list-error). Nao cria check novo (Decisao 53).
  async function gpVoidCheckinRedemption(btn) {
    var participantId = btn.getAttribute('data-gp-void-participant');
    var service = btn.getAttribute('data-gp-void-service') || 'hospedagem_checkin';
    var guestName = btn.getAttribute('data-gp-void-name') || 'este hóspede';
    var serviceLabel = service === 'hospedagem_checkout' ? 'check-out' : 'check-in';
    var errorEl = document.getElementById('checkin-list-error');
    var errorMsgEl = document.getElementById('checkin-list-error-msg');
    var showError = function (msg) {
      if (errorEl) errorEl.hidden = false;
      if (errorMsgEl) errorMsgEl.textContent = msg;
    };
    if (!participantId) {
      showError('Não foi possível identificar o hóspede.');
      return;
    }
    var voidConfirm = global.GPPartnerCore && typeof global.GPPartnerCore.confirmAction === 'function'
      ? await global.GPPartnerCore.confirmAction({
          title: 'Desmarcar ' + serviceLabel + '?',
          description: guestName + ': o crédito volta a ficar disponível. O registro fica no histórico.',
          confirmLabel: 'Sim, desmarcar',
          requireReason: true
        })
      : { confirmed: false, reason: '' };
    if (!voidConfirm.confirmed) return;
    var reason = String(voidConfirm.reason || '').trim();
    var c = currentClient;
    if (!c) {
      showError('Cliente Supabase indisponível (sessão não iniciada).');
      return;
    }
    btn.disabled = true;
    try {
      var res = await c.rpc('bdc2027_partner_void_redemption', {
        p_participant_id: participantId,
        p_service_code: service,
        p_reason: reason
      });
      if (res.error) throw res.error;
      var data = res.data;
      if (!data || data.ok === false) {
        showError((data && data.error === 'credito_nao_usado')
          ? 'Este crédito não está marcado como usado (ou já foi desmarcado).'
          : (data && data.error_message) || 'Não foi possível desmarcar o crédito.');
        return;
      }
      loadCheckinList();
    } catch (err) {
      showError('Erro ao desmarcar: ' + (err && err.message ? err.message : 'Falha de comunicação.'));
    } finally {
      btn.disabled = false;
    }
  }

  function gpBindCheckinListClicks() {
    var contentEl = document.getElementById('checkin-list-content');
    if (!contentEl || contentEl.dataset.checkinBound === 'true') return;
    contentEl.dataset.checkinBound = 'true';
    contentEl.addEventListener('click', function (e) {
      var voidBtn = e.target && e.target.closest ? e.target.closest('[data-gp-void-participant]') : null;
      if (voidBtn && !voidBtn.disabled) {
        gpVoidCheckinRedemption(voidBtn);
        return;
      }
      var row = e.target && e.target.closest ? e.target.closest('[data-gp-checkin-code]') : null;
      if (!row || row.disabled) return;
      var code = row.getAttribute('data-gp-checkin-code');
      var service = row.getAttribute('data-gp-checkin-kind') || 'hospedagem_checkin';
      var codeInput = document.getElementById('voucher-code-input');
      var serviceSelect = document.getElementById('voucher-service-select');
      if (codeInput) codeInput.value = code;
      if (serviceSelect) {
        serviceSelect.value = service;
        // O select e customizado; sincroniza o rotulo visivel.
        if (typeof gpSyncAllCustomControls === 'function') gpSyncAllCustomControls();
      }
      var slot = document.getElementById('gp-qr-scanner-slot');
      if (slot && slot.scrollIntoView) slot.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (codeInput) codeInput.focus();
    });
  }

  function gpCheckinCsvCell(value) {
    return '"' + String(value == null ? '' : value).replace(/"/g, '""') + '"';
  }

  // Exportacao local a partir da lista ja carregada: a RPC de CSV
  // existente (bdc2027_partner_export_lodging_csv) nao tem o tipo
  // checkin_list — ela so devolve a rooming list sem codigo curto,
  // sem horarios de resgate e sem acompanhantes, e so de reservas
  // liberadas. A lista da caixa ja e a fonte unica, com os nomes
  // liberados desde a venda.
  function gpExportCheckinListCsv() {
    var data = currentCheckinListData;
    if (!data) {
      alert('A lista de check-in ainda não foi carregada.');
      return;
    }
    var rows = [];
    rows.push(['Quarto', 'Unidade', 'Hóspede', 'Check-in', 'Check-out', 'Data'].map(gpCheckinCsvCell).join(','));
    var pushUnit = function (unit, unitLabel) {
      var guests = Array.isArray(unit.guests) ? unit.guests : [];
      var room = unit.room_name || 'Quarto';
      var date = gpFormatShortDate(unit.check_in_date);
      if (!guests.length) {
        rows.push([room, unitLabel, 'Sem hóspedes vinculados', '', '', date].map(gpCheckinCsvCell).join(','));
        return;
      }
      guests.forEach(function (g) {
        rows.push([
          room,
          unitLabel,
          g.full_name || 'Hóspede',
          gpFormatRedemptionTime(g.checkin_at),
          gpFormatRedemptionTime(g.checkout_at),
          date
        ].map(gpCheckinCsvCell).join(','));
      });
    };
    (Array.isArray(data.units) ? data.units : []).forEach(function (u) {
      pushUnit(u, u.unit_label || u.room_name || 'Quarto');
    });
    (Array.isArray(data.awaiting_allocation) ? data.awaiting_allocation : []).forEach(function (u) {
      pushUnit(u, 'Aguardando alocação');
    });
    (Array.isArray(data.blocked_units) ? data.blocked_units : []).forEach(function (u) {
      rows.push([u.room_name || 'Quarto', u.unit_label || u.room_name || 'Quarto',
        'Bloqueado' + (u.reason ? ' — ' + u.reason : ''), '', '',
        gpFormatShortDate(u.start_date) + (u.end_date ? ' a ' + gpFormatShortDate(u.end_date) : '')]
        .map(gpCheckinCsvCell).join(','));
    });
    var now = new Date();
    var pad = function (n) { return String(n).padStart(2, '0'); };
    var stamp = now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate()) + '_' + pad(now.getHours()) + pad(now.getMinutes()) + pad(now.getSeconds());
    var csv = '\uFEFF' + rows.join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'checkin_checkout_' + stamp + '.csv');
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  async function loadCheckinList(client, estId) {
    var c = client || currentClient;
    var id = estId || currentEstId;
    var loadingEl = document.getElementById('checkin-list-loading');
    var errorEl = document.getElementById('checkin-list-error');
    var errorMsgEl = document.getElementById('checkin-list-error-msg');
    var emptyEl = document.getElementById('checkin-list-empty');
    var contentEl = document.getElementById('checkin-list-content');
    var retryBtn = document.getElementById('btn-retry-checkin-list');
    var exportBtn = document.getElementById('btn-export-checkin-csv');

    if (exportBtn && !exportBtn.dataset.bound) {
      exportBtn.dataset.bound = 'true';
      exportBtn.addEventListener('click', gpExportCheckinListCsv);
    }
    if (retryBtn && !retryBtn.dataset.bound) {
      retryBtn.dataset.bound = 'true';
      retryBtn.addEventListener('click', function () { loadCheckinList(); });
    }
    gpBindCheckinListClicks();
    gpBindCheckinSwitch();
    if (!window._gpCheckinPrintHook) {
      window._gpCheckinPrintHook = true;
      window.addEventListener('beforeprint', function () {
        var box = document.getElementById('panel-checkin-list');
        if (box) box.open = true;
      });
    }

    if (!c || !id) return;
    var request = ++checkinListRequest;
    if (loadingEl) loadingEl.hidden = false;
    if (errorEl) errorEl.hidden = true;
    if (emptyEl) emptyEl.hidden = true;
    if (contentEl) contentEl.hidden = true;
    if (retryBtn) retryBtn.hidden = true;
    try {
      var res = await c.rpc('bdc2027_partner_get_checkin_list', {
        p_inn_id: gpResolveOperationalInnId(currentEstablishmentData, id)
      });
      if (request !== checkinListRequest) return;
      if (loadingEl) loadingEl.hidden = true;
      if (res.error || !res.data || res.data.success === false) {
        console.warn('Erro retornado pela RPC bdc2027_partner_get_checkin_list:', res.error || (res.data && res.data.error));
        if (errorEl) {
          errorEl.hidden = false;
          if (errorMsgEl) errorMsgEl.textContent = (res.error && res.error.message) || (res.data && res.data.error) || 'Falha ao consultar a lista de check-in.';
        }
        if (retryBtn) retryBtn.hidden = false;
        return;
      }
      currentCheckinListData = res.data;
      gpRenderCheckinList();
    } catch (err) {
      if (request !== checkinListRequest) return;
      console.warn('Erro ao carregar lista de check-in:', err);
      if (loadingEl) loadingEl.hidden = true;
      if (errorEl) {
        errorEl.hidden = false;
        if (errorMsgEl) errorMsgEl.textContent = (err && err.message) || 'Falha ao consultar a lista de check-in.';
      }
      if (retryBtn) retryBtn.hidden = false;
    }
  }

  async function loadEstablishmentReservations(client, estId) {
    currentClient = client;
    currentEstId = estId;
    setupModalDismissals();
    gpBindHospSwitch();
    gpEnhanceAllSelectsAndDates(document);

    var loadingEl = document.getElementById('est-reservas-loading');
    var errorEl = document.getElementById('est-reservas-error');
    var errorMsgEl = document.getElementById('est-reservas-error-msg');
    var retryBtn = document.getElementById('btn-retry-reservas');

    if (retryBtn && !retryBtn.dataset.bound) {
      retryBtn.dataset.bound = 'true';
      retryBtn.addEventListener('click', function () {
        loadEstablishmentReservations(client, estId);
      });
    }

    if (!client || !estId) {
      if (loadingEl) loadingEl.hidden = true;
      return;
    }

    // Decisao 53 (Max, 11/12/2026): sem check-in por reserva — o
    // unico mecanismo de check e o leitor/validador de voucher.
    // Max, 12/12/2026: Filtros e card do hospede morreram; Mapa e
    // Lista leem o inventario completo, sem filtro de periodo.
    var request = ++inventoryRequest;
    currentUnitsData = [];
    currentReservationsData = [];
    ['hosp-summary-vagas', 'hosp-summary-hospedes', 'hosp-summary-quartos',
     'hosp-summary-vendidos', 'hosp-summary-faltam',
     'hosp-count-mapa', 'hosp-count-lista'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.textContent = id.indexOf('count') === -1 ? '—' : '';
    });
    if (loadingEl) loadingEl.hidden = false;
    if (errorEl) errorEl.hidden = true;

    try {
      gpUnitMapPeriodFilters = { startDate: null, endDate: null };
      var res = await client.rpc('bdc2027_partner_get_lodging_reservations', {
        p_inn_id: gpResolveOperationalInnId(currentEstablishmentData, estId),
        p_start_date: null,
        p_end_date: null,
        p_unit_id: null
      });
      if (request !== inventoryRequest) return;
      if (loadingEl) loadingEl.hidden = true;

      if (res.error || !res.data || res.data.success === false) {
        console.warn('Erro retornado pela RPC bdc2027_partner_get_lodging_reservations:', res.error || (res.data && res.data.error));
        if (errorEl) {
          errorEl.hidden = false;
          if (errorMsgEl) {
            errorMsgEl.textContent = (res.error && res.error.message) || (res.data && res.data.error) || 'Falha ao consultar o inventário de reservas.';
          }
        }
        return;
      }

      var payload = res.data;
      var units = Array.isArray(payload.units) ? payload.units : [];
      var reservations = Array.isArray(payload.reservations) ? payload.reservations : [];

      currentUnitsData = units;
      unitMapLoaded = true;
      currentReservationsData = reservations;

      // Sincroniza unidades do Mapa de Quartos com disponibilidade em tempo real
      if (currentEstablishmentData) {
        var op = currentEstablishmentData.operational_details || {};
        if (typeof op === 'string') op = JSON.parse(op);
        (op.rooms || []).forEach(function (room) {
          var candidates = units.filter(function (u) {
            return room.catalog_room_id ? room.catalog_room_id === u.room_id : room.name === u.room_name;
          });
          (room.physical_units || []).forEach(function (unit) {
            var match = global.GPRoomInventory.matchUnit(unit, candidates);
            if (match) unit.canonical_unit_id = match.canonical_unit_id;
          });
        });
        currentEstablishmentData.operational_details = op;
        renderEstablishmentFullData(currentEstablishmentData);
      }
      syncRoomMapUnits(units);
      // Lista e metricas da mesma resposta que alimenta o Mapa.
      gpRenderRoomList();

      // OS 84639: Carrega Bloqueios de Unidades e Solicitações de Troca
      try {
        loadUnitBlocks(client, estId);
        loadRoomExchanges(client, estId);
      } catch (errBlocksEx) {
        console.warn('Erro ao sincronizar bloqueios e trocas:', errBlocksEx);
      }
    } catch (err) {
      if (request !== inventoryRequest) return;
      console.warn('Exceção ao consultar reservas:', err);
      if (loadingEl) loadingEl.hidden = true;
      if (errorEl) {
        errorEl.hidden = false;
        if (errorMsgEl) errorMsgEl.textContent = err.message || 'Erro inesperado na consulta de reservas.';
      }
    }
  }

  // ============================================================
  // OS 28 — SUBMISSÃO DIRETA PELO PARCEIRO COM RÓTULO DINÂMICO
  // ============================================================
  function setupSubmissionButton(est, client) {
    var btn = document.getElementById('btn-submit-for-analysis');
    if (!btn || !est) return;

    var isAfterCorrections = est.status === 'awaiting_corrections' || (est.corrections_message && String(est.corrections_message).trim().length > 0);
    btn.textContent = isAfterCorrections ? 'Reenviar para análise' : 'Enviar para análise';

    btn.onclick = async function () {
      btn.disabled = true;
      var originalText = btn.textContent;
      btn.textContent = 'Enviando...';

      try {
        var name = (est.display_name || est.name || '').trim();
        if (!name) {
          alert('Por favor, preencha o nome do estabelecimento antes de enviar.');
          btn.disabled = false;
          btn.textContent = originalText;
          return;
        }

        var nowIso = new Date().toISOString();
        var responsible = est.responsible_name || 'Proprietário';

        var op = est.operational_details || {};
        if (typeof op === 'string') {
          try { op = JSON.parse(op); } catch (e) { op = {}; }
        }
        op.curation = op.curation || {};
        op.curation.history = Array.isArray(op.curation.history) ? op.curation.history : [];

        var submissionEntry = {
          id: 'sub-' + est.id + '-' + Date.now(),
          type: 'submission',
          event_type: 'submission',
          action: 'submitted',
          actor: responsible,
          submitted_at: nowIso,
          decided_at: nowIso,
          created_at: nowIso,
          reason: isAfterCorrections ? 'Reenvio de cadastro após ajustes solicitados' : 'Submissão inicial do estabelecimento para curadoria',
          text: isAfterCorrections ? 'Cadastro revisado e reenviado para conferência da curadoria.' : 'Cadastro completo enviado para análise da curadoria.'
        };
        op.curation.history.push(submissionEntry);

        var updatePayload = {
          status: 'submitted',
          updated_at: nowIso,
          operational_details: op
        };

        if (client) {
          try {
            await client.from('app_bdc2027_owner_registrations').update(updatePayload).eq('id', est.id);
          } catch (e) {
            console.warn('Erro ao atualizar via client:', e);
          }
        }

        Object.assign(est, updatePayload);

        var statusEl = document.getElementById('est-area-status');
        if (statusEl) {
          statusEl.textContent = 'Enviado para análise';
          statusEl.className = 'gp-status-text gp-status--pending';
        }

        btn.textContent = 'Enviado';
        btn.style.background = '#059669';
        btn.style.borderColor = '#059669';

        renderEstablishmentFullData(est);
        alert(isAfterCorrections ? 'Cadastro reenviado com sucesso para a curadoria!' : 'Cadastro enviado com sucesso para a curadoria!');
      } catch (err) {
        console.error('Erro na submissão:', err);
        alert('Ocorreu um erro ao enviar para análise: ' + (err.message || err));
        btn.disabled = false;
        btn.textContent = originalText;
      }
    };
  }

  // ============================================================
  // OS 84641 (FASE 3E) — SUBSISTEMA DE RELATÓRIOS OPERACIONAIS
  // ============================================================
  var reportsInitialized = false;

  function populateReportsUnitSelects() {
    var unitSelPeriodo = document.getElementById('rep-filter-unit');
    var unitSelHist = document.getElementById('rep-filter-hist-unit');
    if (!unitSelPeriodo && !unitSelHist) return;

    var optionsHtml = '<option value="">Todos os quartos</option>';
    if (Array.isArray(currentUnitsData)) {
      currentUnitsData.forEach(function (u) {
        var uId = u.canonical_unit_id || u.unit_id || u.id;
        var label = u.unit_label || (u.room_title + (u.unit_code ? ' - Unidade ' + u.unit_code : ''));
        if (uId && label) {
          optionsHtml += '<option value="' + gpEscapeHtml(uId) + '">' + gpEscapeHtml(label) + '</option>';
        }
      });
    }

    if (unitSelPeriodo) unitSelPeriodo.innerHTML = optionsHtml;
    if (unitSelHist) unitSelHist.innerHTML = optionsHtml;
  }

  var summaryReqSeq = 0;
  async function loadReportsSummary(client, innId, startDate, endDate) {
    var seq = ++summaryReqSeq;
    var badge = document.getElementById('rep-summary-period-badge');
    var scope = document.getElementById('panel-relatorios');
    function clear(message) {
      if (scope) scope.querySelectorAll('[id^="rep-metric-"]').forEach(function (el) { el.textContent = '\u2014'; });
      if (badge) badge.textContent = message;
    }
    function set(metric, value) {
      var el = document.getElementById('rep-metric-' + metric);
      if (el) el.textContent = Number.isSafeInteger(value) && value >= 0 ? String(value) : '\u2014';
    }
    if (!client || !innId) { clear('Sem sess\u00e3o ativa'); return; }
    clear('Carregando\u2026');
    try {
      var res = await client.rpc('bdc2027_partner_get_lodging_summary', {
        p_inn_id: innId, p_start_date: startDate || null, p_end_date: endDate || null
      });
      if (seq !== summaryReqSeq) return;
      if (res.error || !res.data || !res.data.success) { console.warn('Resumo RPC falhou:', res && res.error, res && res.data); throw new Error('Resumo indispon\u00edvel'); }
      var data = res.data;
      var u = data.units_summary || {};
      var r = data.reservations_summary || {};
      var x = data.exchanges_summary || {};
      set('total-units', u.total_units);
      set('avail-units', u.available_units);
      set('occ-units', u.occupied_units);
      set('block-units', u.blocked_units);
      set('confirmed-res', r.confirmed);
      set('pending-res', r.pending_valid);
      set('cancelled-res', Number.isSafeInteger(r.cancelled) && Number.isSafeInteger(r.expired) ? r.cancelled + r.expired : null);
      set('checkedin-guests', r.checked_in_guests);
      set('checkedout-guests', r.checked_out_guests);
      set('pending-ex', x.pending);
      set('approved-ex', x.approved);
      set('executed-ex', x.executed);
      set('rejected-ex', x.rejected);
      if (badge) badge.textContent = data.period ? formatDateBR(data.period.start_date) + ' a ' + formatDateBR(data.period.end_date) : 'Atualizado';
    } catch (err) {
      if (seq === summaryReqSeq) clear('N\u00e3o carregou');
    }
  }

  function refreshOpenSummary() {
    if (gpHospView === 'relatorios') loadReportsSummary(currentClient, currentEstId, '2027-05-14', '2027-05-16');
  }

  async function loadPeriodReport(client, innId, filters) {
    var loadingEl = document.getElementById('rep-periodo-loading');
    var errorEl = document.getElementById('rep-periodo-error');
    var errorMsgEl = document.getElementById('rep-periodo-error-msg');
    var emptyEl = document.getElementById('rep-periodo-empty');
    var tableWrap = document.getElementById('rep-periodo-table-wrap');
    var tbody = document.getElementById('rep-periodo-tbody');
    var dateErrorEl = document.getElementById('rep-periodo-date-error');

    if (!client || !innId || !tbody) return;

    var start = (filters && filters.startDate) || '2027-05-14';
    var end = (filters && filters.endDate) || '2027-05-16';

    // Validação estrita de intervalo de datas (Item 4.2 da OS)
    if (start && end && start > end) {
      if (dateErrorEl) dateErrorEl.hidden = false;
      if (loadingEl) loadingEl.hidden = true;
      if (tableWrap) tableWrap.hidden = true;
      if (emptyEl) emptyEl.hidden = true;
      return;
    } else {
      if (dateErrorEl) dateErrorEl.hidden = true;
    }

    if (loadingEl) loadingEl.hidden = false;
    if (errorEl) errorEl.hidden = true;
    if (emptyEl) emptyEl.hidden = true;
    if (tableWrap) tableWrap.hidden = true;

    try {
      var res = await client.rpc('bdc2027_partner_get_period_report', {
        p_inn_id: innId,
        p_start_date: start,
        p_end_date: end,
        p_unit_id: (filters && filters.unitId) || null,
        p_operational_state: (filters && filters.operationalState) || null,
        p_booking_mode: (filters && filters.bookingMode) || null
      });

      if (loadingEl) loadingEl.hidden = true;

      if (res.error || !res.data || res.data.success === false) {
        if (errorEl) {
          errorEl.hidden = false;
          if (errorMsgEl) errorMsgEl.textContent = (res.error && res.error.message) || (res.data && res.data.error) || 'Erro ao consultar relatório de reservas.';
        }
        return;
      }

      var items = Array.isArray(res.data.items) ? res.data.items : [];
      if (items.length === 0) {
        if (emptyEl) emptyEl.hidden = false;
        return;
      }

      var rowsHtml = items.map(function (it) {
        var modeLabel = it.booking_mode === 'private' ? 'Privativo' : 'Coletivo';
        var modeBadgeCls = it.booking_mode === 'private' ? 'gp-status--approved' : 'gp-status--submitted';

        var stateLabels = {
          confirmed: { label: 'Confirmada', cls: 'gp-status--approved' },
          checked_in: { label: 'Check-in', cls: 'gp-status--review' },
          checked_out: { label: 'Check-out', cls: 'gp-status--archived' },
          hold: { label: 'Retida', cls: 'gp-status--pending' },
          cancelled: { label: 'Cancelada', cls: 'gp-status--rejected' }
        };
        var st = stateLabels[it.operational_state] || { label: '—', cls: 'gp-status--archived' };

        var guestsText = (it.guests || []).map(function (g) {
          return gpEscapeHtml(g.name || 'Hóspede') + (g.cpf_masked ? ' <span class="gp-rep-cpf">' + gpEscapeHtml(g.cpf_masked) + '</span>' : '');
        }).join('<br>') || '<span class="gp-rep-muted">—</span>';
        var roomLabel = it.unit_label || ((it.room_title || '—') + (it.unit_code ? ' · ' + it.unit_code : ''));

        return (
          '<tr>' +
            '<td class="gp-rep-order">' + gpEscapeHtml(it.order_code || '—') + '</td>' +
            '<td class="gp-rep-room">' + gpEscapeHtml(roomLabel) + '</td>' +
            '<td><span class="gp-status-text ' + modeBadgeCls + '">' + modeLabel + '</span></td>' +
            '<td><span class="gp-status-text ' + st.cls + '">' + st.label + '</span></td>' +
            '<td>' + formatDateBR(it.check_in_date) + ' a ' + formatDateBR(it.check_out_date) + '</td>' +
            '<td class="gp-rep-nights">' + (it.nights === null || it.nights === undefined ? '—' : gpEscapeHtml(it.nights)) + '</td>' +
            '<td>' + guestsText + '</td>' +
          '</tr>'
        );
      }).join('');

      tbody.innerHTML = rowsHtml;
      if (tableWrap) tableWrap.hidden = false;
    } catch (err) {
      if (loadingEl) loadingEl.hidden = true;
      if (errorEl) {
        errorEl.hidden = false;
        if (errorMsgEl) errorMsgEl.textContent = err.message || 'Erro inesperado na consulta.';
      }
    }
  }

  async function loadUnitOccupancyReport(client, innId, startDate, endDate) {
    var loadingEl = document.getElementById('rep-ocupacao-loading');
    var errorEl = document.getElementById('rep-ocupacao-error');
    var errorMsgEl = document.getElementById('rep-ocupacao-error-msg');
    var emptyEl = document.getElementById('rep-ocupacao-empty');
    var gridEl = document.getElementById('rep-ocupacao-grid');

    if (!client || !innId || !gridEl) return;

    if (loadingEl) loadingEl.hidden = false;
    if (errorEl) errorEl.hidden = true;
    if (emptyEl) emptyEl.hidden = true;
    gridEl.innerHTML = '';

    try {
      var res = await client.rpc('bdc2027_partner_get_unit_occupancy', {
        p_inn_id: innId,
        p_start_date: startDate || '2027-05-14',
        p_end_date: endDate || '2027-05-16'
      });

      if (loadingEl) loadingEl.hidden = true;

      if (res.error || !res.data || res.data.success === false) {
        if (errorEl) {
          errorEl.hidden = false;
          if (errorMsgEl) errorMsgEl.textContent = (res.error && res.error.message) || (res.data && res.data.error) || 'Erro ao consultar ocupação.';
        }
        return;
      }

      var units = Array.isArray(res.data.units) ? res.data.units : [];
      if (units.length === 0) {
        if (emptyEl) emptyEl.hidden = false;
        return;
      }

      var cardsHtml = units.map(function (u) {
        var statusBadgeHtml = '';
        if (u.temporal_status === 'blocked' || u.is_blocked) {
          statusBadgeHtml = '<span class="gp-status-text gp-status--occupied-now">Bloqueado</span>';
        } else if (u.temporal_status === 'occupied' || u.is_occupied) {
          statusBadgeHtml = '<span class="gp-status-text gp-status--reserved-future">Ocupado</span>';
        } else {
          statusBadgeHtml = '<span class="gp-status-text gp-status--approved">Disponível</span>';
        }

        var periodStateLabels = { confirmed: 'Confirmada', checked_in: 'Check-in', checked_out: 'Check-out', hold: 'Retida', cancelled: 'Cancelada' };
        var occPeriodsHtml = (u.occupied_periods || []).map(function (p) {
          var pState = periodStateLabels[p.status];
          return '<div>Reserva · ' + formatDateBR(p.start) + ' a ' + formatDateBR(p.end) + (pState ? ' · ' + pState : '') + '</div>';
        }).join('') || '<div class="gp-rep-muted">Sem reservas no período.</div>';

        var blkPeriodsHtml = (u.blocked_periods || []).map(function (b) {
          return '<div class="gp-rep-blocked">Bloqueio · ' + formatDateBR(b.start) + ' a ' + formatDateBR(b.end) + (b.reason ? ' — ' + gpEscapeHtml(b.reason) : '') + '</div>';
        }).join('');
        var occRoomLabel = u.unit_label || ((u.room_title || '—') + (u.unit_code ? ' · ' + u.unit_code : ''));

        return (
          '<div class="gp-occupancy-card">' +
            '<div class="gp-occupancy-card-header">' +
              '<h4>' + gpEscapeHtml(occRoomLabel) + '</h4>' +
              statusBadgeHtml +
            '</div>' +
            '<div class="gp-rep-capacity">' +
              '<span>Capacidade <strong>' + (u.physical_capacity === null || u.physical_capacity === undefined ? '—' : gpEscapeHtml(u.physical_capacity)) + '</strong></span>' +
              '<span>Vagas <strong>' + (u.commercial_capacity === null || u.commercial_capacity === undefined ? '—' : gpEscapeHtml(u.commercial_capacity)) + '</strong></span>' +
            '</div>' +
            '<div class="gp-occupancy-periods-box">' +
              '<div class="gp-rep-periods-title">Períodos</div>' +
              occPeriodsHtml +
              blkPeriodsHtml +
            '</div>' +
          '</div>'
        );
      }).join('');

      gridEl.innerHTML = cardsHtml;
    } catch (err) {
      if (loadingEl) loadingEl.hidden = true;
      if (errorEl) {
        errorEl.hidden = false;
        if (errorMsgEl) errorMsgEl.textContent = err.message || 'Erro inesperado ao consultar ocupação.';
      }
    }
  }

  async function loadOperationalHistoryReport(client, innId, filters) {
    var loadingEl = document.getElementById('rep-hist-loading');
    var errorEl = document.getElementById('rep-hist-error');
    var errorMsgEl = document.getElementById('rep-hist-error-msg');
    var emptyEl = document.getElementById('rep-hist-empty');
    var listEl = document.getElementById('rep-hist-list');

    if (!client || !innId || !listEl) return;

    if (loadingEl) loadingEl.hidden = false;
    if (errorEl) errorEl.hidden = true;
    if (emptyEl) emptyEl.hidden = true;
    listEl.innerHTML = '';

    try {
      var res = await client.rpc('bdc2027_partner_get_operational_history', {
        p_inn_id: innId,
        p_start_date: (filters && filters.startDate) || null,
        p_end_date: (filters && filters.endDate) || null,
        p_action: (filters && filters.action) || null,
        p_unit_id: (filters && filters.unitId) || null,
        p_limit: (filters && filters.limit) ? parseInt(filters.limit, 10) : 50
      });

      if (loadingEl) loadingEl.hidden = true;

      if (res.error || !res.data || res.data.success === false) {
        if (errorEl) {
          errorEl.hidden = false;
          if (errorMsgEl) errorMsgEl.textContent = (res.error && res.error.message) || (res.data && res.data.error) || 'Erro ao consultar histórico.';
        }
        return;
      }

      var events = Array.isArray(res.data.events) ? res.data.events : [];
      if (events.length === 0) {
        if (emptyEl) emptyEl.hidden = false;
        return;
      }

      var itemsHtml = events.map(function (ev) {
        var actionCls = 'gp-history-item';
        if (ev.action === 'check_in') actionCls += ' gp-history-item--checkin';
        else if (ev.action === 'check_out') actionCls += ' gp-history-item--checkout';
        else if (ev.action && ev.action.includes('block')) actionCls += ' gp-history-item--block';
        else if (ev.action && ev.action.includes('exchange')) actionCls += ' gp-history-item--exchange';

        var dtStr = ev.timestamp ? new Date(ev.timestamp).toLocaleString('pt-BR') : '—';
        var detailsObj = (ev.details && typeof ev.details === 'object') ? ev.details : {};
        var detailParts = [];
        if (detailsObj.notes) detailParts.push('Nota: ' + detailsObj.notes);
        if (detailsObj.reason) detailParts.push('Motivo: ' + detailsObj.reason);
        if (detailsObj.to_unit_label) detailParts.push('Destino: ' + detailsObj.to_unit_label);
        var actionLabelsHist = {
          check_in: 'Check-in', check_out: 'Check-out',
          block_created: 'Bloqueio criado', block_released: 'Bloqueio liberado',
          exchange_requested: 'Troca solicitada', exchange_approved: 'Troca aprovada',
          exchange_rejected: 'Troca recusada', exchange_executed: 'Troca executada',
          exchange_cancelled: 'Troca cancelada'
        };
        var actionText = ev.action_label || actionLabelsHist[ev.action] || 'Evento';

        return (
          '<div class="' + actionCls + '">' +
            '<div class="gp-history-header">' +
              '<div class="gp-rep-history-title">' +
                '<strong>' + gpEscapeHtml(actionText) + '</strong>' +
                (ev.unit_label ? '<span class="gp-rep-unit">' + gpEscapeHtml(ev.unit_label) + '</span>' : '') +
              '</div>' +
              '<div class="gp-history-timestamp">' + gpEscapeHtml(dtStr) + '</div>' +
            '</div>' +
            (detailParts.length ? '<div class="gp-rep-history-details">' + gpEscapeHtml(detailParts.join(' · ')) + '</div>' : '') +
            (ev.actor_label ? '<div class="gp-history-actor">Operador: ' + gpEscapeHtml(ev.actor_label) + '</div>' : '') +
          '</div>'
        );
      }).join('');

      listEl.innerHTML = itemsHtml;
    } catch (err) {
      if (loadingEl) loadingEl.hidden = true;
      if (errorEl) {
        errorEl.hidden = false;
        if (errorMsgEl) errorMsgEl.textContent = err.message || 'Erro inesperado na consulta do histórico.';
      }
    }
  }

  async function exportReportCSV(client, innId, reportType, startDate, endDate, extraParams) {
    if (!client || !innId) return;
    extraParams = extraParams || {};

    // Validação estrita de intervalo de datas (Item 4.5 da OS)
    // Se intervalo for invertido na exportação de reservas, bloqueia e exibe alerta existente sem chamar a RPC
    if (reportType === 'reservations' && startDate && endDate && startDate > endDate) {
      var dateErrorEl = document.getElementById('rep-periodo-date-error');
      if (dateErrorEl) dateErrorEl.hidden = false;
      return;
    } else if (reportType === 'reservations') {
      var dateErrorEl = document.getElementById('rep-periodo-date-error');
      if (dateErrorEl) dateErrorEl.hidden = true;
    }

    try {
      var rpcParams = {
        p_inn_id: innId,
        p_start_date: reportType === 'reservations' ? (startDate || '2027-05-14') : (startDate || null),
        p_end_date: reportType === 'reservations' ? (endDate || '2027-05-16') : (endDate || null),
        p_report_type: reportType,
        p_action: extraParams.action || null,
        p_unit_id: extraParams.unitId || null,
        p_limit: extraParams.limit ? parseInt(extraParams.limit, 10) : 50
      };

      var res = await client.rpc('bdc2027_partner_export_lodging_csv', rpcParams);

      if (res.error || !res.data || res.data.success === false) {
        alert('Não exportou: ' + ((res.error && res.error.message) || (res.data && res.data.error) || 'erro desconhecido'));
        return;
      }

      var csvContent = res.data.csv_content || '';
      var filename = res.data.filename || ('relatorio_' + reportType + '.csv');

      var blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', filename);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Erro na exportação CSV:', err);
      alert('Falha ao exportar CSV: ' + err.message);
    }
  }

  function setupReportsArea() {
    if (reportsInitialized) return;
    reportsInitialized = true;

    populateReportsUnitSelects();

    // Subabas de Relatórios
    var subtabBtns = document.querySelectorAll('.gp-subtab-btn[data-subtab^="rep-"]');
    var subpanels = [
      document.getElementById('subpanel-rep-periodo'),
      document.getElementById('subpanel-rep-ocupacao'),
      document.getElementById('subpanel-rep-historico')
    ];

    subtabBtns.forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        var targetId = btn.getAttribute('data-subtab');

        subtabBtns.forEach(function (b) {
          var isTarget = b.getAttribute('data-subtab') === targetId;
          b.classList.toggle('active', isTarget);
          b.style.color = '';
        });

        subpanels.forEach(function (p) {
          if (p) p.hidden = (p.id !== ('subpanel-' + targetId));
        });
      });
    });

    // Filtros de Relatório por Período
    var btnFilterPeriodo = document.getElementById('btn-filter-rep-periodo');
    var btnClearPeriodo = document.getElementById('btn-clear-rep-periodo');
    var btnRetryPeriodo = document.getElementById('btn-retry-rep-periodo');

    var getPeriodFilters = function () {
      var s = document.getElementById('rep-filter-start-date');
      var e = document.getElementById('rep-filter-end-date');
      var u = document.getElementById('rep-filter-unit');
      var st = document.getElementById('rep-filter-operational-state');
      var m = document.getElementById('rep-filter-booking-mode');
      return {
        startDate: s ? s.value : '2027-05-14',
        endDate: e ? e.value : '2027-05-16',
        unitId: u ? u.value : null,
        operationalState: st ? st.value : null,
        bookingMode: m ? m.value : null
      };
    };

    if (btnFilterPeriodo) {
      btnFilterPeriodo.addEventListener('click', function () {
        loadPeriodReport(currentClient, currentEstId, getPeriodFilters());
      });
    }

    if (btnClearPeriodo) {
      btnClearPeriodo.addEventListener('click', function () {
        var s = document.getElementById('rep-filter-start-date');
        var e = document.getElementById('rep-filter-end-date');
        var u = document.getElementById('rep-filter-unit');
        var st = document.getElementById('rep-filter-operational-state');
        var m = document.getElementById('rep-filter-booking-mode');
        if (s) s.value = '2027-05-14';
        if (e) e.value = '2027-05-16';
        if (u) u.value = '';
        if (st) st.value = '';
        if (m) m.value = '';
        loadPeriodReport(currentClient, currentEstId, getPeriodFilters());
      });
    }

    if (btnRetryPeriodo) {
      btnRetryPeriodo.addEventListener('click', function () {
        loadPeriodReport(currentClient, currentEstId, getPeriodFilters());
      });
    }

    // Filtros de Ocupação
    var btnFilterOcupacao = document.getElementById('btn-filter-rep-ocupacao');
    var btnRetryOcupacao = document.getElementById('btn-retry-rep-ocupacao');

    var getOcupacaoDates = function () {
      var s = document.getElementById('rep-ocupacao-start-date');
      var e = document.getElementById('rep-ocupacao-end-date');
      return {
        start: s ? s.value : '2027-05-14',
        end: e ? e.value : '2027-05-16'
      };
    };

    if (btnFilterOcupacao) {
      btnFilterOcupacao.addEventListener('click', function () {
        var d = getOcupacaoDates();
        loadUnitOccupancyReport(currentClient, currentEstId, d.start, d.end);
      });
    }

    if (btnRetryOcupacao) {
      btnRetryOcupacao.addEventListener('click', function () {
        var d = getOcupacaoDates();
        loadUnitOccupancyReport(currentClient, currentEstId, d.start, d.end);
      });
    }

    // Filtros de Histórico
    var btnFilterHist = document.getElementById('btn-filter-rep-hist');
    var btnClearHist = document.getElementById('btn-clear-rep-hist');
    var btnRetryHist = document.getElementById('btn-retry-rep-hist');

    var getHistFilters = function () {
      var act = document.getElementById('rep-filter-hist-action');
      var u = document.getElementById('rep-filter-hist-unit');
      var lim = document.getElementById('rep-filter-hist-limit');
      return {
        action: act ? act.value : null,
        unitId: u ? u.value : null,
        limit: lim ? lim.value : 50
      };
    };

    if (btnFilterHist) {
      btnFilterHist.addEventListener('click', function () {
        loadOperationalHistoryReport(currentClient, currentEstId, getHistFilters());
      });
    }

    if (btnClearHist) {
      btnClearHist.addEventListener('click', function () {
        var act = document.getElementById('rep-filter-hist-action');
        var u = document.getElementById('rep-filter-hist-unit');
        var lim = document.getElementById('rep-filter-hist-limit');
        if (act) act.value = '';
        if (u) u.value = '';
        if (lim) lim.value = '50';
        loadOperationalHistoryReport(currentClient, currentEstId, getHistFilters());
      });
    }

    if (btnRetryHist) {
      btnRetryHist.addEventListener('click', function () {
        loadOperationalHistoryReport(currentClient, currentEstId, getHistFilters());
      });
    }

  }

  function loadAllReportsData() {
    if (!currentClient || !currentEstId) return;
    populateReportsUnitSelects();
    loadReportsSummary(currentClient, currentEstId, '2027-05-14', '2027-05-16');
    loadPeriodReport(currentClient, currentEstId, { startDate: '2027-05-14', endDate: '2027-05-16' });
    loadUnitOccupancyReport(currentClient, currentEstId, '2027-05-14', '2027-05-16');
    loadOperationalHistoryReport(currentClient, currentEstId, { limit: 50 });
  }

  async function initEstabelecimentoArea() {
    var loadingEl = document.getElementById('est-area-loading');
    var notFoundEl = document.getElementById('est-area-not-found');
    var contentEl = document.getElementById('est-area-content');
    if (!loadingEl || !notFoundEl || !contentEl) return;

    var client = global.GPAuth && global.GPAuth.getClient();
    if (!client) {
      loadingEl.textContent = 'Erro ao inicializar cliente de autenticação.';
      return;
    }

    var sessionRes = await client.auth.getSession();
    var session = sessionRes && sessionRes.data && sessionRes.data.session;
    if (!session || !session.user) {
      global.location.replace('../../criar-conta/index.html');
      return;
    }

    var params = new URLSearchParams((global.location && global.location.search) || '');
    var estId = (global.GPPartnerCore && typeof global.GPPartnerCore.getEstablishmentIdFromUrl === 'function')
      ? global.GPPartnerCore.getEstablishmentIdFromUrl()
      : params.get('id');
    currentEstId = estId;

    var core = global.GPPartnerCore;

    function revokeEstPageImmediately(reason) {
      if (core && typeof core.revokePageImmediately === 'function') {
        core.revokePageImmediately({
          contentEl: contentEl,
          loginUrl: '../../criar-conta/index.html',
          dashboardUrl: '../index.html',
          reason: reason
        });
        return;
      }
      if (contentEl) {
        contentEl.hidden = true;
        contentEl.innerHTML = '';
      }
      var r = String(reason || '').toLowerCase();
      if (r === 'unauthenticated' || r === 'signed_out') {
        global.location.replace('../../criar-conta/index.html');
        return;
      }
      var q = r === 'revoked_or_inactive' ? 'revoked' : 'unauthorized';
      global.location.replace('../index.html?access_denied=' + q);
    }

    var effectiveAccess = null;
    var found = null;
    var evalAcc = null;

    if (estId && core && typeof core.loadEstablishmentBundle === 'function') {
      var bundle = await core.loadEstablishmentBundle(client, estId);
      if (!bundle || !bundle.ok) {
        loadingEl.hidden = true;
        if (bundle && bundle.denied) {
          revokeEstPageImmediately(bundle.reason || 'revoked_or_inactive');
          return;
        }
        notFoundEl.hidden = false;
        return;
      }
      found = bundle.establishment;
      effectiveAccess = bundle.access;
      evalAcc = bundle.evaluatedAccess || core.evaluateAccess(effectiveAccess);
    } else if (estId) {
      effectiveAccess = await loadEffectiveAccess(client, estId);
      var effRel = effectiveAccess && effectiveAccess.relationship ? String(effectiveAccess.relationship).toLowerCase() : '';
      var hasInitialEstAccess = Boolean(effectiveAccess && effectiveAccess.has_access === true && (effRel === 'owner' || effRel === 'admin' || effRel === 'staff_active'));
      if (!hasInitialEstAccess) {
        loadingEl.hidden = true;
        revokeEstPageImmediately((effectiveAccess && effectiveAccess.access_denied_reason) || 'revoked_or_inactive');
        return;
      }
      try {
        var dbRes = await client
          .from('app_bdc2027_owner_registrations')
          .select('*')
          .eq('id', estId)
          .single();
        if (!dbRes.error && dbRes.data) {
          found = dbRes.data;
        }
      } catch (errDb) {}
    }

    loadingEl.hidden = true;
    if (!found) {
      notFoundEl.hidden = false;
      return;
    }

    if (core && typeof core.setupLiveAccessGuard === 'function') {
      global._gpVerifyLiveAccess = core.setupLiveAccessGuard({
        client: client,
        establishmentId: found.id,
        contentEl: contentEl,
        loginUrl: '../../criar-conta/index.html',
        dashboardUrl: '../index.html'
      });
    }

    var typeEl = document.getElementById('est-area-type');
    var nameEl = document.getElementById('est-area-name');
    var statusEl = document.getElementById('est-area-status');
    var editBtn = document.getElementById('btn-edit-establishment');

    var typeLabels = {
      pousada: 'Pousada / Hospedagem',
      restaurante: 'Restaurante / Bar',
      flexboat: 'Transporte Marítimo',
      outros: 'Serviços'
    };
    var rawType = (core && typeof core.normalizeCategory === 'function')
      ? core.normalizeCategory(found.establishment_type || found.type || 'pousada')
      : String(found.establishment_type || found.type || 'pousada').toLowerCase();
    // OS 84748 / OS 84755: Proteção contra acesso à rota errada — redireciona nichos não-pousada via GPPartnerCore
    if (rawType === 'restaurante' || rawType === 'flexboat' || rawType === 'outros') {
      var nicheTarget = (core && typeof core.resolveEstablishmentHref === 'function')
        ? core.resolveEstablishmentHref(found, '../../')
        : ('../../' + (rawType === 'restaurante' ? 'restaurantes' : (rawType === 'flexboat' ? 'transporte-maritimo' : 'outros-parceiros')) + '/index.html?id=' + encodeURIComponent(found.id));
      global.location.replace(nicheTarget);
      return;
    }

    var rawStatus = String(found.status || 'submitted').toLowerCase();
    var stInfoObj = (core && typeof core.getStatusInfo === 'function')
      ? core.getStatusInfo(rawStatus)
      : { label: found.status || 'Pendente', cls: 'gp-status--pending' };
    var stInfo = { text: stInfoObj.label, cls: stInfoObj.cls };

    if (typeEl) typeEl.textContent = typeLabels[rawType] || rawType;
    if (nameEl) nameEl.textContent = found.display_name || found.name || 'Sem nome';
    if (statusEl) {
      statusEl.textContent = stInfo.text;
      statusEl.className = 'gp-status-text ' + stInfo.cls;
    }
    // Max (12/12/2026): o endereco nao aparece mais na pagina do
    // estabelecimento (todos os cadastros). O dado continua no
    // cadastro/banco — so nao e mostrado aqui.
    if (editBtn) editBtn.href = '../../cadastro-estabelecimento/index.html?id=' + encodeURIComponent(found.id);
    var manageRoomsBtn = document.getElementById('btn-gerenciar-quartos');
    if (manageRoomsBtn) manageRoomsBtn.href = '../../cadastro-estabelecimento/index.html?id=' + encodeURIComponent(found.id);

    contentEl.hidden = false;

    currentClient = client;
    var isOwnerOrAdminUser = evalAcc
      ? evalAcc.isOwnerOrAdmin
      : Boolean(effectiveAccess && (effectiveAccess.relationship === 'owner' || effectiveAccess.relationship === 'admin' || effectiveAccess.is_owner === true || effectiveAccess.is_admin === true));
    var effCanValidate = evalAcc
      ? evalAcc.canValidateVouchers
      : (isOwnerOrAdminUser || Boolean(effectiveAccess && effectiveAccess.can_validate_vouchers === true));
    var isScannerOnlyUser = evalAcc
      ? evalAcc.isScannerOnly
      : (!isOwnerOrAdminUser && effCanValidate && !(effectiveAccess && (effectiveAccess.can_checkin_reservation === true || effectiveAccess.can_view_reports === true)));

    if (isScannerOnlyUser) {
      // OS 84741 / OS 84752: Scanner acessa exclusivamente o leitor/validador de voucher
      setupVoucherValidation(client, found.id);
      loadCheckinList(client, found.id);
      applyEffectiveAccessToUI(effectiveAccess);
      setupAreaNavigation();
      return;
    }

    // Renderiza Dados Reais de Quartos, Unidades, Operação e Curadoria
    var operational = found.operational_details || {};
    if (typeof operational === 'string') operational = JSON.parse(operational);
    await global.GPRoomInventory.resolveLegacy(client, found.id, operational.rooms || []);
    renderEstablishmentFullData(found);
    if (isOwnerOrAdminUser) {
      setupSubmissionButton(found, client);
    }

    // Inicializa Validador (apenas se autorizado) e Equipe (SOMENTE proprietario ou admin)
    gpClearStaffMessage();
    if (effCanValidate) {
      setupVoucherValidation(client, found.id);
    }
    applyEffectiveAccessToUI(effectiveAccess);
    if (isOwnerOrAdminUser) {
      handleStaffActions(client, found.id);
      loadStaffList(client, found.id);
    }
    loadEstablishmentReservations(client, found.id);
    loadCheckinList(client, found.id);

    // OS 84639: Subabas e Ações de Bloqueio e Troca de Acomodação
    setupSubtabNavigation();
    setupBlockAndExchangeActions();

    // OS 84641: Relatórios Operacionais e Auditoria de Hospedagem
    setupReportsArea();

    // Inicializa Navegação das 7 Áreas Operacionais (OS 84629)
    setupAreaNavigation();
  }

  function setupAreaNavigation() {
    gpEnhanceAllSelectsAndDates(document);
    var tabBtns = document.querySelectorAll('.gp-est-tab-btn');
    var panels = document.querySelectorAll('.gp-est-panel');
    if (!tabBtns.length || !panels.length) return null;

    var validTabs = ['visao-geral', 'mapa-quartos', 'hospedes-reservas', 'checkin-checkout', 'relatorios', 'cadastro-equipe', 'curadoria'];
    var isScannerOnly = Boolean(
      gpCurrentEffectiveAccess &&
      gpCurrentEffectiveAccess.relationship === 'staff_active' &&
      String(gpCurrentEffectiveAccess.role || '').toLowerCase() === 'scanner'
    );

    function activateTab(tabId, updateHash) {
      if (isScannerOnly) {
        tabId = 'checkin-checkout';
      }
      var parentTab = { relatorios: 'hospedes-reservas', curadoria: 'visao-geral', 'mapa-quartos': 'hospedes-reservas', 'cadastro-equipe': 'checkin-checkout' }[tabId];
      if (parentTab) {
        if (tabId === 'relatorios') gpSetHospView('relatorios');
        if (tabId === 'cadastro-equipe') gpSetCheckinView('equipe');
        if (tabId === 'curadoria') {
          var subPanel = document.getElementById('panel-curadoria');
          if (subPanel && !subPanel.hidden) subPanel.open = true;
        }
        tabId = parentTab;
      }
      if (!validTabs.includes(tabId)) {
        tabId = isScannerOnly ? 'checkin-checkout' : 'visao-geral';
      }

      tabBtns.forEach(function (btn) {
        var isTarget = btn.getAttribute('data-tab') === tabId;
        btn.classList.toggle('active', isTarget);
        btn.setAttribute('aria-selected', isTarget ? 'true' : 'false');
      });

      panels.forEach(function (p) {
        var isTarget = p.id === ('panel-' + tabId);
        p.classList.toggle('active', isTarget);
      });

      if (updateHash && typeof window !== 'undefined' && window.location) {
        if (window.history && window.history.replaceState) {
          window.history.replaceState(null, '', '#' + tabId);
        } else {
          window.location.hash = '#' + tabId;
        }
      }
    }

    tabBtns.forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        var tabId = btn.getAttribute('data-tab');
        activateTab(tabId, true);
      });
    });

    if (typeof window !== 'undefined') {
      window.addEventListener('hashchange', function () {
        var hash = (window.location.hash || '').replace('#', '').trim();
        if (hash && validTabs.includes(hash)) {
          activateTab(hash, false);
        }
      });

      var initialHash = (window.location.hash || '').replace('#', '').trim();
      if (initialHash && validTabs.includes(initialHash) && !isScannerOnly) {
        activateTab(initialHash, false);
      } else {
        activateTab(isScannerOnly ? 'checkin-checkout' : 'visao-geral', false);
      }
    }

    return {
      activateTab: activateTab
    };
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initEstabelecimentoArea);
    } else {
      initEstabelecimentoArea();
    }
  }

  global.GPEstablishmentArea = {
    initEstabelecimentoArea: initEstabelecimentoArea,
    setupVoucherValidation: setupVoucherValidation,
    readerCore: {
      normalizeCode: gpReaderNormalizeCode,
      saoPauloParts: gpReaderSaoPauloParts,
      mealServicesForWeekday: gpReaderMealServicesForWeekday,
      isTransientError: gpReaderIsTransientError,
      backoffMs: gpReaderBackoffMs,
      presenceSuppresses: gpReaderPresenceSuppresses,
      queueItemsConflict: gpReaderQueueItemsConflict,
      validateConfirmation: gpReaderValidateConfirmation
    },
    renderEstablishmentFullData: renderEstablishmentFullData,
    setupAreaNavigation: setupAreaNavigation,
    loadReportsSummary: loadReportsSummary,
    loadPeriodReport: loadPeriodReport,
    loadUnitOccupancyReport: loadUnitOccupancyReport,
    loadOperationalHistoryReport: loadOperationalHistoryReport,
    exportReportCSV: exportReportCSV,
    loadAllReportsData: loadAllReportsData
  };
})(typeof window !== 'undefined' ? window : globalThis);
