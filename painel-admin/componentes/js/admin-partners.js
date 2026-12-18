/* ============================================================
   PAINEL ADMIN — Controlador da Aba Gestão de Parceiros v2.1
   Integração real com RPCs bdc2027_owner_admin_update,
   bdc2027_partner_account_admin_update, bdc2027_partner_account_admin_set_status
   ============================================================ */
(function (global) {
  'use strict';

  var state = {
    accounts: [],
    establishments: [],
    adminBlockNotifs: [],
    adminSaleNotifs: [],
    adminAttentionNotifs: [],
    accountsLoading: false,
    accountsError: null,
    establishmentsError: null,
    selectedAccount: null,
    selectedEstablishment: null
  };

  function escapeHtml(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function deduplicateAccounts(list) {
    var seen = {};
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function (item) {
      if (!item || typeof item !== 'object') return;
      var key = String(item.user_id || item.email || '').trim().toLowerCase();
      if (!key || seen[key]) return;
      seen[key] = true;
      out.push(item);
    });
    return out;
  }

  function formatAccountStatusBadge(status) {
    var st = String(status || 'active').toLowerCase();
    if (st === 'blocked' || st === 'suspended') {
      return { label: 'Bloqueada', cls: 'partner-status--blocked' };
    }
    if (st === 'pending_verification') {
      return { label: 'Aguardando verificação', cls: 'partner-status--pending' };
    }
    return { label: 'Ativa', cls: 'partner-status--active' };
  }

  function formatAccountEstablishmentsCell(acc) {
    var count = acc.establishments_count != null
      ? Number(acc.establishments_count)
      : state.establishments.filter(function (e) { return e.owner_user_id === acc.user_id && !e.is_soft_deleted && String(e.status || '').toLowerCase() !== 'archived'; }).length;

    var names = [];
    if (Array.isArray(acc.establishments_summary)) {
      names = acc.establishments_summary
        .map(function (it) { return it && (it.display_name || it.name); })
        .filter(Boolean);
    } else if (typeof acc.establishments_summary === 'string' && acc.establishments_summary.trim()) {
      names = [acc.establishments_summary.trim()];
    }

    var parts = ['<strong class="adm-partners-count">' + count + '</strong>'];
    if (names.length > 0) {
      parts.push('<span class="adm-partners-names" title="' + escapeHtml(names.join(', ')) + '"> ' + escapeHtml(names.join(' · ')) + '</span>');
    }

    var staffActiveCount = Number(acc.staff_links_count || 0);
    var staffRevokedCount = Number(acc.staff_revoked_count || 0);
    if (staffActiveCount > 0) {
      parts.push('<div class="adm-partners-staff">+' + staffActiveCount + (staffActiveCount === 1 ? ' vínculo de equipe' : ' vínculos de equipe') + '</div>');
    } else if (staffRevokedCount > 0 && count === 0) {
      parts.push('<div class="adm-partners-revoked">Autorização revogada (' + staffRevokedCount + ')</div>');
    }

    return parts.join('');
  }

  function filterAccounts(list, query, status) {
    var q = String(query || '').trim().toLowerCase();
    var s = String(status || '').toLowerCase();
    return (Array.isArray(list) ? list : []).filter(function (acc) {
      var name = String(acc.full_name || '').toLowerCase();
      var email = String(acc.email || '').toLowerCase();
      var st = String(acc.account_status || 'active').toLowerCase();
      if (q && name.indexOf(q) === -1 && email.indexOf(q) === -1) return false;
      if (s && st !== s) return false;
      return true;
    });
  }

  function filterEstablishments(list, query, type, status) {
    var q = String(query || '').trim().toLowerCase();
    var t = String(type || '').toLowerCase();
    var s = String(status || '').toLowerCase();
    return (Array.isArray(list) ? list : []).filter(function (est) {
      var name = String(est.display_name || est.name || '').toLowerCase();
      var owner = String(est.responsible_name || '').toLowerCase();
      var estType = String(est.establishment_type || '').toLowerCase();
      var estStatus = String(est.status || '').toLowerCase();
      var isSoftDeleted = !!(est.is_soft_deleted || (est.operational_details && est.operational_details.soft_delete));

      if (s === 'archived') {
        if (estStatus !== 'archived' && !isSoftDeleted) return false;
      } else if (s) {
        if (estStatus !== s || isSoftDeleted) return false;
      } else {
        if (estStatus === 'archived' || isSoftDeleted) return false;
      }

      if (q && name.indexOf(q) === -1 && owner.indexOf(q) === -1) return false;
      if (t && estType !== t) return false;
      return true;
    });
  }

  function syncResponsibleInState(userId, fullName, phone) {
    state.accounts.forEach(function (acc) {
      if (acc.user_id === userId) {
        acc.full_name = fullName;
        acc.phone = phone;
      }
    });
    state.establishments.forEach(function (est) {
      if (est.owner_user_id === userId) {
        est.responsible_name = fullName;
        est.whatsapp = phone;
      }
    });
  }

  function renderAccountsTable() {
    if (typeof document === 'undefined') return;
    var tbody = document.getElementById('partner-accounts-tbody');
    if (!tbody) return;

    if (state.accountsLoading) {
      tbody.innerHTML = '<tr><td colspan="6" class="adm-table-empty">Carregando contas…</td></tr>';
      return;
    }

    var q = (document.getElementById('partner-acc-search') || {}).value || '';
    var st = (document.getElementById('partner-acc-status') || {}).value || '';
    var rows = filterAccounts(deduplicateAccounts(state.accounts), q, st);

    if (!rows.length) {
      var emptyAccMsg = state.accountsError
        ? 'Não foi possível carregar as contas de parceiros: ' + escapeHtml(state.accountsError)
        : 'Nenhuma conta de parceiro encontrada.';
      tbody.innerHTML = '<tr><td colspan="6" class="adm-table-empty">' + emptyAccMsg + '</td></tr>';
      return;
    }

    tbody.innerHTML = rows.map(function (acc) {
      var statusBadge = formatAccountStatusBadge(acc.account_status);
      var kindLabel = acc.partner_kind_label
        ? '<div class="adm-partners-kind">' + escapeHtml(acc.partner_kind_label) + '</div>'
        : '';
      return (
        '<tr>' +
          '<td class="adm-partners-main"><div class="adm-partners-name">' + escapeHtml(acc.full_name || '—') + '</div>' + kindLabel + '<div class="adm-partners-sub">' + escapeHtml(acc.email || '') + '</div></td>' +
          '<td class="adm-partners-muted">' + escapeHtml(acc.email || '—') + '</td>' +
          '<td class="adm-partners-muted">' + escapeHtml(acc.phone || '—') + '</td>' +
          '<td class="adm-partners-muted">' + (acc.created_at ? new Date(acc.created_at).toLocaleDateString('pt-BR') : '—') + '</td>' +
          '<td><span class="partner-status ' + statusBadge.cls + '"><i aria-hidden="true"></i>' + statusBadge.label + '</span></td>' +
          '<td class="adm-partners-action"><button type="button" class="btn btn--secondary btn--sm adm-row-action" data-open-account="' + escapeHtml(acc.user_id) + '">Gerenciar</button></td>' +
        '</tr>'
      );
    }).join('');
  }

  function renderEstablishmentsTable() {
    if (typeof document === 'undefined') return;
    var tbody = document.getElementById('partner-establishments-tbody');
    if (!tbody) return;
    var q = (document.getElementById('partner-est-search') || {}).value || '';
    var tp = (document.getElementById('partner-est-type') || {}).value || '';
    var st = (document.getElementById('partner-est-status') || {}).value || '';
    var rows = filterEstablishments(state.establishments, q, tp, st);

    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="adm-table-empty">Nenhum estabelecimento encontrado.</td></tr>';
      return;
    }

    var EST_STATUS_LABELS = {
      approved: 'Aprovado',
      submitted: 'Aguardando análise',
      in_review: 'Em análise',
      awaiting_corrections: 'Correções solicitadas',
      rejected: 'Rejeitado',
      suspended: 'Suspenso',
      archived: 'Arquivado',
      pending: 'Pendente'
    };

    var EST_TYPE_LABELS = { pousada: 'Pousada', restaurante: 'Restaurante', flexboat: 'Flexboat', outros: 'Outros' };
    tbody.innerHTML = rows.map(function (est) {
      var createdAt = est.created_at ? new Date(est.created_at).toLocaleDateString('pt-BR') : '—';
      var rawSt = String(est.status || 'pending').toLowerCase();
      var isArchivedOrTrash = rawSt === 'archived' || !!(est.is_soft_deleted || (est.operational_details && est.operational_details.soft_delete));
      var labelSt = isArchivedOrTrash ? 'Arquivado / Lixeira' : (EST_STATUS_LABELS[rawSt] || est.status || 'Pendente');
      var badgeCls = isArchivedOrTrash ? 'archived' : rawSt;
      return (
        '<tr>' +
          '<td class="adm-partners-main"><div class="adm-partners-name">' + escapeHtml(est.display_name || est.name || '—') + '</div><div class="adm-partners-sub">' + escapeHtml(est.responsible_name || '') + '</div></td>' +
          '<td class="adm-partners-muted">' + escapeHtml(EST_TYPE_LABELS[est.establishment_type] || est.establishment_type || '—') + '</td>' +
          '<td class="adm-partners-muted">' + escapeHtml(est.responsible_name || '—') + '</td>' +
          '<td class="adm-partners-muted">' + createdAt + '</td>' +
          '<td><span class="partner-status partner-status--' + badgeCls + '"><i aria-hidden="true"></i>' + labelSt + '</span></td>' +
          '<td class="adm-partners-action">' +
            (isArchivedOrTrash
              ? '<button type="button" class="btn btn--secondary btn--sm adm-row-action" data-open-est="' + escapeHtml(est.id) + '" title="Consultar cadastro arquivado">Visualizar</button>'
              : '<button type="button" class="btn btn--secondary btn--sm adm-row-action" data-open-est="' + escapeHtml(est.id) + '">Auditar</button>'
            ) +
          '</td>' +
        '</tr>'
      );
    }).join('');
  }

  function showPartnerView(viewName) {
    var accPanel = document.getElementById('subtab-partner-accounts');
    var estPanel = document.getElementById('subtab-partner-establishments');
    var accDetail = document.getElementById('partner-accounts-detail-view');
    var estDetail = document.getElementById('partner-establishments-detail-view');
    var subtabsBar = document.querySelector('.partners-subtabs');

    if (viewName === 'account-detail') {
      if (accPanel) accPanel.hidden = true;
      if (estPanel) estPanel.hidden = true;
      if (subtabsBar) subtabsBar.style.display = 'none';
      if (estDetail) estDetail.hidden = true;
      if (accDetail) {
        accDetail.hidden = false;
        accDetail.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } else if (viewName === 'est-detail') {
      if (accPanel) accPanel.hidden = true;
      if (estPanel) estPanel.hidden = true;
      if (subtabsBar) subtabsBar.style.display = 'none';
      if (accDetail) accDetail.hidden = true;
      if (estDetail) {
        estDetail.hidden = false;
        estDetail.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } else if (viewName === 'accounts') {
      if (accDetail) accDetail.hidden = true;
      if (estDetail) estDetail.hidden = true;
      if (subtabsBar) subtabsBar.style.display = 'flex';
      if (accPanel) accPanel.hidden = false;
      if (estPanel) estPanel.hidden = true;
      // Atualiza botões de subaba
      var btnAcc = document.querySelector('[data-subtab="subtab-partner-accounts"]');
      var btnEst = document.querySelector('[data-subtab="subtab-partner-establishments"]');
      if (btnAcc) btnAcc.classList.add('active');
      if (btnEst) btnEst.classList.remove('active');
    } else if (viewName === 'establishments') {
      if (accDetail) accDetail.hidden = true;
      if (estDetail) estDetail.hidden = true;
      if (subtabsBar) subtabsBar.style.display = 'flex';
      if (accPanel) accPanel.hidden = true;
      if (estPanel) estPanel.hidden = false;
      // Atualiza botões de subaba
      var btnAcc = document.querySelector('[data-subtab="subtab-partner-accounts"]');
      var btnEst = document.querySelector('[data-subtab="subtab-partner-establishments"]');
      if (btnAcc) btnAcc.classList.remove('active');
      if (btnEst) btnEst.classList.add('active');
    }
  }

  function openAccountModal(userId) {
    var acc = state.accounts.find(function (a) { return String(a.user_id) === String(userId); });
    if (!acc) return;
    state.selectedAccount = acc;
    var modal = document.getElementById('modal-partner-account');
    var summary = document.getElementById('pa-details-summary');
    var btnToggle = document.getElementById('btn-pa-toggle-block');

    var setVal = function (id, v) { var el = document.getElementById(id); if (el) el.value = v || ''; };
    setVal('pa-edit-name', acc.full_name);
    setVal('pa-edit-phone', acc.phone);
    setVal('pa-edit-email', acc.email);
    setVal('pa-block-reason', acc.block_reason || '');

    // Popula também os campos da tela dedicada
    setVal('pa-edit-name-view', acc.full_name);
    setVal('pa-edit-phone-view', acc.phone);
    setVal('pa-edit-email-view', acc.email);
    setVal('pa-block-reason-view', acc.block_reason || '');

    var linkedEsts = Array.isArray(acc.establishments) && acc.establishments.length
      ? acc.establishments
      : state.establishments.filter(function (e) { return e.owner_user_id === userId; });
    var linkedCount = acc.establishments_count != null ? Number(acc.establishments_count) : linkedEsts.length;
    var statusBadge = formatAccountStatusBadge(acc.account_status);
    var staffLinksHtml = '';
    if (Array.isArray(acc.staff_summary) && acc.staff_summary.length > 0) {
      staffLinksHtml = '<div class="adm-summary-row"><span>Equipe</span><strong>' + acc.staff_summary.map(function (s) {
        var rTxt = Array.isArray(s.roles) && s.roles.length ? s.roles.join(', ') : 'equipe';
        return escapeHtml((s.display_name || 'Estabelecimento') + ' (' + rTxt + (s.is_active ? '' : ' — revogado') + ')');
      }).join('; ') + '</strong></div>';
    }
    var summaryHtml =
      '<div class="adm-summary">' +
        (acc.partner_kind_label ? '<div class="adm-summary-row"><span>Perfil</span><strong>' + escapeHtml(acc.partner_kind_label) + '</strong></div>' : '') +
        '<div class="adm-summary-row"><span>Situação</span><strong><span class="partner-status ' + statusBadge.cls + '"><i aria-hidden="true"></i>' + statusBadge.label + '</span></strong></div>' +
        '<div class="adm-summary-row"><span>Estabelecimentos</span><strong>' + linkedCount + '</strong></div>' +
        (linkedEsts.length ? '<div class="adm-summary-row adm-summary-row--establishments"><span>Comércios</span><strong>' + linkedEsts.map(function (est) { return escapeHtml(est.display_name || est.name || 'Sem nome'); }).join('<br>') + '</strong></div>' : '') +
        staffLinksHtml +
      '</div>';

    if (summary) summary.innerHTML = summaryHtml;
    var summaryView = document.getElementById('pa-details-summary-view');
    if (summaryView) summaryView.innerHTML = summaryHtml;

    var toggleTxt = acc.account_status === 'blocked' ? 'Reativar' : 'Suspender';
    if (btnToggle) btnToggle.textContent = toggleTxt;
    var btnToggleView = document.getElementById('btn-pa-toggle-block-view');
    if (btnToggleView) btnToggleView.textContent = toggleTxt;

    var titleView = document.getElementById('pa-detail-view-title');
    if (titleView) titleView.textContent = acc.full_name || acc.email || 'Parceiro';

    // Abre na tela dedicada em vez do modal
    showPartnerView('account-detail');
  }

  async function updatePartnerAccount(userId, fullName, phone, email) {
    var acc = state.selectedAccount || state.accounts.find(function (a) { return a.user_id === userId; });
    if (!acc) return { ok: false, error: 'Conta não encontrada.' };

    var client = global.AdminAuth && typeof global.AdminAuth.getClient === 'function' ? global.AdminAuth.getClient() : null;
    if (client && typeof client.rpc === 'function') {
      try {
        var rpcRes = await client.rpc('bdc2027_partner_account_admin_update', {
          p_user_id: userId,
          p_full_name: fullName,
          p_phone: phone,
          p_email: email
        });
        if (rpcRes.error) {
          return { ok: false, error: rpcRes.error.message };
        }
      } catch (e) {
        console.warn('RPC partner_account_admin_update erro:', e);
      }
    }

    acc.full_name = fullName;
    acc.phone = phone;
    acc.email = email;
    syncResponsibleInState(userId, fullName, phone);
    renderAccountsTable();
    renderEstablishmentsTable();
    return { ok: true };
  }

  async function toggleAccountBlock(reason) {
    var acc = state.selectedAccount;
    if (!acc) return false;
    var targetStatus = acc.account_status === 'blocked' ? 'active' : 'suspended';

    var client = global.AdminAuth && typeof global.AdminAuth.getClient === 'function' ? global.AdminAuth.getClient() : null;
    if (!client || typeof client.rpc !== 'function') throw new Error('Sessão não autenticada no Supabase.');
    var rpcRes = await client.rpc('bdc2027_partner_account_admin_set_status', {
      p_user_id: acc.user_id,
      p_status: targetStatus,
      p_reason: String(reason || '').trim()
    });
    if (rpcRes.error) throw rpcRes.error;

    acc.account_status = targetStatus === 'active' ? 'active' : 'blocked';
    acc.block_reason = String(reason || '').trim();
    renderAccountsTable();
    return true;
  }

  async function archivePartnerAccount(userId, reason) {
    var acc = state.selectedAccount || state.accounts.find(function (a) { return a.user_id === userId; });
    if (!acc) return false;

    var client = global.AdminAuth && typeof global.AdminAuth.getClient === 'function' ? global.AdminAuth.getClient() : null;
    if (!client || typeof client.rpc !== 'function') throw new Error('Sessão não autenticada no Supabase.');
    var rpcRes = await client.rpc('bdc2027_partner_account_admin_delete_or_archive', {
      p_user_id: userId,
      p_action: 'archive',
      p_reason: String(reason || '').trim()
    });
    if (rpcRes.error) throw rpcRes.error;

    acc.account_status = 'blocked';
    renderAccountsTable();
    return true;
  }

  // Telefone do responsável (11/12/2026): o telefone pessoal do
  // responsável é um prefill da CONTA do parceiro — a gestão preenche
  // #est-owner-phone a partir da conta logada e o valor nunca é salvo
  // no cadastro. A RPC bdc2027_owner_admin_detail não devolve
  // owner_account, por isso a ficha mostrava "Sem valor cadastrado".
  // O admin já carrega as contas (state.accounts, com phone) — anexa
  // a conta do dono ao cadastro antes de renderizar a ficha, para o
  // contrato (form-field-contract.js) resolver owner_account.phone.
  function attachOwnerAccount(reg) {
    if (!reg || reg.owner_account) return reg;
    var ownerId = reg.owner_user_id;
    if (!ownerId || !Array.isArray(state.accounts)) return reg;
    var acc = null;
    for (var i = 0; i < state.accounts.length; i++) {
      if (String(state.accounts[i].user_id || '') === String(ownerId)) { acc = state.accounts[i]; break; }
    }
    if (acc) {
      reg.owner_account = {
        phone: acc.phone || null,
        whatsapp: acc.phone || null,
        full_name: acc.full_name || null,
        email: acc.email || null
      };
    }
    return reg;
  }

  async function fetchFullEstablishment(estId) {
    var client = global.AdminAuth && typeof global.AdminAuth.getClient === 'function' ? global.AdminAuth.getClient() : null;
    if (client) {
      // RPC administrativa completa; nada da resposta é silenciosamente descartado.
      try {
        var rpcRes = await client.rpc('bdc2027_owner_admin_detail', { p_registration_id: estId });
        if (rpcRes.error) console.warn('RPC bdc2027_owner_admin_detail erro:', rpcRes.error);
        if (!rpcRes.error && rpcRes.data && rpcRes.data.registration) {
          var d = rpcRes.data;
          var r = d.registration;
          r.rooms = Array.isArray(d.rooms) ? d.rooms : (Array.isArray(r.rooms) ? r.rooms : []);
          r.room_units = Array.isArray(d.room_units) ? d.room_units : (Array.isArray(r.room_units) ? r.room_units : []);
          r.owner_account = d.owner_account || r.owner_account || null;
          r.legal = d.legal || r.legal || null;
          r.submissions = Array.isArray(d.submissions) ? d.submissions : [];
          r.history = Array.isArray(d.history) ? d.history : [];
          r.emails = Array.isArray(d.emails) ? d.emails : [];
          r.invites = Array.isArray(d.invites) ? d.invites : [];
          r.staff = Array.isArray(d.staff) ? d.staff : [];
          r.original_operational_details = r.operational_details || {};
          return attachOwnerAccount(r);
        }
      } catch (eRpc) {
        console.warn('RPC bdc2027_owner_admin_detail fallback:', eRpc);
      }

      // Fallback completo, em consultas separadas (15/12/2026): o select
      // aninhado anterior podia falhar inteiro e o formulário abria só
      // com o resumo da lista, sem avisar — parecia cadastro sem dados.
      try {
        var selRes = await client
          .from('app_bdc2027_owner_registrations')
          .select('*')
          .eq('id', estId)
          .single();
        if (!selRes.error && selRes.data && selRes.data.operational_details != null) {
          var s = selRes.data;
          var roomsRes = await client
            .from('app_bdc2027_owner_rooms')
            .select('*')
            .eq('registration_id', estId)
            .order('sort_order', { ascending: true });
          s.rooms = (!roomsRes.error && Array.isArray(roomsRes.data)) ? roomsRes.data : [];
          if (s.rooms.length) {
            var bedsRes = await client
              .from('app_bdc2027_owner_room_beds')
              .select('*')
              .in('owner_room_id', s.rooms.map(function (rm) { return rm.id; }));
            var beds = (!bedsRes.error && Array.isArray(bedsRes.data)) ? bedsRes.data : [];
            s.rooms.forEach(function (rm) {
              rm.beds = beds.filter(function (b) { return String(b.owner_room_id) === String(rm.id); });
            });
          }
          s.room_units = s.room_units || [];
          s.original_operational_details = s.operational_details || {};
          return attachOwnerAccount(s);
        }
      } catch (eSel) {
        console.warn('Direct select fallback:', eSel);
      }
    }

    // Sem detalhe completo não abre: resumo da lista não é o cadastro.
    return null;
  }

  async function saveAdminFullEstablishment(estId) {
    // O fluxo administrativo usa SharedEstablishmentForm + contrato central.
    // Sem o formulário compartilhado não há gravação parcial silenciosa.
    if (state.activeSharedForm && typeof state.activeSharedForm.save === 'function') {
      var result = await state.activeSharedForm.save(false);
      return result || { ok: true };
    }
    return { ok: false, error: 'Formulário compartilhado indisponível; nenhuma gravação foi feita.' };
  }


  // Parte do admin abaixo do formulário: status, histórico curto
  // humano e campo Função do responsável fora do formulário
  // (formulário fica igual ao aprovado na gestão).
  var ADM_EST_STATUS = {
    approved: ['Aprovado', '#2ECC71'], submitted: ['Aguardando análise', '#F4C400'],
    in_review: ['Em análise', '#F4C400'], awaiting_corrections: ['Correções solicitadas', '#F4C400'],
    rejected: ['Rejeitado', '#E5534B'], suspended: ['Suspenso', '#E5534B'],
    archived: ['Arquivado', '#E5534B'], pending: ['Pendente', '#F4C400']
  };
  function admDecisionStatusHtml(est, archived) {
    var raw = archived ? 'archived' : String(est.status || 'pending').toLowerCase();
    var info = ADM_EST_STATUS[raw] || [est.status || 'Pendente', '#F4C400'];
    var when = est.updated_at || est.created_at;
    var date = when ? new Date(when).toLocaleDateString('pt-BR') : '';
    return '<i aria-hidden="true" style="background:' + info[1] + '"></i>' +
      escapeHtml(info[0]) + (date ? ' · ' + date : '');
  }
  function admHumanHistory(est) {
    var op = est.operational_details || {};
    if (typeof op === 'string') { try { op = JSON.parse(op); } catch (e) { op = {}; } }
    var raw = []
      .concat(Array.isArray(est.history) ? est.history : [])
      .concat(op.curation && Array.isArray(op.curation.history) ? op.curation.history : []);
    var labels = {
      approved: 'Aprovado', approve: 'Aprovado', rejected: 'Rejeitado', reject: 'Rejeitado',
      awaiting_corrections: 'Correções solicitadas', request_corrections: 'Correções solicitadas',
      suspended: 'Suspenso', suspend: 'Suspenso', reactivate: 'Reativado', archived: 'Arquivado',
      archive: 'Arquivado', submission: 'Enviado para análise', submitted: 'Enviado para análise',
      resubmission: 'Reenviado para análise', registration_updated: 'Cadastro atualizado',
      send_message: 'Mensagem enviada'
    };
    var seen = {}, out = [];
    raw.forEach(function (h) {
      if (!h || typeof h !== 'object') return;
      var key = String(h.action || h.event_type || h.status || '').toLowerCase();
      var label = labels[key];
      if (!label) return;
      var note = String(h.reason || h.message || h.corrections_message || h.note || '').trim();
      if (/OS\s*\d+|auditoria automatizada|restaurado para|homologa/i.test(note)) note = '';
      note = note.replace(/^\[[^\]]+\]\s*/g, '').slice(0, 140);
      var when = h.created_at || h.submitted_at || h.date || h.at || '';
      var dedupe = label + '|' + when + '|' + note;
      if (seen[dedupe]) return;
      seen[dedupe] = true;
      out.push({ label: label, note: note, when: when });
    });
    out.sort(function (a, b) { return String(b.when).localeCompare(String(a.when)); });
    return out.slice(0, 3);
  }
  function renderAdmDecision(est, mountEl, archived) {
    var statusEl = document.getElementById('pe-detail-status-view');
    var barEl = document.getElementById('pe-detail-bar-status');
    var html = admDecisionStatusHtml(est, archived);
    if (statusEl) statusEl.innerHTML = html;
    if (barEl) barEl.innerHTML = html;
    // Função do responsável: do formulário para a parte do admin.
    var slot = document.getElementById('adm-responsible-role-slot');
    var role = mountEl ? mountEl.querySelector('#est-responsible-role') : null;
    if (slot && role) {
      var field = role.closest('.gp-field') || role;
      field.classList.remove('gp-field');
      field.classList.add('adm-role-field');
      slot.innerHTML = '';
      slot.appendChild(field);
      var label = field.querySelector('label');
      if (label) { label.classList.remove('gp-label'); label.classList.add('form-label'); }
      role.classList.remove('gp-input');
      role.classList.add('form-input');
    }
    var histEl = document.getElementById('pe-detail-history-view');
    if (histEl) {
      var items = admHumanHistory(est);
      histEl.hidden = !items.length;
      histEl.innerHTML = items.length
        ? '<h5>Histórico</h5><ul>' + items.map(function (h) {
            var d = h.when ? new Date(h.when).toLocaleDateString('pt-BR') : '';
            return '<li><strong>' + escapeHtml(h.label) + '</strong>' +
              (d ? ' <span>' + d + '</span>' : '') +
              (h.note ? '<p>' + escapeHtml(h.note) + '</p>' : '') + '</li>';
          }).join('') + '</ul>'
        : '';
    }
    // Suspender/Reativar conforme o estado, sem botão inútil.
    var raw = String(est.status || '').toLowerCase();
    document.querySelectorAll('#partner-establishments-detail-view [data-pe-action="suspended"]').forEach(function (b) {
      b.hidden = raw === 'suspended' || archived;
    });
    document.querySelectorAll('#partner-establishments-detail-view [data-pe-action="reactivate"]').forEach(function (b) {
      b.hidden = !(raw === 'suspended' || raw === 'rejected');
    });
  }

  async function openEstablishmentModal(estId) {
    var est = await fetchFullEstablishment(estId);
    if (!est) {
      if (typeof global.showToast === 'function') global.showToast('Não foi possível carregar o cadastro completo. Recarregue e tente de novo.', 'error');
      return;
    }
    state.selectedEstablishment = est;

    // Garante que o modal antigo permaneça oculto
    var modal = document.getElementById('modal-partner-establishment');
    if (modal) {
      modal.classList.add('hidden');
      modal.style.display = 'none';
    }

    // 1. Monta o Formulário Compartilhado Único na Tela Dedicada no TOPO
    var mountEl = document.getElementById('admin-detail-shared-form-mount');
    if (mountEl && typeof global.SharedEstablishmentForm !== 'undefined') {
      global.SharedEstablishmentForm.render(mountEl, { isStaff: true, context: 'admin' });
      state.activeSharedForm = global.SharedEstablishmentForm.init(mountEl, {
        context: 'admin',
        isStaff: true,
        supabaseClient: global.AdminAuth && typeof global.AdminAuth.getClient === 'function' ? global.AdminAuth.getClient() : null,
        registrationData: est,
        onSaveSuccess: async function () {
          if (typeof global.showToast === 'function') global.showToast('Edição administrativa salva com sucesso!', 'success');
          showPartnerView('establishments');
          await loadFromSupabase();
        }
      });
      // Oculta a barra de ações padrão do parceiro para que apenas a barra administrativa abaixo controle as ações
      var partnerActions = mountEl.querySelector('.gp-form-actions');
      if (partnerActions) partnerActions.style.display = 'none';
      renderAdmDecision(est, mountEl, !!(est.status === 'archived' || est.is_soft_deleted ||
        (est.operational_details && est.operational_details.soft_delete)));
    }

    // 2. Preenche os campos de decisão administrativa
    var setVal = function (id, val) { var el = document.getElementById(id); if (el) el.value = val || ''; };
    setVal('pe-decision-reason-view', '');
    setVal('pe-corrections-msg-view', est.corrections_message || '');

    // Salvar Edição Administrativa é tratado pelo mesmo dispatcher central das ações de curadoria.

    var isArchivedOrTrash = est.status === 'archived' || !!(est.is_soft_deleted || (est.operational_details && est.operational_details.soft_delete));

    // Desativa botões de aprovação caso o estabelecimento esteja arquivado ou na lixeira
    document.querySelectorAll('[data-pe-action="approved"], [data-pe-action="reactivate"]').forEach(function (btn) {
      if (isArchivedOrTrash) {
        btn.disabled = true;
        btn.style.opacity = '0.5';
        btn.style.cursor = 'not-allowed';
        btn.title = 'Estabelecimento arquivado ou na lixeira não pode ser aprovado. Restaure o cadastro antes de auditar.';
      } else {
        btn.disabled = false;
        btn.style.opacity = '1';
        btn.style.cursor = 'pointer';
        btn.title = '';
      }
    });

    var titleView = document.getElementById('pe-detail-view-title');
    if (titleView) {
      titleView.textContent = est.display_name || est.name || 'Estabelecimento';
    }

    var catBadge = document.getElementById('pe-detail-category-badge');
    var catLabels = {
      pousada: 'Pousada / Hospedagem',
      restaurante: 'Restaurante / Bar',
      flexboat: 'Transporte Marítimo',
      outros: 'Outros Serviços'
    };
    if (catBadge) catBadge.textContent = (catLabels[est.establishment_type] || est.establishment_type || 'Estabelecimento') + (isArchivedOrTrash ? ' · Arquivado' : '');

    // 4. Exibe a tela dedicada no topo
    showPartnerView('est-detail');
  }

    // ============================================================
  // OS84759-B — DISPATCHER ÚNICO DE DECISÕES ADMINISTRATIVAS
  // ============================================================
  var PE_ACTION_MAP = {
    approve: 'approve',
    approved: 'approve',
    request_corrections: 'request_corrections',
    awaiting_corrections: 'request_corrections',
    reject: 'reject',
    rejected: 'reject',
    suspend: 'suspend',
    suspended: 'suspend',
    reactivate: 'reactivate',
    archive: 'archive',
    archived: 'archive',
    send_message: 'send_message'
  };

  var ADMINISTRATIVE_ERROR_MESSAGES = {
    FORBIDDEN: 'Você não tem permissão para executar decisões de curadoria.',
    NOT_FOUND: 'Estabelecimento não encontrado.',
    INVALID_ACTION: 'Ação administrativa inválida.',
    VALIDATION_REQUIRED_REASON: 'Informe o Parecer da Decisão para rejeitar ou suspender o cadastro.',
    VALIDATION_REQUIRED_MESSAGE: 'Informe a Mensagem de Correções antes de continuar.',
    SOFT_DELETED_BLOCKED: 'Cadastro na lixeira não pode receber esta decisão. Restaure o cadastro primeiro.',
    INVALID_TRANSITION: 'Não é possível executar esta ação com o cadastro no estado atual.',
    STALE_STATE_CONFLICT: 'Este cadastro foi alterado por outra operação. Atualize a tela antes de decidir novamente.',
    CONCURRENT_LOCK_BUSY: 'Outra decisão está em andamento para este cadastro. Aguarde um instante.'
  };

  var pendingAdministrativeActions = {};

  function showAdministrativeToast(message, type) {
    if (typeof global.showToast === 'function') global.showToast(message, type);
  }

  function generateIdempotencyKey() {
    var cryptoObj = global.crypto || null;
    if (cryptoObj && typeof cryptoObj.randomUUID === 'function') return cryptoObj.randomUUID();
    var bytes = new Array(16);
    for (var i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
    if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
      var arr = new Uint8Array(16);
      cryptoObj.getRandomValues(arr);
      for (var j = 0; j < 16; j++) bytes[j] = arr[j];
    }
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    var hex = bytes.map(function (b) { return (b + 256).toString(16).slice(1); });
    return hex.slice(0, 4).join('') + '-' + hex.slice(4, 6).join('') + '-' + hex.slice(6, 8).join('') + '-' + hex.slice(8, 10).join('') + '-' + hex.slice(10, 16).join('');
  }

  function administrativeErrorCode(error) {
    var message = String((error && (error.message || error.error_description || error.details)) || error || '');
    var code = String((error && (error.error_code || error.code)) || '').trim();
    var known = Object.keys(ADMINISTRATIVE_ERROR_MESSAGES);
    for (var i = 0; i < known.length; i++) {
      if (code === known[i] || message.indexOf(known[i] + ':') === 0 || message.indexOf(known[i]) !== -1) return known[i];
    }
    if (code === '40001') return 'STALE_STATE_CONFLICT';
    if (code === '55P03') return 'CONCURRENT_LOCK_BUSY';
    if (code === '42501') return 'FORBIDDEN';
    if (code === 'P0002') return 'NOT_FOUND';
    if (code === '23514') return 'INVALID_TRANSITION';
    return null;
  }

  function administrativeErrorMessage(error, fallback) {
    var errorCode = administrativeErrorCode(error);
    if (errorCode && ADMINISTRATIVE_ERROR_MESSAGES[errorCode]) return ADMINISTRATIVE_ERROR_MESSAGES[errorCode];
    var raw = String((error && (error.message || error.error_description || error.details)) || error || '').trim();
    if (raw.indexOf('PGRST202') !== -1 || raw.indexOf('Could not find the function') !== -1 || raw.indexOf('bdc2027_owner_admin_decide') !== -1 && raw.indexOf('not find') !== -1) {
      return 'Ação indisponível: a RPC bdc2027_owner_admin_decide ainda não está disponível no backend. Nenhuma alteração foi realizada.';
    }
    return raw || fallback || 'Não foi possível concluir a operação. Nenhuma alteração foi confirmada.';
  }

  function setScopeBusy(scope, busy, snapshot) {
    if (!scope || typeof scope.querySelectorAll !== 'function') return snapshot || [];
    var selector = '[data-pe-action], #btn-admin-send-curation-msg, #btn-admin-save-est-detail, #btn-admin-modal-save';
    var buttons = Array.prototype.slice.call(scope.querySelectorAll(selector));
    if (!busy) {
      (snapshot || []).forEach(function (item) {
        item.btn.disabled = item.disabled;
        if (item.ariaDisabled == null) item.btn.removeAttribute('aria-disabled'); else item.btn.setAttribute('aria-disabled', item.ariaDisabled);
        item.btn.classList.remove('is-processing');
        item.btn.removeAttribute('aria-busy');
        item.btn.removeAttribute('data-pe-processing');
      });
      return [];
    }
    var saved = buttons.map(function (btn) {
      return { btn: btn, disabled: btn.disabled, ariaDisabled: btn.getAttribute('aria-disabled') };
    });
    buttons.forEach(function (btn) {
      btn.disabled = true;
      btn.setAttribute('aria-disabled', 'true');
      btn.setAttribute('aria-busy', 'true');
      btn.setAttribute('data-pe-processing', 'true');
      btn.classList.add('is-processing');
    });
    return saved;
  }

  function findFieldInScope(scope, ids) {
    if (!scope || typeof scope.querySelector !== 'function') return null;
    for (var i = 0; i < ids.length; i++) {
      var el = scope.querySelector('#' + ids[i]);
      if (el) return el;
    }
    return null;
  }

  function focusAdministrativeError(scope, errorCode) {
    if (!scope) return;
    var field = null;
    if (errorCode === 'VALIDATION_REQUIRED_MESSAGE') field = findFieldInScope(scope, ['pe-corrections-msg-view', 'pe-corrections-msg']);
    if (errorCode === 'VALIDATION_REQUIRED_REASON') field = findFieldInScope(scope, ['pe-decision-reason-view', 'pe-decision-reason']);
    if (field && typeof field.focus === 'function') field.focus();
  }

  function updateEstablishmentFromDecision(est, data, correctionsMessage) {
    var registrationId = String(est.id || est.registration_id || '');
    est.id = est.id || est.registration_id;
    est.status = data.status;
    est.updated_at = data.updated_at || est.updated_at || null;
    if (data.action === 'send_message' || data.action === 'request_corrections') est.corrections_message = correctionsMessage || est.corrections_message || null;
    var list = state.establishments || [];
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].id || list[i].registration_id || '') === registrationId) {
        list[i].status = data.status;
        list[i].updated_at = data.updated_at || list[i].updated_at || null;
        if (data.action === 'send_message' || data.action === 'request_corrections') list[i].corrections_message = correctionsMessage || list[i].corrections_message || null;
      }
    }
    renderEstablishmentsTable();
    renderAccountsTable();
  }

  function notificationFeedback(notification) {
    if (!notification) return 'Notificação não aplicável.';
    var status = String(notification.delivery_status || '').trim();
    if (notification.external_sent === true && status === 'sent') return 'Notificação efetivamente enviada.';
    if (status === 'failed') return 'Notificação registrada, mas o envio externo falhou.';
    if (notification.enqueued === false || status === 'not_applicable') return 'Nenhuma notificação externa será enviada.';
    if (status === 'queued_pending_provider') return 'Notificação registrada; envio externo pendente por falta de provedor de e-mail.';
    if (status === 'queued' || notification.enqueued === true) return 'Notificação enfileirada; envio externo aguarda confirmação.';
    return 'Notificação registrada; status de envio indisponível.';
  }

  async function executeAdministrativeAction(action, options) {
    options = options || {};
    var est = state.selectedEstablishment;
    if (!est) return { ok: false, error: 'Nenhum estabelecimento selecionado.' };
    var registrationId = est.id || est.registration_id;
    if (!registrationId) return { ok: false, error: 'Estabelecimento sem identificador válido.' };

    if (action === 'admin_save') {
      var adminKey = String(registrationId) + ':admin_save';
      if (pendingAdministrativeActions[adminKey]) return { ok: false, alreadyPending: true, silent: true, error: 'Operação já em andamento.' };
      pendingAdministrativeActions[adminKey] = true;
      var adminScopeSnapshot = setScopeBusy(options.scope, true, null);
      try {
        var saved;
        if (options.payload !== undefined) {
          return await saveEstablishmentAudit(options.payload, options.scope, true);
        }
        if (state.activeSharedForm && typeof state.activeSharedForm.save === 'function') {
          saved = await state.activeSharedForm.save(false);
        } else {
          saved = await saveAdminFullEstablishment(registrationId);
        }
        if (!saved || saved.ok === false) throw new Error(saved && saved.error ? saved.error : 'Nenhuma gravação foi feita.');
        return { ok: true, message: 'Edição administrativa salva com sucesso!' };
      } catch (err) {
        return { ok: false, error: administrativeErrorMessage(err, 'Falha ao salvar a edição administrativa. Nenhuma alteração foi confirmada.') };
      } finally {
        delete pendingAdministrativeActions[adminKey];
        setScopeBusy(options.scope, false, adminScopeSnapshot);
      }
    }

    var contractAction = PE_ACTION_MAP[String(action || '').trim()] || null;
    if (!contractAction) return { ok: false, error_code: 'INVALID_ACTION', error: ADMINISTRATIVE_ERROR_MESSAGES.INVALID_ACTION };

    var cleanReason = String(options.reason == null ? '' : options.reason).trim();
    var cleanCorrections = String(options.correctionsMessage == null ? (options.corrections_message == null ? '' : options.corrections_message) : options.correctionsMessage).trim();
    var scope = options.scope || null;

    if (contractAction === 'reject' && !cleanReason) {
      return { ok: false, error_code: 'VALIDATION_REQUIRED_REASON', error: 'Informe o Parecer da Decisão para rejeitar o cadastro.' };
    }
    if (contractAction === 'suspend' && !cleanReason) {
      return { ok: false, error_code: 'VALIDATION_REQUIRED_REASON', error: 'Informe o Parecer da Decisão para suspender o cadastro.' };
    }
    if (contractAction === 'request_corrections' && !cleanCorrections) {
      return { ok: false, error_code: 'VALIDATION_REQUIRED_MESSAGE', error: 'Informe a Mensagem de Correções antes de continuar.' };
    }
    if (contractAction === 'send_message' && !cleanCorrections) {
      return { ok: false, error_code: 'VALIDATION_REQUIRED_MESSAGE', error: 'Informe a Mensagem de Correções antes de continuar.' };
    }
    if (!est.status) return { ok: false, error: 'Estado atual do estabelecimento indisponível. Atualize a tela antes de decidir.' };

    var pendingKey = String(registrationId) + ':' + contractAction;
    if (pendingAdministrativeActions[pendingKey]) return { ok: false, alreadyPending: true, silent: true, error: 'Operação já em andamento.' };
    pendingAdministrativeActions[pendingKey] = true;
    var scopeSnapshot = setScopeBusy(scope, true, null);

    try {
      var client = global.AdminAuth && typeof global.AdminAuth.getClient === 'function' ? global.AdminAuth.getClient() : null;
      if (!client || typeof client.rpc !== 'function') throw new Error('Conexão autenticada obrigatória.');

      if (contractAction === 'approve' || contractAction === 'reactivate') {
        if (state.activeSharedForm && typeof state.activeSharedForm.ensurePartnerTermsAccepted === 'function') {
          await state.activeSharedForm.ensurePartnerTermsAccepted(registrationId);
        } else {
          var termsRes = await client.rpc('bdc2027_partner_terms_status', { p_registration_id: registrationId });
          if (termsRes.error || !termsRes.data || termsRes.data.accepted !== true) {
            throw new Error('Marque a caixinha dos Termos de Compromisso do Parceiro no formulário para aprovar.');
          }
        }
      }

      var rpcParams = {
        p_registration_id: registrationId,
        p_action: contractAction,
        p_expected_status: est.status,
        p_expected_updated_at: est.updated_at || null,
        p_idempotency_key: options.idempotencyKey || generateIdempotencyKey(),
        p_decision_reason: cleanReason || null,
        p_corrections_message: (contractAction === 'request_corrections' || contractAction === 'send_message') ? cleanCorrections : null
      };

      var rpcRes;
      try {
        rpcRes = await client.rpc('bdc2027_owner_admin_decide', rpcParams);
      } catch (err) {
        throw err;
      }

      if (!rpcRes || rpcRes.error) {
        var rpcError = rpcRes && rpcRes.error ? rpcRes.error : new Error('Resposta inválida do backend.');
        throw rpcError;
      }
      var data = rpcRes.data;
      if (!data || data.ok !== true) throw new Error('O backend não confirmou a operação. Nenhuma alteração foi confirmada.');

      updateEstablishmentFromDecision(est, data, cleanCorrections);
      var notification = data.notification || null;
      var feedback = notificationFeedback(notification);
      // 11/12/2026: a aprovação publica o catálogo junto (quartos + tarifas).
      // Mostra o resumo da publicação no aviso, para ficar visível que a
      // aprovação foi completa — sem ele, a pousada nascia "Esgotado".
      var catalog = data.catalog || null;
      var catalogFeedback = '';
      if (catalog && catalog.error) {
        catalogFeedback = ' Atenção: a publicação no site falhou (' + catalog.error + ').';
      } else if (catalog && data.establishment_type === 'pousada') {
        var roomsPub = (catalog.rooms_created || 0) + (catalog.rooms_updated || 0);
        var tariffsPub = (catalog.tariffs && typeof catalog.tariffs.tariffs_written === 'number') ? catalog.tariffs.tariffs_written : 0;
        catalogFeedback = ' Publicado no site: ' + roomsPub + (roomsPub === 1 ? ' quarto, ' : ' quartos, ') + tariffsPub + (tariffsPub === 1 ? ' tarifa.' : ' tarifas.');
      } else if (catalog) {
        catalogFeedback = ' Publicado no site.';
      }
      var isMessage = contractAction === 'send_message';
      var message = isMessage
        ? 'Mensagem registrada no sistema. ' + feedback
        : 'Decisão persistida com sucesso' + (data.status ? ': ' + data.status : '') + '. ' + feedback + catalogFeedback;
      return {
        ok: true,
        status: data.status,
        data: data,
        notification: notification,
        registrationRecorded: true,
        notificationFeedback: feedback,
        message: message
      };
    } catch (err) {
      console.error('Erro em bdc2027_owner_admin_decide:', err && err.message ? err.message : err);
      var message = administrativeErrorMessage(err, 'Falha ao persistir a decisão. Nenhuma alteração foi confirmada.');
      var errorCode = administrativeErrorCode(err) || administrativeErrorCode({ message: message }) || null;
      return { ok: false, error: message, error_code: errorCode, notificationFeedback: 'Nenhuma confirmação de notificação foi recebida.' };
    } finally {
      delete pendingAdministrativeActions[pendingKey];
      setScopeBusy(scope, false, scopeSnapshot);
    }
  }

  // ============================================================
  // OS 28 — SEÇÃO 6: BOTÃO ENVIAR (COMUNICAÇÃO ADMIN -> PARCEIRO)
  // ============================================================
  async function sendCurationMessageToPartner(scope) {
    var container = scope || document.getElementById('partner-establishments-detail-view') || document.getElementById('modal-partner-establishment') || document;
    var msgInput = findFieldInScope(container, ['pe-corrections-msg-view', 'pe-corrections-msg']);
    var reasonInput = findFieldInScope(container, ['pe-decision-reason-view', 'pe-decision-reason']);
    var text = String(msgInput ? msgInput.value : '').trim();
    var reasonText = String(reasonInput ? reasonInput.value : '').trim();

    if (!text) {
      showAdministrativeToast('Informe a Mensagem de Correções a ser enviada ao parceiro.', 'warning');
      if (msgInput && typeof msgInput.focus === 'function') msgInput.focus();
      return { ok: false, error_code: 'VALIDATION_REQUIRED_MESSAGE', error: 'Informe a Mensagem de Correções antes de continuar.' };
    }

    var res = await executeAdministrativeAction('send_message', { correctionsMessage: text, reason: reasonText, scope: container });
    if (!res.ok) {
      if (!res.silent) showAdministrativeToast(res.error || 'Erro ao registrar mensagem.', 'error');
      focusAdministrativeError(container, res.error_code);
      return res;
    }
    showAdministrativeToast(res.message, 'success');
    return res;
  }

  // ============================================================
  // OS 28 — SEÇÃO 7: SINO E CENTRAL DE NOTIFICAÇÕES NO ADMIN
  // ============================================================
  function getAdminReadNotifs() {
    try {
      return JSON.parse(localStorage.getItem('bdc2027_admin_read_notifs') || '[]');
    } catch(e) { return []; }
  }

  // Decisões 40–43, Fase 5: bloqueios de quarto do dono (ou do admin)
  // ficam gravados em app_bdc2027_admin_audit (action unit_block_create)
  // e aparecem no sino. O admin tem leitura na tabela (política
  // bdc2027_admin_audit_read). Nunca quebra o sino se a leitura falhar.
  async function loadAdminBlockNotifs() {
    var client = global.AdminAuth && typeof global.AdminAuth.getClient === 'function' ? global.AdminAuth.getClient() : null;
    if (!client) return;
    try {
      var res = await client
        .from('app_bdc2027_admin_audit')
        .select('id, entity_id, action, reason, new_value, created_at, actor_label')
        .eq('entity_type', 'inn')
        .eq('action', 'unit_block_create')
        .order('created_at', { ascending: false })
        .limit(50);
      if (!res.error && Array.isArray(res.data)) state.adminBlockNotifs = res.data;
    } catch (e) {
      console.warn('Sino: não foi possível carregar os bloqueios de quarto.', e);
    }
  }

  // Sino: vendas (11/12/2026, pedido de Max — o sino tem que funcionar
  // para vendas e parceiros). Pedido só nasce com o pagamento confirmado
  // (regra dura), então venda = pedido 'paid' ou 'partially_paid'
  // (Pix parcelado). O admin lê pedidos pela política
  // bdc2027_orders_read (papel admin). O nome do pacote é best-effort
  // (via order_items → packages); sem ele, o sino mostra comprador +
  // total. Nunca quebra o sino se a leitura falhar.
  async function loadAdminSaleNotifs() {
    try {
      var client = global.AdminAuth && typeof global.AdminAuth.getClient === 'function' ? global.AdminAuth.getClient() : null;
      if (!client) { state.adminSaleNotifs = []; return; }
      var res = await client
        .from('app_bdc2027_orders')
        .select('id, code, buyer_name, total, status, created_at')
        .in('status', ['paid', 'partially_paid', 'suspended'])
        .order('created_at', { ascending: false })
        .limit(20);
      if (res.error || !Array.isArray(res.data)) { state.adminSaleNotifs = []; return; }
      var pkgByOrder = {};
      try {
        var ids = res.data.map(function (o) { return o.id; });
        var itemsRes = await client
          .from('app_bdc2027_order_items')
          .select('order_id, package_id')
          .in('order_id', ids)
          .not('package_id', 'is', null);
        var pkgIds = [];
        (itemsRes.data || []).forEach(function (it) {
          if (!pkgByOrder[it.order_id]) {
            pkgByOrder[it.order_id] = it.package_id;
            if (pkgIds.indexOf(it.package_id) === -1) pkgIds.push(it.package_id);
          }
        });
        if (pkgIds.length) {
          var pkgsRes = await client.from('app_bdc2027_packages').select('id, name').in('id', pkgIds);
          var pkgName = {};
          (pkgsRes.data || []).forEach(function (p) { pkgName[p.id] = p.name; });
          Object.keys(pkgByOrder).forEach(function (oid) { pkgByOrder[oid] = pkgName[pkgByOrder[oid]] || null; });
        }
      } catch (ePkg) { /* sem nome do pacote, o sino mostra comprador + total */ }
      state.adminSaleNotifs = res.data.map(function (o) {
        return { id: o.id, code: o.code || null, buyer: o.buyer_name || 'Cliente', total: o.total, status: o.status, createdAt: o.created_at, pkg: pkgByOrder[o.id] || null };
      });
    } catch (e) {
      console.warn('Sino: não foi possível carregar as vendas.', e);
      state.adminSaleNotifs = [];
    }
  }

  // Sino: atenção (12/12/2026, quarto compartilhado). Falha de vínculo
  // do acompanhante e pagamento confirmado sem pedido (quote recusada
  // na confirmação) ficam gravados em app_bdc2027_admin_audit e
  // aparecem no sino para revisão. Mesmo padrão dos bloqueios: o admin
  // tem leitura na tabela e o sino nunca quebra se a leitura falhar.
  async function loadAdminAttentionNotifs() {
    var client = global.AdminAuth && typeof global.AdminAuth.getClient === 'function' ? global.AdminAuth.getClient() : null;
    if (!client) return;
    try {
      var res = await client
        .from('app_bdc2027_admin_audit')
        .select('id, entity_id, action, reason, new_value, created_at, actor_label')
        .in('action', ['room_share_link_failed', 'gateway_quote_refused_admin_review', 'pix_installment_suspended', 'pix_installment_cancelled', 'pix_installment_extended', 'admin_login', 'admin_mfa_enrolled', 'admin_mfa_removed', 'admin_sessions_revoked', 'admin_all_sessions_revoked'])
        .order('created_at', { ascending: false })
        .limit(50);
      if (!res.error && Array.isArray(res.data)) state.adminAttentionNotifs = res.data;
    } catch (e) {
      console.warn('Sino: não foi possível carregar os itens de atenção.', e);
    }
  }

  function setAdminReadNotif(id) {
    var list = getAdminReadNotifs();
    if (!list.includes(id)) {
      list.push(id);
      localStorage.setItem('bdc2027_admin_read_notifs', JSON.stringify(list));
    }
    renderAdminNotifications();
  }

  function markAllAdminNotifsRead() {
    var allIds = [];
    state.establishments.forEach(function(est) {
      allIds.push('sub-' + est.id);
      var op = est.operational_details || {};
      if (typeof op === 'string') { try { op = JSON.parse(op); } catch(e){ op = {}; } }
      var hist = (op.curation && op.curation.history) || [];
      hist.forEach(function(h) {
        if (h.id) allIds.push(h.id);
      });
    });
    (state.adminBlockNotifs || []).forEach(function(b) {
      if (b.id) allIds.push('block-' + b.id);
    });
    (state.adminSaleNotifs || []).forEach(function(s) {
      if (s.id) allIds.push('sale-' + s.id);
    });
    (state.adminAttentionNotifs || []).forEach(function(a) {
      if (a.id) allIds.push('attention-' + a.id);
    });
    localStorage.setItem('bdc2027_admin_read_notifs', JSON.stringify(allIds));
    renderAdminNotifications();
    if (typeof global.showToast === 'function') global.showToast('Todas as notificações foram marcadas como lidas.', 'info');
  }

  function renderAdminNotifications() {
    var bellBtn = document.getElementById('btn-admin-bell');
    var badge = document.getElementById('admin-bell-badge');
    var listEl = document.getElementById('admin-notifications-list');
    if (!bellBtn || !badge || !listEl) return;

    var readList = getAdminReadNotifs();
    var notifications = [];

    // 1. Extrai eventos de submissão/reenvio de todos os estabelecimentos
    state.establishments.forEach(function(est) {
      var op = est.operational_details || {};
      if (typeof op === 'string') { try { op = JSON.parse(op); } catch(e){ op = {}; } }
      var curation = op.curation || {};
      var history = Array.isArray(curation.history) ? curation.history : [];

      // Histórico de reenvios/submissões
      history.forEach(function(h) {
        if (h.action === 'resubmission' || h.action === 'submission' || h.event_type === 'reenvio' || h.event_type === 'novo_envio') {
          notifications.push({
            id: h.id || ('sub-' + est.id + '-' + (h.submitted_at || h.date)),
            estId: est.id,
            estName: est.display_name || est.name || 'Estabelecimento',
            estType: est.establishment_type || 'pousada',
            responsible: est.responsible_name || 'Proprietário',
            eventType: (h.action === 'resubmission' || h.event_type === 'reenvio') ? 'Reenvio para análise' : 'Novo envio para análise',
            isResubmission: (h.action === 'resubmission' || h.event_type === 'reenvio'),
            kind: 'submission',
            date: h.submitted_at || h.date || h.created_at || est.created_at,
            status: est.status || 'submitted',
            read: readList.includes(h.id)
          });
        }
        // Decisão 40, Fase 5: atualização de cadastro já enviado/aprovado
        // — motivo do dono + seções alteradas, no sino (sem lista separada,
        // Decisão 43).
        if (h.action === 'registration_updated' || h.event_type === 'registration_updated') {
          var changesText = '';
          if (Array.isArray(h.changes)) changesText = h.changes.join(', ');
          else if (h.changes_text) changesText = h.changes_text;
          notifications.push({
            id: h.id || ('reg-upd-' + est.id + '-' + (h.submitted_at || h.date)),
            estId: est.id,
            estName: est.display_name || est.name || 'Estabelecimento',
            estType: est.establishment_type || 'pousada',
            responsible: h.actor || est.responsible_name || 'Proprietário',
            eventType: 'Cadastro atualizado',
            isResubmission: false,
            kind: 'registration_updated',
            detail: (h.reason ? 'Motivo: ' + h.reason : '') + (changesText ? ' — ' + changesText : ''),
            date: h.submitted_at || h.date || h.created_at || est.created_at,
            status: est.status || 'submitted',
            read: readList.includes(h.id)
          });
        }
      });

      // Se o status for submitted e não estiver no histórico
      if (est.status === 'submitted' && !notifications.some(function(n) { return n.estId === est.id; })) {
        var subId = 'sub-' + est.id;
        notifications.push({
          id: subId,
          estId: est.id,
          estName: est.display_name || est.name || 'Estabelecimento',
          estType: est.establishment_type || 'pousada',
          responsible: est.responsible_name || 'Proprietário',
          eventType: 'Envio para análise',
          isResubmission: false,
          date: est.created_at || new Date().toISOString(),
          status: est.status,
          read: readList.includes(subId)
        });
      }
    });

    // Decisões 40–43, Fase 5: bloqueios de quarto (audit) no sino.
    (state.adminBlockNotifs || []).forEach(function(b) {
      var nv = b.new_value || {};
      var estForBlock = null;
      state.establishments.forEach(function(est) {
        if (String(est.inn_id) === String(b.entity_id) || String(est.id) === String(b.entity_id)) estForBlock = est;
      });
      var fmtDate = function(d) {
        if (!d) return '';
        var parts = String(d).split('-');
        return parts.length === 3 ? parts[2] + '/' + parts[1] + '/' + parts[0] : d;
      };
      notifications.push({
        id: 'block-' + b.id,
        estId: estForBlock ? estForBlock.id : null,
        innId: b.entity_id,
        estName: estForBlock ? (estForBlock.display_name || estForBlock.name || 'Estabelecimento') : 'Pousada',
        estType: estForBlock ? (estForBlock.establishment_type || 'pousada') : 'pousada',
        responsible: b.actor_label || 'Proprietário',
        eventType: 'Quarto bloqueado',
        isResubmission: false,
        kind: 'unit_block',
        detail: (nv.unit_label ? 'Quarto ' + nv.unit_label : 'Quarto') +
          (nv.start_date ? ' — ' + fmtDate(nv.start_date) + ' a ' + fmtDate(nv.end_date) : '') +
          (b.reason ? ' — Motivo: ' + b.reason : ''),
        date: b.created_at,
        status: 'submitted',
        read: readList.includes('block-' + b.id)
      });
    });

    // Sino: vendas (11/12/2026) — pedido pago ou parcialmente pago.
    (state.adminSaleNotifs || []).forEach(function(s) {
      var totalTxt = (s.total == null || isNaN(Number(s.total))) ? '' : 'R$ ' + Number(s.total).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      notifications.push({
        id: 'sale-' + s.id,
        estId: null,
        innId: null,
        estName: s.pkg || 'Pacote',
        estType: 'venda',
        responsible: s.buyer || 'Cliente',
        eventType: 'Nova venda',
        isResubmission: false,
        kind: 'sale',
        detail: (totalTxt ? totalTxt : '') + (s.status === 'partially_paid' ? ' · 1ª parcela (Pix parcelado)' : ' · Pago') + (s.code ? ' · Pedido ' + s.code : ''),
        date: s.createdAt,
        status: s.status === 'partially_paid' ? 'Parcialmente pago' : 'Pago',
        read: readList.includes('sale-' + s.id)
      });
    });

    // Sino: atenção (12/12/2026) — vínculo de quarto compartilhado que
    // falhou e pagamento confirmado sem pedido, para revisão do admin.
    (state.adminAttentionNotifs || []).forEach(function(a) {
      var isLinkFailed = a.action === 'room_share_link_failed';
      var isSecurity = String(a.action || '').indexOf('admin_') === 0;
      var pixLabels = { pix_installment_suspended: 'Pix parcelado suspenso',
        pix_installment_cancelled: 'Pix parcelado cancelado',
        pix_installment_extended: 'Pix parcelado prorrogado' };
      notifications.push({
        id: 'attention-' + a.id,
        estId: null,
        innId: null,
        estName: isSecurity ? 'Segurança' : (isLinkFailed ? 'Quarto compartilhado' : (pixLabels[a.action] ? 'Pix parcelado' : 'Pagamento')),
        estType: 'atenção',
        responsible: escapeHtml(a.actor_label || 'Sistema'),
        eventType: isSecurity ? (a.reason || 'Novo acesso ao painel') : (isLinkFailed ? 'Vínculo de quarto compartilhado falhou' : (pixLabels[a.action] || 'Pagamento confirmado sem pedido — revisar')),
        isResubmission: false,
        kind: isSecurity ? 'security_attention' : (pixLabels[a.action] ? 'pix_attention' : 'room_attention'),
        detail: isSecurity ? '' : (a.reason ? String(a.reason) : ''),
        date: a.created_at,
        status: isSecurity ? 'Registrado' : 'Revisar',
        read: readList.includes('attention-' + a.id)
      });
    });

    // Ordena do mais recente para o mais antigo
    notifications.sort(function(a, b) {
      return new Date(b.date || 0) - new Date(a.date || 0);
    });

    var unreadCount = notifications.filter(function(n) { return !n.read; }).length;
    if (unreadCount > 0) {
      badge.textContent = unreadCount > 9 ? '9+' : unreadCount;
      badge.style.display = 'inline-block';
    } else {
      badge.style.display = 'none';
    }

    if (!notifications.length) {
      listEl.innerHTML = '<div style="text-align:center;padding:1.5rem;color:#94A3B8;font-size:0.85rem;">Nenhuma notificação recente.</div>';
      return;
    }

    listEl.innerHTML = notifications.map(function(n) {
      var dateFormatted = n.date ? new Date(n.date).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
      var bgStyle = n.read ? 'background: rgba(30,41,59,0.3); border: 1px solid rgba(255,255,255,0.06);' : 'background: rgba(14,165,233,0.12); border: 1px solid rgba(56,189,248,0.4);';
      var tagColor = (n.kind === 'unit_block' || n.kind === 'room_attention') ? '#F87171' : (n.kind === 'sale' ? '#FACC15' : (n.isResubmission ? '#FBBF24' : '#34D399'));
      var tagBg = (n.kind === 'unit_block' || n.kind === 'room_attention') ? 'rgba(239,68,68,0.2)' : (n.kind === 'sale' ? 'rgba(250,204,21,0.2)' : (n.isResubmission ? 'rgba(245,158,11,0.2)' : 'rgba(16,185,129,0.2)'));
      var detailLine = n.detail ? '<div style="font-size:0.78rem;color:#CBD5E1;margin-top:0.15rem;">' + escapeHtml(n.detail) + '</div>' : '';
      var actionLabel = n.kind === 'security_attention' ? 'Ver segurança →' : (n.kind === 'sale' ? 'Ver vendas →' : (n.kind === 'pix_attention' ? 'Ver Financeiro →' : (n.kind === 'room_attention' ? 'Ver hospedagens vendidas →' : (n.kind === 'unit_block' ? 'Ver pousada na Central →' : 'Auditar estabelecimento →'))));

      return (
        '<div class="admin-notif-item" data-notif-id="' + n.id + '" data-est-id="' + (n.estId || '') + '" data-kind="' + (n.kind || 'submission') + '" data-inn-id="' + (n.innId || '') + '" style="' + bgStyle + 'border-radius:6px;padding:0.65rem 0.75rem;cursor:pointer;transition:all 0.15s ease;">' +
          '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.5rem;">' +
            '<span style="font-size:0.75rem;font-weight:700;color:' + tagColor + ';background:' + tagBg + ';padding:2px 6px;border-radius:4px;">' + n.eventType + '</span>' +
            '<span style="font-size:0.72rem;color:#94A3B8;">' + dateFormatted + '</span>' +
          '</div>' +
          '<div style="margin-top:0.35rem;font-size:0.88rem;font-weight:700;color:#F8FAFC;">' + n.estName + ' <span style="font-size:0.75rem;font-weight:400;color:#38BDF8;">(' + n.estType + ')</span></div>' +
          '<div style="font-size:0.78rem;color:#CBD5E1;margin-top:0.15rem;">Responsável: <strong>' + n.responsible + '</strong></div>' +
          detailLine +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:0.35rem;">' +
            '<span style="font-size:0.72rem;color:#94A3B8;">Situação: <strong style="color:#F8FAFC;">' + (n.status === 'submitted' ? 'Aguardando Análise' : n.status) + '</strong></span>' +
            '<span style="font-size:0.72rem;color:#38BDF8;text-decoration:underline;">' + actionLabel + '</span>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    // Adiciona listener aos itens de notificação
    listEl.querySelectorAll('.admin-notif-item').forEach(function(item) {
      item.onclick = function() {
        var notifId = item.getAttribute('data-notif-id');
        var estId = item.getAttribute('data-est-id');
        var kind = item.getAttribute('data-kind');
        var innId = item.getAttribute('data-inn-id');
        if (notifId) setAdminReadNotif(notifId);
        var dd = document.getElementById('admin-notifications-dropdown');
        if (dd) dd.hidden = true;
        // Nova venda: abre a lista de hospedagens vendidas na Central
        // de Hospedagens (é lá que a venda aparece para o admin).
        // Item de atenção (12/12/2026) vai para o mesmo lugar: é lá
        // que o vínculo do quarto e o pedido são revisados.
        if (kind === 'security_attention') {
          if (global.AdminSecurity) global.AdminSecurity.open();
          return;
        }
        if (kind === 'pix_attention') {
          var financeTab = document.querySelector('[data-tab="tab-finance"]');
          if (financeTab && !financeTab.classList.contains('active')) financeTab.click();
          var recSub = document.querySelector('[data-finance-view="recebimentos"]');
          if (recSub) recSub.click();
          return;
        }
        if (kind === 'sale' || kind === 'room_attention') {
          var lodgingTabSale = document.querySelector('[data-tab="tab-lodging"]');
          if (lodgingTabSale && !lodgingTabSale.classList.contains('active')) lodgingTabSale.click();
          var soldSub = document.querySelector('[data-lodging-subtab="sold"]');
          if (soldSub) soldSub.click();
          return;
        }
        // Quarto bloqueado: abre o detalhe da pousada na Central de
        // Hospedagens (é lá que o bloqueio vive), não a auditoria.
        if (kind === 'unit_block' && innId) {
          var lodgingTab = document.querySelector('[data-tab="tab-lodging"]');
          if (lodgingTab && !lodgingTab.classList.contains('active')) lodgingTab.click();
          var innsSub = document.querySelector('[data-lodging-subtab="inns"]');
          if (innsSub) innsSub.click();
          if (global.AdminLodging && typeof global.AdminLodging.loadInnsFromSupabase === 'function') {
            global.AdminLodging.loadInnsFromSupabase().then(function() {
              if (typeof global.AdminLodging.openInnDetailView === 'function') global.AdminLodging.openInnDetailView(innId);
            }).catch(function() {
              if (typeof global.AdminLodging.openInnDetailView === 'function') global.AdminLodging.openInnDetailView(innId);
            });
          } else if (global.AdminLodging && typeof global.AdminLodging.openInnDetailView === 'function') {
            global.AdminLodging.openInnDetailView(innId);
          }
          return;
        }
        // Navega diretamente para a auditoria do estabelecimento na subaba Estabelecimentos
        var partTab = document.querySelector('[data-tab="tab-partners"]');
        if (partTab && !partTab.classList.contains('active')) partTab.click();
        var estSub = document.querySelector('.nav-subtab[data-nav-target*="subtab-partner-establishments"]');
        if (estSub) estSub.click();
        openEstablishmentModal(estId);
      };
    });
  }

  function initAdminNotificationsUI() {
    var bellBtn = document.getElementById('btn-admin-bell');
    var dropdown = document.getElementById('admin-notifications-dropdown');
    var markAllBtn = document.getElementById('btn-admin-mark-all-read');

    if (bellBtn && dropdown) {
      bellBtn.onclick = async function(e) {
        e.stopPropagation();
        dropdown.hidden = !dropdown.hidden;
        if (!dropdown.hidden) {
          // Clicar no sino busca dados frescos (11/12/2026): antes, ele
          // só redesenhava o que já estava carregado.
          await loadFromSupabase();
          await loadAdminBlockNotifs();
          await loadAdminSaleNotifs();
          await loadAdminAttentionNotifs();
          renderAdminNotifications();
        } else {
          renderAdminNotifications();
        }
      };
      document.addEventListener('click', function(e) {
        if (!e.target.closest('#admin-notifications-wrap')) {
          dropdown.hidden = true;
        }
      });
    }

    if (markAllBtn) {
      markAllBtn.onclick = function(e) {
        e.stopPropagation();
        markAllAdminNotifsRead();
      };
    }
  }

  // Sino: atualização automática (11/12/2026). Antes, o sino era
  // desenhado uma vez no carregamento — antes dos estabelecimentos
  // terminarem de carregar — e nunca mais: um envio novo (gestão de
  // parceiros) ou bloqueio novo só aparecia depois de clicar no sino.
  // Agora ele recarrega sozinho de 60 em 60 s e ao voltar para a aba.
  // Não recarrega com a ficha aberta, para não trocar os dados debaixo
  // de uma auditoria em andamento.
  function isAdminDetailOpen() {
    var estDetail = document.getElementById('partner-establishments-detail-view');
    if (estDetail && !estDetail.hidden) return true;
    var accDetail = document.getElementById('partner-accounts-detail-view');
    if (accDetail && !accDetail.hidden) return true;
    return false;
  }

  // Correção 11/12/2026 (print 3): com a ficha aberta, o refresh não
  // pode recarregar os estabelecimentos (não trocar os dados debaixo de
  // uma auditoria), mas vendas e bloqueios não tocam na ficha — então o
  // sino recarrega só eles e redesenha o distintivo. Antes, qualquer
  // ficha aberta congelava o distintivo até o clique no sino.
  function refreshAdminBell() {
    if (document.hidden) return;
    if (isAdminDetailOpen()) {
      loadAdminBlockNotifs().then(function() {
        return loadAdminSaleNotifs();
      }).then(function() {
        return loadAdminAttentionNotifs();
      }).then(function() {
        renderAdminNotifications();
      }).catch(function() { /* o sino nunca quebra o painel */ });
      return;
    }
    loadFromSupabase().then(function() {
      return loadAdminBlockNotifs();
    }).then(function() {
      return loadAdminSaleNotifs();
    }).then(function() {
      return loadAdminAttentionNotifs();
    }).then(function() {
      renderAdminNotifications();
    }).catch(function() { /* o sino nunca quebra o painel */ });
  }

  function startAdminBellAutoRefresh() {
    if (typeof setInterval === 'function') setInterval(refreshAdminBell, 60000);
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', function() {
        if (!document.hidden) refreshAdminBell();
      });
    }
  }


  async function saveEstablishmentAudit(payload, scope, rawAdminSave) {
    var est = state.selectedEstablishment;
    if (!est) return { ok: false, error: 'Nenhum estabelecimento selecionado.' };
    if (!rawAdminSave) return executeAdministrativeAction('admin_save', { payload: payload, scope: scope || null });

    var client = global.AdminAuth && typeof global.AdminAuth.getClient === 'function' ? global.AdminAuth.getClient() : null;
    if (!client || typeof client.rpc !== 'function') return { ok: false, error: 'Conexão autenticada obrigatória.' };
    try {
      var rpcRes = await client.rpc('bdc2027_owner_admin_update', {
        p_registration_id: est.id || est.registration_id,
        p_payload: payload
      });
      if (!rpcRes || rpcRes.error || !rpcRes.data || rpcRes.data.ok === false) return { ok: false, error: administrativeErrorMessage((rpcRes && rpcRes.error) || {}, 'Falha ao persistir no banco. Nenhuma alteração foi confirmada.') };
    } catch (e) {
      console.warn('RPC owner_admin_update erro:', e && e.message ? e.message : e);
      return { ok: false, error: administrativeErrorMessage(e, 'Falha ao persistir no banco. Nenhuma alteração foi confirmada.') };
    }

    Object.assign(est, payload);
    if (est.owner_user_id && payload.responsible_name) {
      syncResponsibleInState(est.owner_user_id, payload.responsible_name, payload.whatsapp);
    }
    renderEstablishmentsTable();
    renderAccountsTable();
    return { ok: true };
  }

  async function applyEstablishmentDecision(action, reason, correctionsMsg, scope) {
    return executeAdministrativeAction(action, { reason: reason, correctionsMessage: correctionsMsg, scope: scope || null });
  }

  async function loadFromSupabase(statusParam) {
    var client = global.AdminAuth && typeof global.AdminAuth.getClient === 'function'
      ? global.AdminAuth.getClient()
      : null;
    if (!client) return;

    var estStatusEl = document.getElementById('partner-est-status');
    var estStatusFilter = typeof statusParam === 'string' ? statusParam : (estStatusEl ? estStatusEl.value : '');

    state.accountsLoading = true;
    state.accountsError = null;
    renderAccountsTable();
    try {
      // OS 84756: Fonte oficial dinâmica de Contas de Parceiros no Supabase (restrita a admin)
      var rpcRes = await client.rpc('bdc2027_partner_accounts_list');
      if (!rpcRes.error && Array.isArray(rpcRes.data)) {
        state.accounts = deduplicateAccounts(rpcRes.data);
      } else {
        state.accounts = [];
        state.accountsError = (rpcRes.error && rpcRes.error.message) || 'Erro ao carregar contas de parceiros.';
      }
    } catch (e) {
      state.accounts = [];
      state.accountsError = e && e.message ? e.message : 'Erro ao carregar contas.';
    } finally {
      state.accountsLoading = false;
    }

    state.establishmentsError = null;
    try {
      var rpcParams = estStatusFilter === 'archived' ? { p_status: 'archived' } : {};
      var estRpcRes = await client.rpc('bdc2027_owner_admin_list', rpcParams);
      if (!estRpcRes.error && estRpcRes.data && Array.isArray(estRpcRes.data.rows)) {
        state.establishments = estRpcRes.data.rows.map(function (r) {
          // Preservar todos os dados retornados; só acrescentar aliases de interface.
          return Object.assign({}, r, {
            id: r.registration_id || r.id,
            display_name: r.display_name || r.inn_name || r.supplier_name || r.name || '',
            owner_email: r.owner_email || r.contact_email || '',
            is_soft_deleted: !!r.is_soft_deleted
          });
        });
      } else {
        var query = client.from('app_bdc2027_owner_registrations').select('*').order('created_at', { ascending: false });
        if (estStatusFilter === 'archived') {
          query = query.eq('status', 'archived');
        }
        var estRes = await query;
        if (!estRes.error && Array.isArray(estRes.data)) {
          state.establishments = estRes.data.map(function (r) {
            var op = r.operational_details || {};
            if (typeof op === 'string') { try { op = JSON.parse(op); } catch (e) { op = {}; } }
            r.is_soft_deleted = !!op.soft_delete;
            return r;
          });
        } else {
          state.establishmentsError = (estRes.error && estRes.error.message) || (estRpcRes.error && estRpcRes.error.message) || 'Erro ao carregar estabelecimentos.';
        }
      }
    } catch (e) {
      state.establishmentsError = e && e.message ? e.message : 'Erro ao carregar estabelecimentos.';
    }

    renderAccountsTable();
    renderEstablishmentsTable();
    // Sino (11/12/2026): o sino lê state.establishments — sem isto, ele
    // ficava com os dados do carregamento inicial e um envio novo só
    // aparecia depois de clicar no sino.
    renderAdminNotifications();
  }

  function initCustomersSubtabs() {
    var customers = document.getElementById('tab-customers');
    if (!customers || customers.__customersSubtabsBound) return;
    customers.__customersSubtabsBound = true;

    var buttons = Array.prototype.slice.call(customers.querySelectorAll('.partners-subtab-btn'));
    var panels = Array.prototype.slice.call(customers.querySelectorAll('.partners-subtab-panel'));

    function activateSubtab(selected) {
      var targetId = selected.getAttribute('data-subtab');
      buttons.forEach(function (btn) {
        var active = btn === selected;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
        btn.tabIndex = active ? 0 : -1;
      });
      panels.forEach(function (panel) { panel.hidden = panel.id !== targetId; });
    }

    buttons.forEach(function (btn) {
      btn.addEventListener('click', function () { activateSubtab(btn); });
    });

    if (buttons.length) activateSubtab(buttons.filter(function (btn) { return btn.classList.contains('active'); })[0] || buttons[0]);
  }

  function initAdminPartners() {
    initCustomersSubtabs();
    var section = document.getElementById('tab-partners');
    if (!section) return;
    if (section.__adminPartnersInitialized) return;
    section.__adminPartnersInitialized = true;

    section.querySelectorAll('.partners-subtab-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var targetId = btn.getAttribute('data-subtab');
        section.querySelectorAll('.partners-subtab-btn').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
        section.querySelectorAll('.partners-subtab-panel').forEach(function (panel) {
          panel.hidden = panel.id !== targetId;
        });
        if (targetId === 'subtab-partner-accounts' || targetId === 'subtab-partner-establishments') {
          loadFromSupabase();
        }
      });
    });

    ['partner-acc-search', 'partner-acc-status'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', renderAccountsTable);
        el.addEventListener('change', renderAccountsTable);
      }
    });

    ['partner-est-search', 'partner-est-type', 'partner-est-status'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('input', renderEstablishmentsTable);
    });

    var estStatusEl = document.getElementById('partner-est-status');
    if (estStatusEl) {
      estStatusEl.addEventListener('change', function () {
        loadFromSupabase(estStatusEl.value);
      });
    }

    section.addEventListener('click', function (e) {
      var accBtn = e.target.closest && e.target.closest('[data-open-account]');
      if (accBtn) openAccountModal(accBtn.getAttribute('data-open-account'));
      var estBtn = e.target.closest && e.target.closest('[data-open-est]');
      if (estBtn) openEstablishmentModal(estBtn.getAttribute('data-open-est'));

      var backBtn = e.target.closest && e.target.closest('.btn-back-to-partners');
      if (backBtn) {
        var backTarget = backBtn.getAttribute('data-back-to') || 'accounts';
        showPartnerView(backTarget);
      }
    });

    document.querySelectorAll('[data-close-modal]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var m = document.getElementById(btn.getAttribute('data-close-modal'));
        if (m) m.classList.add('hidden');
      });
    });

    // Form Edição de Conta de Parceiro (Modal Legado & Tela Dedicada)
    var handlePaSubmit = async function (e, isView) {
      e.preventDefault();
      var acc = state.selectedAccount;
      if (!acc) return;
      var suf = isView ? '-view' : '';
      var name = (document.getElementById('pa-edit-name' + suf) || {}).value || '';
      var phone = (document.getElementById('pa-edit-phone' + suf) || {}).value || '';
      var email = (document.getElementById('pa-edit-email' + suf) || {}).value || '';
      var res = await updatePartnerAccount(acc.user_id, name, phone, email);
      if (res.ok) {
        if (typeof global.showToast === 'function') global.showToast('Conta de parceiro atualizada com sucesso!', 'success');
        var m = document.getElementById('modal-partner-account');
        if (m) m.classList.add('hidden');
        showPartnerView('accounts');
      } else {
        if (typeof global.showToast === 'function') global.showToast('Erro: ' + res.error, 'error');
      }
    };

    var paForm = document.getElementById('form-pa-edit');
    if (paForm) paForm.addEventListener('submit', function (e) { handlePaSubmit(e, false); });
    var paFormView = document.getElementById('form-pa-edit-view');
    if (paFormView) paFormView.addEventListener('submit', function (e) { handlePaSubmit(e, true); });

    var handlePaToggle = async function (isView) {
      var suf = isView ? '-view' : '';
      var reasonEl = document.getElementById('pa-block-reason' + suf);
      try {
        await toggleAccountBlock(reasonEl ? reasonEl.value : '');
      } catch (err) {
        if (typeof global.showToast === 'function') global.showToast((err && err.message) || 'Não foi possível alterar a conta.', 'error');
        return;
      }
      if (typeof global.showToast === 'function') global.showToast('Situação da conta alterada.', 'info');
      var m = document.getElementById('modal-partner-account');
      if (m) m.classList.add('hidden');
      showPartnerView('accounts');
    };

    var toggleBlockBtn = document.getElementById('btn-pa-toggle-block');
    if (toggleBlockBtn) toggleBlockBtn.addEventListener('click', function () { handlePaToggle(false); });
    var toggleBlockBtnView = document.getElementById('btn-pa-toggle-block-view');
    if (toggleBlockBtnView) toggleBlockBtnView.addEventListener('click', function () { handlePaToggle(true); });

    var handlePaArchive = async function (isView) {
      var acc = state.selectedAccount;
      if (!acc) return;
      var accName = acc.full_name || acc.email || 'este parceiro';
      var confirmed = global.AdminNav && typeof global.AdminNav.confirmAction === 'function'
        ? await global.AdminNav.confirmAction({
            title: 'Arquivar conta?',
            description: '"' + accName + '" perde o acesso. Arquivar não exclui; com voucher ou reserva vinculada, o servidor recusa.',
            confirmLabel: 'Sim, arquivar'
          })
        : false;
      if (!confirmed) return;
      var suf = isView ? '-view' : '';
      var reasonEl = document.getElementById('pa-block-reason' + suf);
      try {
        await archivePartnerAccount(acc.user_id, reasonEl ? reasonEl.value : 'Arquivamento solicitado pelo painel admin');
      } catch (err) {
        if (typeof global.showToast === 'function') global.showToast((err && err.message) || 'Não foi possível arquivar a conta.', 'error');
        return;
      }
      if (typeof global.showToast === 'function') global.showToast('Conta arquivada.', 'info');
      var m = document.getElementById('modal-partner-account');
      if (m) m.classList.add('hidden');
      showPartnerView('accounts');
    };

    var archiveAccBtn = document.getElementById('btn-pa-archive');
    if (archiveAccBtn) archiveAccBtn.addEventListener('click', function () { handlePaArchive(false); });
    var archiveAccBtnView = document.getElementById('btn-pa-archive-view');
    if (archiveAccBtnView) archiveAccBtnView.addEventListener('click', function () { handlePaArchive(true); });

    // Form Edição de Estabelecimento (Modal Legado & Tela Dedicada)
    var handlePeSubmit = async function (e, isView) {
      e.preventDefault();
      var est = state.selectedEstablishment;
      if (!est) return;
      var suf = isView ? '-view' : '';

      var cadasturVal = ((document.getElementById('pe-cadastur' + suf) || {}).value || '').replace(/\D/g, '');
      if (cadasturVal.length > 0 && cadasturVal.length !== 14) {
        if (typeof global.showToast === 'function') {
          global.showToast('Cadastur inválido. Informe os 14 dígitos numéricos do registro.', 'error');
        } else {
          alert('Cadastur inválido. Informe os 14 dígitos numéricos do registro.');
        }
        var cInput = document.getElementById('pe-cadastur' + suf);
        if (cInput) cInput.focus();
        return;
      }

      var payload = {
        display_name: (document.getElementById('pe-name' + suf) || {}).value || est.display_name,
        establishment_type: (document.getElementById('pe-type' + suf) || {}).value || est.establishment_type,
        cnpj: (document.getElementById('pe-cnpj' + suf) || {}).value || '',
        cadastur: cadasturVal || (document.getElementById('pe-cadastur' + suf) || {}).value || '',
        whatsapp: (document.getElementById('pe-whatsapp' + suf) || {}).value || '',
        contact_email: (document.getElementById('pe-contact-email' + suf) || {}).value || '',
        instagram: (document.getElementById('pe-instagram' + suf) || {}).value || '',
        maps_url: (document.getElementById('pe-maps' + suf) || {}).value || '',
        address: (document.getElementById('pe-address' + suf) || {}).value || '',
        city: (document.getElementById('pe-city' + suf) || {}).value || '',
        state: (document.getElementById('pe-state' + suf) || {}).value || '',
        description: (document.getElementById('pe-description' + suf) || {}).value || '',
        responsible_name: (document.getElementById('pe-resp-name' + suf) || {}).value || '',
        corrections_message: (document.getElementById('pe-corrections-msg' + suf) || {}).value || null
      };

      var res = await saveEstablishmentAudit(payload, document.getElementById('modal-partner-establishment'));
      if (res.ok) {
        if (typeof global.showToast === 'function') global.showToast('Estabelecimento atualizado com sucesso!', 'success');
        var m = document.getElementById('modal-partner-establishment');
        if (m) m.classList.add('hidden');
        showPartnerView('establishments');
      } else {
        if (typeof global.showToast === 'function') global.showToast('Erro: ' + res.error, 'error');
      }
    };

    var peForm = document.getElementById('form-pe-audit');
    if (peForm) peForm.addEventListener('submit', function (e) { handlePeSubmit(e, false); });
    var peFormView = document.getElementById('form-pe-audit-view');
    if (peFormView) peFormView.addEventListener('submit', function (e) { handlePeSubmit(e, true); });

    // Um único listener delegado atende tela dedicada, modal e futuras categorias.
    section.addEventListener('click', async function (e) {
      var actionBtn = e.target && typeof e.target.closest === 'function'
        ? e.target.closest('[data-pe-action], #btn-admin-send-curation-msg, #btn-admin-save-est-detail')
        : null;
      if (!actionBtn || !section.contains(actionBtn) || actionBtn.disabled) return;
      e.preventDefault();

      var container = actionBtn.closest('.admin-audit-decision-box') || actionBtn.closest('.modal-backdrop') || section;
      var action = actionBtn.getAttribute('data-pe-action') || '';

      if (actionBtn.id === 'btn-admin-save-est-detail') {
        var saveRes = await executeAdministrativeAction('admin_save', { scope: container });
        if (!saveRes.ok && !saveRes.silent) showAdministrativeToast('Erro ao salvar: ' + (saveRes.error || 'Nenhuma gravação foi feita.'), 'error');
        return;
      }

      if (actionBtn.id === 'btn-admin-send-curation-msg') {
        await sendCurationMessageToPartner(container);
        return;
      }

      var reasonEl = findFieldInScope(container, ['pe-decision-reason-view', 'pe-decision-reason']);
      var corrEl = findFieldInScope(container, ['pe-corrections-msg-view', 'pe-corrections-msg']);
      var normalizedAction = PE_ACTION_MAP[action] || action;

      if (normalizedAction === 'archive') {
        var estName = (state.selectedEstablishment && (state.selectedEstablishment.display_name || state.selectedEstablishment.name)) || 'este estabelecimento';
        var confirmed = global.AdminNav && typeof global.AdminNav.confirmAction === 'function'
          ? await global.AdminNav.confirmAction({
              title: 'Arquivar estabelecimento?',
              description: '"' + estName + '" sai da vitrine e das listas ativas. Arquivar não exclui.',
              confirmLabel: 'Sim, arquivar'
            })
          : false;
        if (!confirmed) return;
      }

      var res = await applyEstablishmentDecision(normalizedAction, reasonEl ? reasonEl.value : '', corrEl ? corrEl.value : '', container);
      if (!res.ok) {
        if (!res.silent) showAdministrativeToast(res.error || 'Erro ao executar ação administrativa.', 'error');
        focusAdministrativeError(container, res.error_code);
        return;
      }

      showAdministrativeToast(res.message || ('Decisão persistida com sucesso: ' + res.status), 'success');
      var m = document.getElementById('modal-partner-establishment');
      if (m) m.classList.add('hidden');
      if (typeof showPartnerView === 'function') showPartnerView('establishments');
    });

    var bindCadasturMask = function (inputEl) {
      if (!inputEl) return;
      inputEl.setAttribute('inputmode', 'numeric');
      inputEl.setAttribute('maxlength', '14');
      var filterFn = function () {
        var clean = inputEl.value.replace(/\D/g, '').slice(0, 14);
        if (inputEl.value !== clean) {
          inputEl.value = clean;
        }
      };
      inputEl.addEventListener('input', filterFn);
      inputEl.addEventListener('paste', filterFn);
      inputEl.addEventListener('blur', filterFn);
    };

    bindCadasturMask(document.getElementById('pe-cadastur'));
    bindCadasturMask(document.getElementById('pe-cadastur-view'));

    var partnerTabBtn = document.querySelector('[data-tab="tab-partners"]');
    if (partnerTabBtn) {
      partnerTabBtn.addEventListener('click', loadFromSupabase);
    }

    renderAccountsTable();
    renderEstablishmentsTable();
    loadFromSupabase();
    initAdminNotificationsUI();
    // Fase 5: o sino conta os bloqueios de quarto desde o carregamento.
    // Vendas (11/12/2026): o sino também conta os pedidos pagos.
    // Atenção (12/12/2026): vínculo falho e pagamento sem pedido.
    loadAdminBlockNotifs().then(function() {
      return loadAdminSaleNotifs();
    }).then(function() {
      return loadAdminAttentionNotifs();
    }).then(function() { renderAdminNotifications(); });
    // Sino: atualização automática a cada 60 s + ao voltar para a aba.
    startAdminBellAutoRefresh();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initAdminPartners);
    } else {
      initAdminPartners();
    }
  }

  var api = {
    state: state,
    loadFromSupabase: loadFromSupabase,
    filterAccounts: filterAccounts,
    filterEstablishments: filterEstablishments,
    syncResponsibleInState: syncResponsibleInState,
    openAccountModal: openAccountModal,
    updatePartnerAccount: updatePartnerAccount,
    toggleAccountBlock: toggleAccountBlock,
    archivePartnerAccount: archivePartnerAccount,
    openEstablishmentModal: openEstablishmentModal,
    saveEstablishmentAudit: saveEstablishmentAudit,
    applyEstablishmentDecision: applyEstablishmentDecision,
    sendCurationMessageToPartner: sendCurationMessageToPartner,
    executeAdministrativeAction: executeAdministrativeAction,
    renderAccountsTable: renderAccountsTable,
    renderEstablishmentsTable: renderEstablishmentsTable,
    init: initAdminPartners
  };

  global.AdminPartners = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { AdminPartners: api };
  }
})(typeof window !== 'undefined' ? window : globalThis);
