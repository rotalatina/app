/* ============================================================
   PAINEL ADMIN — Central de Hospedagens e Alocação de Hóspedes
   OS Nº 27 — Etapas 5 e 6 (Frontend / UX)
   Controle Operacional • Isolamento Real • Auditoria Append-Only
   ============================================================ */
(function (global) {
  'use strict';

  var state = {
    inns: [],
    innsError: null,
    selectedInn: null,
    guests: [],
    selectedGuestIds: [],
    allocations: [],
    auditLogs: [],
    unpaidPendingCount: 0,
    activeFilterMode: 'all',
    isLoading: false,
    // Fase 3c (10/12/2026): inventário do catálogo, por pousada e por
    // quarto — a Central lê quartos/unidades do catálogo, não do
    // snapshot do cadastro.
    catalogRooms: {},
    catalogUnits: {}
  };

  function escapeHtml(raw) {
    return String(raw == null ? '' : raw)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function resolvePhotoUrl(raw) {
    if (!raw) return 'https://rotalatina.com.br/img-videos/logos/logo-rota-latina-emblema.png';
    if (raw.indexOf('http://') === 0 || raw.indexOf('https://') === 0 || raw.indexOf('/') === 0) return raw;
    var supabaseUrl = (global.ADMIN_CONFIG && global.ADMIN_CONFIG.SUPABASE_URL) || 'https://dsiyqphktrpjohzpixyx.supabase.co';
    return supabaseUrl + '/storage/v1/object/public/event-media/' + raw.replace(/^\/+/, '');
  }

  function escHtml(str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function formatBRLAdmin(val) {
    var n = Number(val);
    if (isNaN(n)) return '—';
    return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  function enhanceSelects(scope) { if (window.BDC_ADM_CSELECT) window.BDC_ADM_CSELECT.setupAll(scope || document); }
  function statusText(raw) { var m={linked:'Vinculado',pending:'Aguardando',confirmed:'Confirmada',checked_in:'Check-in feito',cancelled:'Cancelada',canceled:'Cancelada',approved:'Aprovada',submitted:'Aguardando análise',in_review:'Em análise',awaiting_corrections:'Correções solicitadas',active:'Ativo',blocked:'Bloqueado',maintenance:'Manutenção',private:'Privativo',collective:'Coletivo',coletivo:'Coletivo',privativo:'Privativo'}; var k=String(raw||'').toLowerCase(); return m[k]||(raw?String(raw).replace(/_/g,' '):'—'); }
  function actionText(raw) { var m={allocate:'Alocação',allocated:'Alocação',deallocate:'Desalocação',transfer:'Troca de quarto',move:'Troca de quarto',change_inn:'Troca de pousada',cancel:'Cancelamento',block:'Bloqueio',unblock:'Desbloqueio'}; var k=String(raw||'').toLowerCase(); return m[k]||statusText(raw); }
  function getAdminClient() {
    return global.AdminAuth && typeof global.AdminAuth.getClient === 'function' ? global.AdminAuth.getClient() : null;
  }

  function isPrivateBookingMode(mode) {
    var m = String(mode || '').toLowerCase();
    return m === 'private' || m === 'privativo';
  }

  // Preferência de compartilhamento do comprador (Decisão 22):
  // feminino, masculino ou misto (desired_sharing_mode).
  function sharingModeLabel(mode) {
    var m = String(mode || '').toLowerCase();
    if (m === 'female') return 'Feminino';
    if (m === 'male') return 'Masculino';
    if (m === 'mixed') return 'Misto';
    return null;
  }

  // Micro 3/7 (18/12/2026): perfil da promessa da compra. Mesma
  // regra do servidor (bdc2027_collective_profile): preferencias da
  // reserva; divergencia = misto; sem preferencia, sharing_mode da
  // reserva; sem nada, misto.
  function collectiveProfile(item) {
    var pref = String((item && item.preference) || '').toLowerCase();
    if (pref === 'female' || pref === 'male' || pref === 'mixed') return pref;
    var fb = String((item && item.sharingMode) || '').toLowerCase();
    if (fb === 'female' || fb === 'male' || fb === 'mixed') return fb;
    return 'mixed';
  }

  function guestNamesOf(item) {
    var names = (item && Array.isArray(item.names)) ? item.names.filter(Boolean) : [];
    if (!names.length && item) names = [item.name || item.guestName || 'Hóspede'];
    return names;
  }

  // Selecao atual resolvida (pendentes e, ao mover, alocados).
  function selectedReservations() {
    return state.selectedGuestIds.map(function (id) {
      return state.guests.find(function (g) { return g.id === id; }) ||
        state.allocations.find(function (a) { return a.guestId === id || a.id === id; });
    }).filter(Boolean);
  }

  function adminToast(msg, type) {
    if (typeof global.showToast === 'function') global.showToast(msg, type);
  }

  // ---------------------------------------------------------------
  // Quarto compartilhado (§6.6 do design, 09/12/2026)
  // A ficha do quarto mostra TODOS os ocupantes do quarto, de todos os
  // pedidos, via bdc2027_admin_room_share(p_order_id) — o pedido da
  // compradora. Sem quarto compartilhado, a ficha informa isso e a
  // Central continua igual a hoje.
  // ---------------------------------------------------------------
  async function loadRoomShareDetail(orderId, containerId) {
    var container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = '<p class="lodging-detail-note">Carregando ocupantes…</p>';
    try { container.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
    var client = getAdminClient();
    if (!client) {
      container.innerHTML = '<p class="lodging-detail-note is-error">Não foi possível consultar o quarto.</p>';
      return;
    }
    try {
      var res = await client.rpc('bdc2027_admin_room_share', { p_order_id: orderId });
      if (res && res.error) throw new Error(res.error.message || 'RPC indisponível.');
      var data = (res && res.data) || null;
      if (!data || (!data.code && !data.order_code && !(data.companions || []).length && !(data.links || []).length)) {
        container.innerHTML = '<div class="gp-empty-state lodging-detail-empty"><h4>Sem acompanhantes neste quarto</h4></div>';
        return;
      }
      renderRoomShareDetail(data, orderId, container);
    } catch (err) {
      console.warn('Quarto compartilhado indisponível:', err);
      container.innerHTML = '<p class="lodging-detail-note is-error">Não foi possível carregar o quarto compartilhado.</p>';
    }
  }

  function renderRoomShareDetail(data, orderId, container) {
    var companions = Array.isArray(data.companions) ? data.companions : [];
    var links = Array.isArray(data.links) ? data.links : [];

    var companionsHtml = companions.length ? companions.map(function (cp) {
      var isLinked = String(cp.status || '').toLowerCase() === 'linked';
      var statusLabel = isLinked ? 'Vinculado' : 'Aguardando';
      var statusCls = isLinked ? 'gp-status--approved' : 'gp-status--corrections';
      var actions = '';
      if (cp.id && !isLinked) {
        actions = '<button type="button" class="btn btn--secondary btn--sm" data-rs-action="resend" data-companion-id="' + escHtml(cp.id) + '">Reenviar convite</button>' +
          // Fase 7 (10/12/2026, Decisão 14): vínculo manual pelo admin,
          // com auditoria (exceção expressa à camada de proteção).
          '<button type="button" class="btn btn--secondary btn--sm" data-rs-action="link-manual" data-companion-id="' + escHtml(cp.id) + '" data-companion-email="' + escHtml(cp.email || '') + '" data-companion-name="' + escHtml(cp.full_name || '') + '">Vincular manualmente</button>';
      } else if (cp.id && isLinked) {
        actions = '<button type="button" class="btn btn--danger btn--sm" data-rs-action="unlink" data-companion-id="' + escHtml(cp.id) + '" data-companion-name="' + escHtml(cp.full_name || '') + '">Desvincular</button>';
      }
      return (
        '<tr>' +
          '<td><strong>' + escHtml(cp.full_name || '—') + '</strong><br><span class="customer-row-meta">' + escHtml(cp.email || '—') + (cp.phone ? ' • ' + escHtml(cp.phone) : '') + '</span></td>' +
          '<td>' + (cp.linked_order_code ? escHtml(cp.linked_order_code) : '—') + '</td>' +
          '<td><span class="gp-status-pill ' + statusCls + '">' + statusLabel + '</span></td>' +
          '<td><div class="lodging-detail-actions">' + actions + '</div></td>' +
        '</tr>'
      );
    }).join('') : '<tr><td colspan="4" class="lodging-detail-empty-cell">Nenhum acompanhante declarado neste quarto.</td></tr>';

    var linksHtml = links.length ? links.map(function (l) {
      var linkStatus = String(l.status || '').toLowerCase() === 'linked' ? 'gp-status--approved' : 'gp-status--corrections';
      return (
        '<tr>' +
          '<td><strong>' + escHtml(l.full_name || '—') + '</strong><br><span class="customer-row-meta">' + escHtml(l.email || '—') + '</span></td>' +
          '<td>' + escHtml(l.origin_order_code || '—') + '</td>' +
          '<td>' + escHtml(l.package_code || '—') + '</td>' +
          '<td>' + (l.ticket_count != null ? Number(l.ticket_count) : '—') + '</td>' +
          '<td>' + (l.discount_applied != null ? formatBRLAdmin(l.discount_applied) : '—') + '</td>' +
          '<td><span class="gp-status-pill ' + linkStatus + '">' + escHtml(statusText(l.status)) + '</span></td>' +
        '</tr>'
      );
    }).join('') : '<tr><td colspan="6" class="lodging-detail-empty-cell">Nenhum vínculo confirmado ainda.</td></tr>';

    container.innerHTML =
      '<div class="allocation-box lodging-share-box">' +
        '<div class="lodging-share-head">' +
          '<div><span class="lodging-detail-eyebrow">Quarto compartilhado</span><h3>' + escHtml(data.inn_name || 'Pousada') + ' • ' + escHtml(data.room_name || 'Quarto') + '</h3>' +
          '<p class="lodging-share-meta">Compradora: <strong>' + escHtml(data.buyer_name || '—') + '</strong>' + (data.buyer_email ? ' • ' + escHtml(data.buyer_email) : '') + ' • Pedido ' + escHtml(data.order_code || '') + '</p></div>' +
          '<div class="lodging-share-code"><span>Código do quarto</span><strong>' + escHtml(data.code || '—') + '</div>' +
          // Fase 7 (10/12/2026, Decisão 13): regenerar o código.
          '<button type="button" class="btn btn--secondary btn--sm" data-rs-action="regenerate" data-order-id="' + escHtml(orderId) + '">Regenerar código</button></div>' +
        '</div>' +
        '<dl class="lodging-share-facts">' +
          '<div><dt>Preço do quarto</dt><dd>' + (data.room_price != null ? formatBRLAdmin(data.room_price) : '—') + '</dd></div>' +
          '<div><dt>Extra da compradora</dt><dd>' + (data.extra_paid != null ? formatBRLAdmin(data.extra_paid) : '—') + '</dd></div>' +
        '</dl>' +
        '<h4 class="lodging-detail-subhead">Acompanhantes</h4>' +
        '<div class="allocations-table-wrap"><table class="allocations-table"><thead><tr><th>Acompanhante</th><th>Pedido vinculado</th><th>Estado do vínculo</th><th>Ações</th></tr></thead><tbody>' + companionsHtml + '</tbody></table></div>' +
        '<h4 class="lodging-detail-subhead">Vínculos confirmados</h4>' +
        '<div class="allocations-table-wrap"><table class="allocations-table"><thead><tr><th>Acompanhante</th><th>Pedido de origem</th><th>Pacote</th><th>Ingressos</th><th>Desconto aplicado</th><th>Estado</th></tr></thead><tbody>' + linksHtml + '</tbody></table></div>' +
      '</div>';

    container.querySelectorAll('[data-rs-action="resend"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        adminResendInvite(btn.getAttribute('data-companion-id'), orderId, container.id);
      });
    });
    container.querySelectorAll('[data-rs-action="regenerate"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        adminRegenerateRoomCode(btn.getAttribute('data-order-id'), container.id);
      });
    });
    container.querySelectorAll('[data-rs-action="link-manual"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        adminLinkCompanionManually(btn.getAttribute('data-companion-id'), btn.getAttribute('data-companion-email'), btn.getAttribute('data-companion-name'), orderId, container.id);
      });
    });
    container.querySelectorAll('[data-rs-action="unlink"]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var name = btn.getAttribute('data-companion-name') || 'este acompanhante';
        var confirmed = window.AdminNav && typeof window.AdminNav.confirmAction === 'function'
          ? await window.AdminNav.confirmAction({
              title: 'Desvincular acompanhante?',
              description: name + ' volta para "aguardando" e poderá vincular novamente.',
              confirmLabel: 'Sim, desvincular'
            })
          : false;
        if (!confirmed) return;
        adminUnlinkCompanion(btn.getAttribute('data-companion-id'), orderId, container.id);
      });
    });
  }

  async function adminResendInvite(companionId, orderId, containerId) {
    var client = getAdminClient();
    if (!client) { adminToast('Cliente do painel indisponível.', 'error'); return; }
    try {
      var res = await client.rpc('bdc2027_admin_resend_room_companion_invite', { p_companion_id: companionId });
      if (res && res.error) throw new Error(res.error.message || 'Não foi possível reenviar o convite.');
      var data = (res && res.data) || {};
      if (data.ok === false) throw new Error(data.error_code || 'Não foi possível reenviar o convite.');
      adminToast(data.created ? 'Convite reenviado — novo e-mail enfileirado.' : 'Convite reenviado.', 'success');
      await loadRoomShareDetail(orderId, containerId);
    } catch (err) {
      console.warn('Reenvio de convite falhou:', err);
      adminToast('Não foi possível reenviar o convite. Tente novamente.', 'error');
    }
  }

  async function adminUnlinkCompanion(companionId, orderId, containerId) {
    var client = getAdminClient();
    if (!client) { adminToast('Cliente do painel indisponível.', 'error'); return; }
    try {
      var res = await client.rpc('bdc2027_admin_unlink_room_companion', { p_companion_id: companionId });
      if (res && res.error) throw new Error(res.error.message || 'Não foi possível desvincular.');
      var data = (res && res.data) || {};
      if (data.ok === false) throw new Error(data.error_code || 'Não foi possível desvincular.');
      adminToast('Acompanhante desvinculado — voltou para "aguardando".', 'success');
      await loadRoomShareDetail(orderId, containerId);
    } catch (err) {
      console.warn('Desvincular acompanhante falhou:', err);
      adminToast('Não foi possível desvincular. Tente novamente.', 'error');
    }
  }

  // Fase 7 (10/12/2026, Decisões 13 e 14): caixinha de ação dentro do
  // detalhe do quarto compartilhado (mesmo padrão do actionBox da aba
  // Hospedagens vendidas, mas local a este detalhe).
  function rsActionBox(container, title, bodyHtml) {
    var box = document.getElementById('room-share-action');
    if (!box) {
      box = document.createElement('div');
      box.id = 'room-share-action';
      container.appendChild(box);
    }
    box.innerHTML =
      '<div class="allocation-box lodging-detail-action-box">' +
        '<h4 class="lodging-detail-action-title">' + escHtml(title) + '</h4>' +
        bodyHtml +
        '<p class="lodging-detail-error" id="room-share-action-error" role="alert"></p>' +
        '<div class="lodging-detail-actions">' +
          '<button type="button" class="btn btn--primary btn--sm" id="room-share-action-confirm">Confirmar</button>' +
          '<button type="button" class="btn btn--secondary btn--sm" id="room-share-action-cancel">Cancelar</button>' +
        '</div>' +
      '</div>';
    var cancelBtn = document.getElementById('room-share-action-cancel');
    if (cancelBtn) cancelBtn.addEventListener('click', function () { box.innerHTML = ''; });
    try { box.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
    return box;
  }

  function rsActionError(message) {
    var el = document.getElementById('room-share-action-error');
    if (el) el.textContent = message || '';
  }

  // Decisão 13: regenerar o código do quarto compartilhado. Quem já
  // vinculou continua vinculado; quem ainda não vinculou precisa do
  // código novo + reenvio do convite.
  function adminRegenerateRoomCode(orderId, containerId) {
    var container = document.getElementById(containerId);
    if (!container) return;
    var box = rsActionBox(container, 'Regenerar código do quarto',
      '<p class="lodging-detail-action-note">Quem aguarda vínculo precisará do código novo.</p>' +
      '<label class="lodging-detail-field">Motivo (obrigatório, mínimo 5 caracteres)<br><input id="room-share-regen-reason" type="text" placeholder="Ex.: código vazou, código não chega ao acompanhante"></label>');
    if (!box) return;
    enhanceSelects(document); document.getElementById('room-share-action-confirm').addEventListener('click', async function () {
      var reason = (document.getElementById('room-share-regen-reason') || {}).value || '';
      if (reason.trim().length < 5) { rsActionError('Informe o motivo (mínimo 5 caracteres).'); return; }
      var client = getAdminClient();
      if (!client) { rsActionError('Cliente do painel indisponível.'); return; }
      try {
        var res = await client.rpc('bdc2027_admin_regenerate_room_share_code', { p_order_id: orderId, p_reason: reason.trim() });
        if (res && res.error) throw new Error(res.error.message || 'Não foi possível regenerar o código.');
        var data = (res && res.data) || {};
        if (data.ok === false) throw new Error(data.error_message || 'Não foi possível regenerar o código.');
        adminToast('Código regenerado: ' + (data.new_code || '') + '. Reenvie o convite aos acompanhantes em "Aguardando".', 'success');
        await loadRoomShareDetail(orderId, containerId);
      } catch (err) {
        console.warn('Regenerar código falhou:', err);
        rsActionError(err.message || 'Não foi possível regenerar o código.');
      }
    });
  }

  // Decisão 14: vincular um participante manualmente, com auditoria
  // (exceção expressa à camada de proteção). A validação estrita por
  // e-mail continua valendo no servidor: o participante tem que ter o
  // mesmo e-mail do acompanhante declarado.
  async function adminLinkCompanionManually(companionId, companionEmail, companionName, orderId, containerId) {
    var container = document.getElementById(containerId);
    if (!container) return;
    var box = rsActionBox(container, 'Vincular manualmente — ' + (companionName || 'acompanhante'),
      '<p class="lodging-detail-action-note">Mesmo e-mail: ' + escHtml(companionEmail || '—') + '. Sem desconto retroativo.</p>' +
      '<label class="lodging-detail-field">Participante<br><select id="room-share-link-participant"><option value="">Buscando participantes com este e-mail…</option></select></label>' +
      '<label class="lodging-detail-field">Motivo (obrigatório, mínimo 5 caracteres)<br><input id="room-share-link-reason" type="text" placeholder="Ex.: acompanhante não conseguiu usar o código"></label>');
    if (!box) return;
    var select = document.getElementById('room-share-link-participant');
    var client = getAdminClient();
    if (!client) { rsActionError('Cliente do painel indisponível.'); return; }
    try {
      var res = await client.from('app_bdc2027_participants')
        .select('id, full_name, email, order_id')
        .ilike('email', (companionEmail || '').trim())
        .order('created_at');
      if (res.error) throw res.error;
      var parts = Array.isArray(res.data) ? res.data : [];
      select.innerHTML = parts.length
        ? parts.map(function (p) { return '<option value="' + escHtml(p.id) + '">' + escHtml(p.full_name || '—') + ' — ' + escHtml(p.email || '') + '</option>'; }).join('')
        : '<option value="">Nenhum participante com este e-mail</option>';
    } catch (err) {
      select.innerHTML = '<option value="">Não foi possível buscar os participantes</option>';
    }
    enhanceSelects(document); document.getElementById('room-share-action-confirm').addEventListener('click', async function () {
      var participantId = select.value;
      var reason = (document.getElementById('room-share-link-reason') || {}).value || '';
      if (!participantId) { rsActionError('Escolha um participante com o mesmo e-mail do acompanhante.'); return; }
      if (reason.trim().length < 5) { rsActionError('Informe o motivo (mínimo 5 caracteres).'); return; }
      try {
        var res = await client.rpc('bdc2027_admin_link_room_companion', { p_companion_id: companionId, p_participant_id: participantId, p_reason: reason.trim() });
        if (res && res.error) throw new Error(res.error.message || 'Não foi possível vincular.');
        var data = (res && res.data) || {};
        if (data.ok === false) throw new Error(data.error_message || 'Não foi possível vincular.');
        adminToast('Acompanhante vinculado manualmente.', 'success');
        await loadRoomShareDetail(orderId, containerId);
      } catch (err) {
        console.warn('Vínculo manual falhou:', err);
        rsActionError(err.message || 'Não foi possível vincular.');
      }
    });
  }

  // Espera o cliente do AdminAuth ficar pronto (11/12/2026, print 6):
  // o init da Central roda no DOMContentLoaded ANTES do AdminAuth.init()
  // do app.js criar o cliente — sem esperar, a tela nascia no erro e as
  // pousadas so apareciam no "Tentar novamente". Espera ate 15 s; so
  // mostra o erro se o cliente nunca aparecer.
  async function waitForAdminClient(timeoutMs) {
    var waited = 0;
    var limit = timeoutMs || 15000;
    while (waited < limit) {
      var c = global.AdminAuth && typeof global.AdminAuth.getClient === 'function' ? global.AdminAuth.getClient() : null;
      if (c) return c;
      await new Promise(function (resolve) { setTimeout(resolve, 300); });
      waited += 300;
    }
    return null;
  }

  // Carrega Pousadas Cadastradas e Aprovadas via Supabase Auth Client
  async function loadInnsFromSupabase() {
    state.isLoading = true;
    var client = await waitForAdminClient(15000);

    /* Correção 11/12/2026 (print 8): a tela mentia "Nenhuma pousada
       encontrada" quando a leitura falhava — o erro era engolido em
       silêncio (só console.warn) e o estado vazio aparecia no lugar.
       O banco está certo: como admin (rotalatina86) a mesma consulta
       retorna as 6 pousadas. Agora a falha aparece na tela, com o
       motivo e um botão para tentar de novo, em vez do vazio. */
    var innsFound = [];
    var innsError = null;
    if (!client) {
      innsError = 'Cliente Supabase indisponível (sessão não iniciada).';
    } else {
      try {
        var res = await client
          .from('app_bdc2027_owner_registrations')
          .select('*')
          .eq('establishment_type', 'pousada')
          .order('created_at', { ascending: false });

        if (res.error) {
          innsError = (res.error && res.error.message) || 'Falha ao carregar pousadas.';
        } else if (Array.isArray(res.data)) {
          innsFound = res.data;
        }
      } catch (err) {
        innsError = (err && err.message) || 'Falha ao carregar pousadas.';
        console.warn('Erro ao carregar pousadas via Supabase:', err);
      }
    }

    // Fase 3c (10/12/2026): sem fallback fixo. Se não houver pousada
    // cadastrada, a Central mostra o estado vazio honesto — nunca uma
    // pousada inventada. O princípio é o mesmo do site: só aparece na
    // tela o que realmente existe no backend.
    state.inns = innsFound;
    state.innsError = innsError;
    state.isLoading = false;
    renderInnsCentral();
    populateAllocationInnsSelect();

    // Fase 3c: o inventário (quartos e unidades) vem do catálogo
    // (app_bdc2027_rooms + app_bdc2027_room_units), não do snapshot do
    // cadastro. Um quarto apagado do catálogo some da Central.
    await loadCatalogInventory(client);
    renderInnsCentral();
    renderGuestsList();
    renderAllocationsTable();
    updateCompatibleUnitsSelect();
  }

  // Fase 3c (10/12/2026): inventário do catálogo, por pousada (inn_id)
  // e por quarto (room_id). Quartos inativos ou placeholder não entram.
  async function loadCatalogInventory(client) {
    state.catalogRooms = {};
    state.catalogUnits = {};
    if (!client) return;
    try {
      var resRooms = await client.from('app_bdc2027_rooms')
        .select('id, inn_id, name, commercial_capacity, physical_capacity, bathroom_type, is_active, is_placeholder')
        .order('name');
      var resUnits = await client.from('app_bdc2027_room_units')
        .select('id, room_id, label, code, status, commercial_capacity')
        .order('label');
      if (resRooms.error || resUnits.error) throw (resRooms.error || resUnits.error);
      (Array.isArray(resRooms.data) ? resRooms.data : []).forEach(function (rm) {
        if (rm.is_active === false || rm.is_placeholder === true) return;
        (state.catalogRooms[rm.inn_id] = state.catalogRooms[rm.inn_id] || []).push(rm);
      });
      (Array.isArray(resUnits.data) ? resUnits.data : []).forEach(function (u) {
        (state.catalogUnits[u.room_id] = state.catalogUnits[u.room_id] || []).push(u);
      });
    } catch (err) {
      console.warn('Inventário do catálogo indisponível, usando o cadastro:', err);
      state.catalogRooms = {};
      state.catalogUnits = {};
    }
  }

  // Carrega Dados de Alocação Reais do Supabase (Etapa 6 - Sem Dados Fictícios)
  async function loadAllocationDataFromSupabase() {
    var client = global.AdminAuth && typeof global.AdminAuth.getClient === 'function' ? global.AdminAuth.getClient() : null;
    if (!client) {
      state.guests = [];
      state.allocations = [];
      state.auditLogs = [];
      state.unpaidPendingCount = 0;
      renderGuestsList();
      renderAllocationsTable();
      renderAuditLogs();
      return;
    }

    try {
      // 1. Participantes reais com vaga de hospedagem pendente
      var resPending = await client
        .from('app_bdc2027_lodging_reservations')
        .select('id, order_id, inn_id, room_id, unit_id, booking_mode, seats, occupancy, sharing_mode, status, guests, unit_assignment_pending, unit_label')
        .eq('unit_assignment_pending', true);

      if (!resPending.error && Array.isArray(resPending.data) && resPending.data.length > 0) {
        state.guests = resPending.data.map(function (r) {
          var guestList = Array.isArray(r.guests) ? r.guests : [];
          var guestInfo = guestList[0] || {};
          var names = guestList.map(function (g) {
            return g && (g.name || g.full_name);
          }).filter(Boolean);
          return {
            id: r.id,
            reservationId: r.id,
            name: names[0] || 'Hóspede',
            names: names,
            email: guestInfo.email || '—',
            modalidade: isPrivateBookingMode(r.booking_mode) ? 'Privativo' : 'Coletivo',
            bookingMode: r.booking_mode,
            sharingMode: r.sharing_mode || null,
            seats: r.seats || r.occupancy || 1,
            innId: r.inn_id,
            roomId: r.room_id,
            unitId: r.unit_id || null,
            orderId: r.order_id
          };
        });
      } else {
        state.guests = [];
      }

      // 2. Alocações ativas reais persistidas no Supabase
      var resActive = await client
        .from('app_bdc2027_lodging_reservations')
        .select('id, order_id, inn_id, room_id, unit_id, booking_mode, seats, occupancy, sharing_mode, guests, unit_label, updated_at')
        .eq('unit_assignment_pending', false)
        .not('unit_id', 'is', null);

      if (!resActive.error && Array.isArray(resActive.data) && resActive.data.length > 0) {
        state.allocations = resActive.data.map(function (r) {
          var guestList = Array.isArray(r.guests) ? r.guests : [];
          var guestInfo = guestList[0] || {};
          var names = guestList.map(function (g) {
            return g && (g.name || g.full_name);
          }).filter(Boolean);
          // A reserva guarda o ID da pousada no catálogo (app_bdc2027_inns);
          // o cadastro tem esse ID em inn_id. Comparar só com o ID do
          // cadastro (i.id) nunca achava a pousada e mostrava só "Pousada".
          var inn = state.inns.find(function (i) { return String(i.inn_id) === String(r.inn_id) || String(i.id) === String(r.inn_id); });
          return {
            id: r.id,
            reservationId: r.id,
            orderId: r.order_id,
            guestId: r.id,
            guestName: names[0] || 'Hóspede',
            names: names,
            guestEmail: guestInfo.email || '—',
            innId: r.inn_id,
            innName: inn ? (inn.display_name || inn.name) : 'Pousada',
            roomId: r.room_id,
            unitId: r.unit_id,
            unitName: r.unit_label || 'Quarto',
            bookingMode: r.booking_mode,
            sharingMode: r.sharing_mode || null,
            seats: r.seats || r.occupancy || 1,
            allocatedAt: r.updated_at || new Date().toISOString()
          };
        });
      } else {
        state.allocations = [];
      }

      // Furo 1: só pedidos pagos viram hóspedes ou alocações. A reserva é
      // criada no Prosseguir, antes do pagamento; sem checar o pedido, a
      // central mostrava como hóspede quem nunca pagou (ex.: testes com o
      // gateway desligado) e permitia alocar quarto para ele.
      var allOrderIds = [];
      state.guests.forEach(function (g) { if (g.orderId && allOrderIds.indexOf(g.orderId) === -1) allOrderIds.push(g.orderId); });
      state.allocations.forEach(function (a) { if (a.orderId && allOrderIds.indexOf(a.orderId) === -1) allOrderIds.push(a.orderId); });
      var orderStatusById = null;
      if (allOrderIds.length) {
        var resOrders = await client.from('app_bdc2027_orders').select('id, status').in('id', allOrderIds);
        if (!resOrders.error && Array.isArray(resOrders.data)) {
          orderStatusById = {};
          resOrders.data.forEach(function (o) { orderStatusById[o.id] = o.status; });
        }
      }
      if (orderStatusById) {
        var isPaidOrder = function (st) { return st === 'confirmed' || st === 'partially_paid'; };
        var unpaidCount = 0;
        state.guests = state.guests.filter(function (g) {
          var st = orderStatusById[g.orderId];
          if (st && !isPaidOrder(st)) { unpaidCount++; return false; }
          g.orderStatus = st || null;
          return true;
        });
        state.unpaidPendingCount = unpaidCount;
        state.allocations = state.allocations.filter(function (a) {
          var st = orderStatusById[a.orderId];
          if (st && !isPaidOrder(st)) return false;
          a.orderStatus = st || null;
          return true;
        });
      } else {
        // Se a consulta de pedidos falhar, não esconde ninguém: mantém o
        // comportamento antigo em vez de deixar a central vazia por erro.
        state.unpaidPendingCount = 0;
      }

      // Decisão 22 (10/12/2026): na hora de alocar, o Max precisa ver a
      // preferência da pessoa (feminino/masculino/misto) e quem já está
      // naquele quarto (nomes + preferências). As preferências vivem em
      // app_bdc2027_lodging_preferences (desired_sharing_mode) — a
      // Central não carregava. Carrega para os pendentes e os alocados.
      try {
        var allResIds = [];
        state.guests.forEach(function (g) { if (g.reservationId && allResIds.indexOf(g.reservationId) === -1) allResIds.push(g.reservationId); });
        state.allocations.forEach(function (a) { if (a.reservationId && allResIds.indexOf(a.reservationId) === -1) allResIds.push(a.reservationId); });
        if (allResIds.length) {
          var resPrefs = await client
            .from('app_bdc2027_lodging_preferences')
            .select('reservation_id, participant_id, desired_sharing_mode, share_preference, partner_with')
            .in('reservation_id', allResIds);
          if (!resPrefs.error && Array.isArray(resPrefs.data)) {
            var prefByRes = {};
            resPrefs.data.forEach(function (p) {
              var mode = String(p.desired_sharing_mode || '').toLowerCase();
              if (mode !== 'female' && mode !== 'male' && mode !== 'mixed') return;
              (prefByRes[p.reservation_id] = prefByRes[p.reservation_id] || {})[mode] = true;
            });
            var prefOf = function (resId) {
              var modes = Object.keys(prefByRes[resId] || {});
              if (modes.length === 1) return modes[0];
              if (modes.length > 1) return 'mixed';
              return null;
            };
            state.guests.forEach(function (g) { g.preference = prefOf(g.reservationId); });
            state.allocations.forEach(function (a) { a.preference = prefOf(a.reservationId); });
          }
        }
      } catch (err) {
        console.warn('Preferências de compartilhamento indisponíveis:', err);
      }

      // Micro 3/7: card e selecionado mostram pousada comprada, tipo
      // de quarto e TODOS os nomes. Nomes completam com os
      // participantes do pedido; pousada/tipo vem do catalogo.
      try {
        var enrichItems = state.guests.concat(state.allocations);
        var orderIds2 = [];
        var innIds = [];
        var roomIds = [];
        enrichItems.forEach(function (it) {
          if (it.orderId && orderIds2.indexOf(it.orderId) === -1) orderIds2.push(it.orderId);
          if (it.innId && innIds.indexOf(it.innId) === -1) innIds.push(it.innId);
          if (it.roomId && roomIds.indexOf(it.roomId) === -1) roomIds.push(it.roomId);
        });
        var partsByOrder = {};
        if (orderIds2.length) {
          var resParts = await client.from('app_bdc2027_participants')
            .select('order_id, full_name, email').in('order_id', orderIds2);
          if (!resParts.error && Array.isArray(resParts.data)) {
            resParts.data.forEach(function (pt) {
              (partsByOrder[pt.order_id] = partsByOrder[pt.order_id] || []).push(pt);
            });
          }
        }
        var innNameById = {};
        if (innIds.length) {
          var resInns = await client.from('app_bdc2027_inns')
            .select('id, name').in('id', innIds);
          if (!resInns.error && Array.isArray(resInns.data)) {
            resInns.data.forEach(function (i) { innNameById[i.id] = i.name; });
          }
        }
        var roomNameById = {};
        if (roomIds.length) {
          var resRooms = await client.from('app_bdc2027_rooms')
            .select('id, name').in('id', roomIds);
          if (!resRooms.error && Array.isArray(resRooms.data)) {
            resRooms.data.forEach(function (rm) { roomNameById[rm.id] = rm.name; });
          }
        }
        enrichItems.forEach(function (it) {
          var seen = {};
          var names = [];
          guestNamesOf(it).concat((partsByOrder[it.orderId] || []).map(function (pt) {
            return pt.full_name;
          })).forEach(function (n) {
            var key = String(n || '').trim().toLowerCase();
            if (key && !seen[key]) { seen[key] = true; names.push(String(n).trim()); }
          });
          if (names.length) {
            it.names = names;
            it.name = names[0];
            it.guestName = names[0];
          }
          var parts = partsByOrder[it.orderId] || [];
          if ((!it.email || it.email === '—') && parts.length && parts[0].email) it.email = parts[0].email;
          if ((!it.guestEmail || it.guestEmail === '—') && parts.length && parts[0].email) it.guestEmail = parts[0].email;
          var reg = state.inns.find(function (i) {
            return String(i.inn_id) === String(it.innId) || String(i.id) === String(it.innId);
          });
          it.innRegistrationId = reg ? reg.id : null;
          it.innName = (reg && (reg.display_name || reg.name)) || innNameById[it.innId] || it.innName || 'Pousada';
          it.roomName = roomNameById[it.roomId] || null;
        });
      } catch (err) {
        console.warn('Nomes/pousada da alocação indisponíveis:', err);
      }

      // 3. Histórico append-only de auditoria real
      var resHistory = await client
        .from('app_bdc2027_reservation_history')
        .select('*')
        .order('created_at', { ascending: false });

      if (!resHistory.error && Array.isArray(resHistory.data) && resHistory.data.length > 0) {
        state.auditLogs = resHistory.data.map(function (h) {
          var details = h.details || {};
          if (typeof details === 'string') {
            try { details = JSON.parse(details); } catch (e) { details = {}; }
          }
          return {
            id: h.id,
            guestName: details.guest_name || 'Hóspede',
            action: h.action || 'Movimentação de Quarto',
            from: details.from_unit || h.from_status || '—',
            to: details.to_unit || h.to_status || '—',
            performedBy: h.actor_label || 'Administrador',
            timestamp: h.created_at
          };
        });
      } else {
        state.auditLogs = [];
      }
    } catch (err) {
      console.warn('Erro ao carregar dados de alocação do Supabase:', err);
      state.guests = [];
      state.allocations = [];
      state.auditLogs = [];
      state.unpaidPendingCount = 0;
    }

    renderGuestsList();
    renderAllocationsTable();
    renderAuditLogs();
    updateCompatibleUnitsSelect();
  }

  // Renderiza a Lista de Pousadas na Central (Etapa 5)
  function renderInnsCentral() {
    var gridEl = document.getElementById('lodging-inns-grid');
    var emptyEl = document.getElementById('lodging-inns-empty');
    if (!gridEl || !emptyEl) return;

    /* Erro de leitura (11/12/2026): mostra o motivo e o botão de
       tentar de novo — nunca o "Nenhuma pousada encontrada" no lugar
       de uma falha. O conteúdo do estado vazio é reescrito aqui nos
       dois casos, porque o innerHTML é trocado pelo erro. */
    if (state.innsError) {
      gridEl.hidden = true;
      emptyEl.hidden = false;
      emptyEl.innerHTML =
        '<div class="gp-empty-icon" aria-hidden="true">⚠️</div>' +
        '<h3>Não foi possível carregar as pousadas</h3>' +
        '<p>' + escapeHtml(state.innsError) + '</p>' +
        '<button type="button" class="btn btn--secondary btn--sm" id="btn-retry-load-inns">Tentar novamente</button>';
      var retryBtn = document.getElementById('btn-retry-load-inns');
      if (retryBtn) {
        retryBtn.addEventListener('click', function () { loadInnsFromSupabase(); });
      }
      return;
    }

    if (!state.inns.length) {
      gridEl.hidden = true;
      emptyEl.hidden = false;
      emptyEl.innerHTML =
        '<div class="gp-empty-icon" aria-hidden="true">🏨</div>' +
        '<h3>Nenhuma pousada encontrada</h3>' +
        '<p>Não há pousadas cadastradas no evento no momento.</p>';
      return;
    }

    gridEl.hidden = false;
    emptyEl.hidden = true;

    gridEl.innerHTML = state.inns.map(function (inn) {
      var op = inn.operational_details || {};
      if (typeof op === 'string') {
        try { op = JSON.parse(op); } catch (e) { op = {}; }
      }

      var photos = Array.isArray(inn.photos) ? inn.photos : [];
      var coverPhoto = photos.length > 0 ? resolvePhotoUrl(photos[0]) : 'https://rotalatina.com.br/img-videos/logos/logo-rota-latina-emblema.png';

      // Fase 3c (10/12/2026): unidades e capacidade vêm do catálogo
      // (quartos e unidades físicas reais). Se o catálogo não carregou,
      // usa o cadastro como reserva — nunca dados inventados.
      var catalogRooms = (state.catalogRooms && state.catalogRooms[inn.inn_id]) || null;
      var totalUnits = 0;
      var totalCapacity = 0;
      if (catalogRooms && catalogRooms.length) {
        catalogRooms.forEach(function (rm) {
          var units = (state.catalogUnits && state.catalogUnits[rm.id]) || [];
          totalUnits += units.length;
          units.forEach(function (u) {
            totalCapacity += parseInt(u.commercial_capacity || rm.commercial_capacity || 2, 10);
          });
        });
      } else {
        var rooms = Array.isArray(op.rooms) ? op.rooms : [];
        rooms.forEach(function (r) {
          var cap = parseInt(r.commercial_capacity || r.capacity || 2, 10);
          var uCount = Array.isArray(r.physical_units) && r.physical_units.length > 0 ? r.physical_units.length : parseInt(r.units_count || 1, 10);
          totalUnits += uCount;
          totalCapacity += (cap * uCount);
        });
      }

      var statusLabels = {
        approved: { label: 'Aprovada', cls: 'gp-status--approved' },
        submitted: { label: 'Aguardando Análise', cls: 'gp-status--submitted' },
        in_review: { label: 'Em Análise', cls: 'gp-status--review' },
        awaiting_corrections: { label: 'Correções Solicitadas', cls: 'gp-status--corrections' }
      };
      var rawSt = String(inn.status || 'submitted').toLowerCase();
      var stInfo = statusLabels[rawSt] || { label: statusText(inn.status || 'pending'), cls: 'gp-status--pending' };

      var systemLabels = {
        hibrido: 'Híbrido',
        coletivo: 'Coletivo',
        privativo: 'Privativo'
      };
      var rawSys = op.hospitality_system || 'hibrido';
      var sysLabel = systemLabels[rawSys] || rawSys;

      var innName = inn.display_name || inn.name || 'Pousada';
      var innLocation = (inn.address ? inn.address + ' — ' : '') + (inn.city || 'Angra dos Reis');
      return (
        '<article class="lodging-inn-card" data-inn-id="' + escapeHtml(inn.id) + '">' +
          '<div class="lodging-inn-cover">' +
            '<img src="' + escapeHtml(coverPhoto) + '" alt="' + escapeHtml(innName) + '" loading="lazy">' +
          '</div>' +
          '<div class="lodging-inn-body">' +
            '<div class="lodging-inn-heading">' +
              '<div class="lodging-inn-heading-main">' +
                '<span class="lodging-inn-category">Pousada</span>' +
                '<h3 class="lodging-inn-title">' + escapeHtml(innName) + '</h3>' +
              '</div>' +
              '<span class="lodging-inn-status gp-status-pill ' + stInfo.cls + '">' + escapeHtml(stInfo.label) + '</span>' +
            '</div>' +
            '<p class="lodging-inn-location">' + escapeHtml(innLocation) + '</p>' +
            '<dl class="lodging-inn-metrics">' +
              '<div class="lodging-metric-item">' +
                '<dt>Modalidade</dt>' +
                '<dd>' + escapeHtml(sysLabel) + '</dd>' +
              '</div>' +
              '<div class="lodging-metric-item">' +
                '<dt>' + (totalUnits === 1 ? 'Quarto' : 'Quartos') + '</dt>' +
                '<dd>' + totalUnits + '</dd>' +
              '</div>' +
              '<div class="lodging-metric-item">' +
                '<dt>Hóspedes</dt>' +
                '<dd>' + totalCapacity + '</dd>' +
              '</div>' +
            '</dl>' +
            '<div class="lodging-inn-footer">' +
              '<button type="button" class="btn btn--primary btn--block" data-action="view-inn-details" data-id="' + escapeHtml(inn.id) + '">' +
                'Ver detalhes e ocupação' +
              '</button>' +
            '</div>' +
          '</div>' +
        '</article>'
      );
    }).join('');

    // Binda clique nos botões de detalhes
    gridEl.querySelectorAll('[data-action="view-inn-details"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var innId = btn.getAttribute('data-id');
        openInnDetailView(innId);
      });
    });
  }

  // Abre visualização detalhada da pousada
  function openInnDetailView(innId) {
    var inn = state.inns.find(function (i) { return String(i.id) === String(innId); });
    if (!inn) return;
    state.selectedInn = inn;
    // Trocar de pousada limpa a ficha de quarto compartilhado anterior.
    var rsDetailEl = document.getElementById('room-share-detail');
    if (rsDetailEl) rsDetailEl.innerHTML = '';

    var detailEl = document.getElementById('lodging-inn-detail-view');
    var listEl = document.getElementById('lodging-panel-inns');
    if (!detailEl || !listEl) return;

    listEl.hidden = true;
    detailEl.hidden = false;

    var op = inn.operational_details || {};
    if (typeof op === 'string') {
      try { op = JSON.parse(op); } catch (e) { op = {}; }
    }

    var titleEl = document.getElementById('inn-detail-title');
    var statusEl = document.getElementById('inn-detail-status');
    var locEl = document.getElementById('inn-detail-location');
    var cnpjEl = document.getElementById('inn-detail-cnpj');
    var cadasturEl = document.getElementById('inn-detail-cadastur');
    var checkinEl = document.getElementById('inn-detail-checkin');
    var checkoutEl = document.getElementById('inn-detail-checkout');
    var collectiveEl = document.getElementById('inn-detail-collective');
    var privateTiersEl = document.getElementById('inn-detail-private-tiers');
    var unitsGridEl = document.getElementById('inn-detail-units-grid');

    if (titleEl) titleEl.textContent = inn.display_name || inn.name || 'Pousada';
    if (statusEl) {
      statusEl.textContent = inn.status === 'approved' ? 'Aprovada' : 'Aguardando análise';
      statusEl.className = 'gp-status-pill ' + (inn.status === 'approved' ? 'gp-status--approved' : 'gp-status--corrections');
    }
    if (locEl) locEl.textContent = (inn.address ? inn.address + ' — ' : '') + (inn.city || 'Angra dos Reis') + (inn.state ? ', ' + inn.state : '');
    if (cnpjEl) cnpjEl.textContent = inn.cnpj || op.cnpj || '—';
    if (cadasturEl) cadasturEl.textContent = inn.cadastur || op.cadastur || '—';
    if (checkinEl) checkinEl.textContent = op.checkin_time || '—';
    if (checkoutEl) checkoutEl.textContent = op.checkout_time || '—';
    if (collectiveEl) collectiveEl.textContent = op.pricing_collective ? 'R$ ' + parseFloat(op.pricing_collective).toFixed(2).replace('.', ',') : '—';

    if (privateTiersEl) {
      var tiers = op.pricing_private_tiers || {};
      privateTiersEl.innerHTML = Object.keys(tiers).sort(function (a, b) { return Number(a) - Number(b); }).map(function (k) {
        return '<span class="lodging-detail-tier">' +
          k + (k === '1' ? ' hóspede' : ' hóspedes') + '<strong>R$ ' + parseFloat(tiers[k]).toFixed(2).replace('.', ',') + '</strong>' +
        '</span>';
      }).join('');
    }

    // Renderiza Unidades Físicas Individuais com identificação única (SEM TERMOS PAI/FILHO).
    // Fase 3c (10/12/2026): as unidades vêm do catálogo
    // (app_bdc2027_rooms + app_bdc2027_room_units), não do snapshot do
    // cadastro. Se o catálogo não carregou, usa o cadastro como reserva.
    if (unitsGridEl) {
      var catalogRooms = (state.catalogRooms && state.catalogRooms[inn.inn_id]) || null;
      var allUnits = [];
      if (catalogRooms && catalogRooms.length) {
        catalogRooms.forEach(function (rm) {
          var units = (state.catalogUnits && state.catalogUnits[rm.id]) || [];
          units.forEach(function (u, uIdx) {
            allUnits.push({
              roomName: rm.name || 'Suite',
              unitId: u.id,
              unitCode: u.code || String(uIdx + 1),
              name: (rm.name || 'Quarto') + ' — ' + (u.label || ('Unidade ' + (uIdx + 1))),
              capacity: u.commercial_capacity || rm.commercial_capacity || 2,
              bathroom: rm.bathroom_type || 'privativo',
              status: u.status || 'active'
            });
          });
        });
      } else {
        var rooms = Array.isArray(op.rooms) ? op.rooms : [];
        rooms.forEach(function (r) {
          var rUnits = Array.isArray(r.physical_units) ? r.physical_units : [];
          rUnits.forEach(function (u, uIdx) {
            allUnits.push({
              roomName: r.name || 'Suite',
              unitId: u.canonical_unit_id || u.unit_id || ('unit_' + (uIdx + 1)),
              unitCode: u.unit_code || String(uIdx + 1),
              name: u.name || (r.name + ' - Quarto ' + (uIdx + 1)),
              capacity: r.commercial_capacity || 2,
              bathroom: r.bathroom_type || 'privativo',
              status: u.status || 'available'
            });
          });
        });
      }

      if (!allUnits.length) {
        unitsGridEl.innerHTML = '<p class="lodging-detail-note">Nenhuma unidade cadastrada.</p>';
      } else {
        unitsGridEl.innerHTML = allUnits.map(function (u) {
          // Checa se há alocação ativa nesta unidade
          var allocsForUnit = state.allocations.filter(function (a) { return String(a.unitId) === String(u.unitId); });
          var isOccupied = allocsForUnit.length >= u.capacity;
          var statusPill = u.status === 'maintenance'
            ? '<span class="gp-status-pill gp-status--corrections">Em manutenção</span>'
            : isOccupied
            ? '<span class="gp-status-pill gp-status--rejected">Ocupado (' + allocsForUnit.length + '/' + u.capacity + ')</span>'
            : '<span class="gp-status-pill gp-status--approved">Disponível (' + allocsForUnit.length + '/' + u.capacity + ')</span>';
          // Quarto compartilhado (§6.6): unidade privativa ocupada pode ter
          // acompanhantes vinculados por outros pedidos — a ficha mostra
          // todos os ocupantes, não só os do pedido da compradora.
          var privateAllocs = allocsForUnit.filter(function (a) { return isPrivateBookingMode(a.bookingMode); });
          var roomShareBtn = privateAllocs.length && privateAllocs[0].orderId
            ? '<div class="lodging-unit-action"><button type="button" class="btn btn--secondary btn--sm" data-action="room-share" data-order-id="' + escHtml(privateAllocs[0].orderId) + '">Ver ocupantes do quarto</button></div>'
            : '';

          return (
            '<div class="lodging-unit-card">' +
              '<div class="lodging-unit-header">' +
                '<span class="lodging-unit-title">' + escHtml(u.name) + '</span>' +
              '</div>' +
              '<div class="lodging-unit-specs">' +
                '<span><small>Capacidade</small><strong>' + u.capacity + ' hóspedes</strong></span>' +
                '<span><small>Banheiro</small><strong>' + (u.bathroom === 'shared' ? 'Compartilhado' : 'Privativo') + '</strong></span>' +
              '</div>' +
              '<div class="lodging-unit-status">' +
                statusPill +
              '</div>' +
              roomShareBtn +
            '</div>'
          );
        }).join('');
        unitsGridEl.querySelectorAll('[data-action="room-share"]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            loadRoomShareDetail(btn.getAttribute('data-order-id'), 'room-share-detail');
          });
        });
      }
    }

    // Fase 3b (10/12/2026): reservas e hóspedes desta pousada.
    loadInnDetailReservations(inn);
    // Fase 7 (10/12/2026, Decisões 48–52): seção Quartos com o poder
    // de apagar/realocar. As contagens de reservas chegam quando
    // loadInnDetailReservations terminar e re-renderizar a seção.
    renderInnDetailRooms(inn);
  }

  // Fase 3b (10/12/2026): preenche "Reservas e Hóspedes Associados" no
  // detalhe da pousada com as reservas confirmed/checked_in dela (só
  // aparece quem pagou). Sem o gateway, mostra o estado vazio honesto.
  async function loadInnDetailReservations(inn) {
    var container = document.getElementById('inn-detail-reservations');
    if (!container) return;
    var heading = '<div class="lodging-detail-section-head"><h4>Reservas</h4></div>';
    var emptyHtml = heading + '<div class="gp-empty-state lodging-detail-empty"><h4>Nenhuma reserva nesta pousada</h4></div>';
    if (!inn || !inn.inn_id) {
      container.innerHTML = emptyHtml;
      return;
    }
    var client = global.AdminAuth && typeof global.AdminAuth.getClient === 'function' ? global.AdminAuth.getClient() : null;
    if (!client) {
      container.innerHTML = emptyHtml;
      return;
    }
    container.innerHTML = heading + '<p class="lodging-detail-note">Carregando reservas…</p>';
    try {
      var resRes = await client.from('app_bdc2027_lodging_reservations')
        .select('id, order_id, room_id, unit_id, unit_label, booking_mode, status, seats, check_in_date, check_out_date')
        .eq('inn_id', inn.inn_id)
        .in('status', ['confirmed', 'checked_in'])
        .order('check_in_date', { ascending: true });
      if (resRes.error) throw resRes.error;
      var reservations = Array.isArray(resRes.data) ? resRes.data : [];
      // Fase 7 (10/12/2026, Decisões 48–52): as reservas da pousada
      // ficam no estado para a seção Quartos contar por quarto e para
      // o modal de apagar/realocar listar as reservas do quarto errado.
      state.innDetailReservations = reservations;
      state.innDetailOrders = {};
      if (!reservations.length) {
        container.innerHTML = emptyHtml;
        renderInnDetailRooms(inn);
        return;
      }
      var orderIds = [];
      var roomIds = [];
      reservations.forEach(function (r) {
        if (r.order_id && orderIds.indexOf(r.order_id) === -1) orderIds.push(r.order_id);
        if (r.room_id && roomIds.indexOf(r.room_id) === -1) roomIds.push(r.room_id);
      });
      var resOrders = await client.from('app_bdc2027_orders').select('id, code, buyer_name, buyer_email, status').in('id', orderIds);
      var resParts = await client.from('app_bdc2027_participants').select('order_id, full_name, email').in('order_id', orderIds);
      var resRooms = roomIds.length
        ? await client.from('app_bdc2027_rooms').select('id, name').in('id', roomIds)
        : { data: [] };
      var orderById = {};
      (Array.isArray(resOrders.data) ? resOrders.data : []).forEach(function (o) { orderById[o.id] = o; });
      state.innDetailOrders = orderById;
      var roomById = {};
      (Array.isArray(resRooms.data) ? resRooms.data : []).forEach(function (rm) { roomById[rm.id] = rm.name; });
      var partsByOrder = {};
      (Array.isArray(resParts.data) ? resParts.data : []).forEach(function (p) {
        (partsByOrder[p.order_id] = partsByOrder[p.order_id] || []).push(p);
      });
      var rows = reservations.map(function (r) {
        var o = orderById[r.order_id] || {};
        var parts = partsByOrder[r.order_id] || [];
        var fmt = function (v) {
          if (!v) return '—';
          // Data só com dia (YYYY-MM-DD) não pode passar por new Date():
          // meia-noite UTC vira o dia anterior em America/Sao_Paulo
          // (check-in 2027-05-14 aparecia 13/05). Exibir como está.
          var dayOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v).trim());
          if (dayOnly) return dayOnly[3] + '/' + dayOnly[2] + '/' + dayOnly[1];
          var d = new Date(v);
          return isNaN(d.getTime()) ? String(v) : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
        };
        var mode = String(r.booking_mode || '').toLowerCase();
        var modeLabel = mode === 'private' || mode === 'privativo' ? 'Privativo' : (mode === 'shared' || mode === 'coletivo' ? 'Coletivo' : (r.booking_mode || '—'));
        return '<tr>' +
          '<td><strong class="customer-name">' + escHtml(o.buyer_name || '—') + '</strong><br><span class="customer-row-meta">' + escHtml(o.buyer_email || '—') + '</span></td>' +
          '<td class="lodging-detail-nowrap">' + escHtml(o.code || '—') + '</td>' +
          '<td>' + escHtml(roomById[r.room_id] || '—') + (r.unit_label ? ' • ' + escHtml(r.unit_label) : '') + '</td>' +
          '<td>' + fmt(r.check_in_date) + ' → ' + fmt(r.check_out_date) + '</td>' +
          '<td>' + escHtml(modeLabel) + '</td>' +
          '<td><span class="gp-status-pill ' + (r.status === 'checked_in' ? 'gp-status--review' : 'gp-status--approved') + '">' + (r.status === 'checked_in' ? 'Check-in feito' : 'Confirmada') + '</span></td>' +
          '<td>' + (parts.length ? parts.map(function (p) { return escHtml(p.full_name || '—'); }).join(', ') : '—') + '</td>' +
          '<td><button type="button" class="btn btn--secondary btn--sm" data-action="inn-res-sold-detail" data-reservation-id="' + escHtml(r.id) + '">Ver ficha</button></td>' +
        '</tr>';
      }).join('');
      container.innerHTML = heading +
        '<div class="allocations-table-wrap"><table class="allocations-table"><thead><tr><th>Comprador</th><th>Pedido</th><th>Quarto</th><th>Datas</th><th>Modo</th><th>Status</th><th>Ocupantes</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>';
      // Fase 7: agora que as reservas carregaram, a seção Quartos
      // conta as reservas por quarto.
      renderInnDetailRooms(inn);
      container.querySelectorAll('[data-action="inn-res-sold-detail"]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          openSoldSubtab(btn.getAttribute('data-reservation-id'));
        });
      });
    } catch (err) {
      console.warn('Reservas da pousada indisponíveis:', err);
      container.innerHTML = heading + '<p class="lodging-detail-note is-error">Não foi possível carregar as reservas.</p>';
      renderInnDetailRooms(inn);
    }
  }

  // Fase 7 (10/12/2026, Decisões 48–52): linha de cada tipo de quarto
  // no detalhe da pousada, com o poder de apagar (só do Max) e
  // realocar as pessoas para o quarto novo criado pelo dono.
  function renderInnDetailRooms(inn) {
    var container = document.getElementById('inn-detail-rooms');
    if (!container) return;
    var catalogRooms = (state.catalogRooms && state.catalogRooms[inn.inn_id]) || [];
    var reservations = Array.isArray(state.innDetailReservations) ? state.innDetailReservations : [];
    var heading = '<div class="lodging-detail-section-head"><h4>Quartos</h4></div>';
    if (!catalogRooms.length) {
      container.innerHTML = heading + '<p class="lodging-detail-note">Nenhum quarto cadastrado.</p>';
      return;
    }
    var rows = catalogRooms.map(function (rm) {
      var units = (state.catalogUnits && state.catalogUnits[rm.id]) || [];
      var roomRes = reservations.filter(function (r) { return String(r.room_id) === String(rm.id); });
      var cap = rm.commercial_capacity || rm.physical_capacity || 0;
      var action = roomRes.length
        ? '<button type="button" class="btn btn--danger btn--sm" data-action="delete-room" data-room-id="' + escHtml(rm.id) + '" data-room-name="' + escHtml(rm.name || 'Quarto') + '">Apagar e realocar (' + roomRes.length + ' reserva' + (roomRes.length > 1 ? 's' : '') + ')</button>'
        : '<button type="button" class="btn btn--danger btn--sm" data-action="delete-room" data-room-id="' + escHtml(rm.id) + '" data-room-name="' + escHtml(rm.name || 'Quarto') + '">Apagar quarto</button>';
      return '<tr>' +
        '<td><strong>' + escHtml(rm.name || 'Quarto') + '</strong><br><span class="customer-row-meta">' + (rm.bathroom_type === 'shared' ? 'Banheiro compartilhado' : 'Banheiro privativo') + '</span></td>' +
        '<td>' + (cap || '—') + ' hóspedes</td>' +
        '<td>' + units.length + ' unidade' + (units.length === 1 ? '' : 's') + '</td>' +
        '<td>' + (roomRes.length ? roomRes.length + ' reserva' + (roomRes.length > 1 ? 's' : '') + ' ativa' + (roomRes.length > 1 ? 's' : '') : 'Sem reservas') + '</td>' +
        '<td>' + action + '</td>' +
      '</tr>';
    }).join('');
    container.innerHTML = heading +
      '' +
      '<div class="allocations-table-wrap"><table class="allocations-table"><thead><tr><th>Quarto</th><th>Capacidade</th><th>Unidades</th><th>Reservas</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div id="inn-detail-room-action"></div>';
    container.querySelectorAll('[data-action="delete-room"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openDeleteRoomModal(btn.getAttribute('data-room-id'), btn.getAttribute('data-room-name'));
      });
    });
  }

  // Decisões 48–52: apagar um quarto criado por engano e realocar as
  // pessoas. A realocação usa a MESMA RPC da troca de pousada
  // (Decisão 50): pedido → decisão → execução, com a mesma regra de
  // diferença de preço (Decisão 51 = Decisão 36) e o mesmo travamento
  // da confirmação do cliente (Decisão 39, fluxo pendente de desenho
  // — a execução continua bloqueada no painel). O modal abre e aprova
  // as solicitações; o quarto só pode ser apagado depois que as
  // trocas forem executadas e não houver mais reservas nele. Decisão
  // 52: sem quarto novo criado pelo dono, a ação fica bloqueada.
  async function openDeleteRoomModal(roomId, roomName) {
    var box = document.getElementById('inn-detail-room-action');
    if (!box) return;
    var inn = state.selectedInn;
    if (!inn) return;
    var catalogRooms = (state.catalogRooms && state.catalogRooms[inn.inn_id]) || [];
    var reservations = (Array.isArray(state.innDetailReservations) ? state.innDetailReservations : [])
      .filter(function (r) { return String(r.room_id) === String(roomId); });
    var orders = state.innDetailOrders || {};
    var targetRooms = catalogRooms.filter(function (rm) {
      return String(rm.id) !== String(roomId) && rm.is_active !== false;
    });

    // Sem reservas: apagar direto, com motivo.
    if (!reservations.length) {
      box.innerHTML =
        '<div class="allocation-box lodging-detail-action-box is-danger">' +
          '<h4 class="lodging-detail-action-title">Apagar o quarto "' + escHtml(roomName || 'Quarto') + '"?</h4>' +
          '<p class="lodging-detail-action-note">Sem reservas. Não dá para desfazer.</p>' +
          '<label class="lodging-detail-field">Motivo (obrigatório, mínimo 5 caracteres)<br><input id="inn-room-delete-reason" type="text" placeholder="Ex.: quarto criado por engano pelo dono"></label>' +
          '<p class="lodging-detail-error" id="inn-room-action-error" role="alert"></p>' +
          '<div class="lodging-detail-actions">' +
            '<button type="button" class="btn btn--danger btn--sm" id="inn-room-action-confirm">Apagar quarto</button>' +
            '<button type="button" class="btn btn--secondary btn--sm" id="inn-room-action-cancel">Cancelar</button>' +
          '</div>' +
        '</div>';
      enhanceSelects(document); document.getElementById('inn-room-action-cancel').addEventListener('click', function () { box.innerHTML = ''; });
      document.getElementById('inn-room-action-confirm').addEventListener('click', async function () {
        var reason = (document.getElementById('inn-room-delete-reason') || {}).value || '';
        var errEl = document.getElementById('inn-room-action-error');
        if (reason.trim().length < 5) { if (errEl) errEl.textContent = 'Informe o motivo (mínimo 5 caracteres).'; return; }
        var client = getAdminClient();
        if (!client) { if (errEl) errEl.textContent = 'Cliente do painel indisponível.'; return; }
        try {
          var res = await client.rpc('bdc2027_admin_delete_room', { p_room_id: roomId, p_reason: reason.trim() });
          if (res && res.error) throw new Error(res.error.message || 'Não foi possível apagar o quarto.');
          adminToast('Quarto "' + (roomName || '') + '" apagado.', 'success');
          box.innerHTML = '';
          openInnDetailView(inn.id);
        } catch (err) {
          console.warn('Apagar quarto falhou:', err);
          if (errEl) errEl.textContent = err.message || 'Não foi possível apagar o quarto.';
        }
      });
      return;
    }

    // Com reservas: precisa do quarto novo (Decisão 52).
    var resListHtml = reservations.map(function (r, idx) {
      var o = orders[r.order_id] || {};
      var mode = String(r.booking_mode || '').toLowerCase();
      var modeLabel = mode === 'private' ? 'Privativo' : (mode === 'shared' ? 'Coletivo' : (r.booking_mode || '—'));
      return '<tr><td><strong>' + escHtml(o.buyer_name || '—') + '</strong><br><span class="customer-row-meta">' + escHtml(o.code || '') + '</span></td>' +
        '<td>' + escHtml(modeLabel) + '</td><td>' + (r.seats != null ? Number(r.seats) : '—') + ' hósp.</td>' +
        '<td><select data-res-unit="' + idx + '"><option value="">Escolha o quarto novo primeiro</option></select></td></tr>';
    }).join('');

    box.innerHTML =
      '<div class="allocation-box lodging-detail-action-box is-danger">' +
        '<h4 class="lodging-detail-action-title">Apagar e realocar — "' + escHtml(roomName || 'Quarto') + '"</h4>' +
        '<p class="lodging-detail-action-note">' + reservations.length + ' reserva' + (reservations.length > 1 ? 's ativas' : ' ativa') + '. O quarto sai depois da realocação.</p>' +
        (targetRooms.length
          ? '<label class="lodging-detail-field">Quarto novo (criado pelo dono)<br><select id="inn-room-delete-target"><option value="">— Escolha o quarto novo —</option>' +
              targetRooms.map(function (rm) { return '<option value="' + escHtml(rm.id) + '">' + escHtml(rm.name || 'Quarto') + '</option>'; }).join('') +
            '</select></label>'
          : '<p class="lodging-detail-action-note is-error">Crie o quarto novo antes de realocar.</p>') +
        '<div class="allocations-table-wrap"><table class="allocations-table"><thead><tr><th>Comprador</th><th>Modo</th><th>Vagas</th><th>Unidade no quarto novo</th></tr></thead><tbody>' + resListHtml + '</tbody></table></div>' +
        '<label class="lodging-detail-field">Liquidação da diferença de preço (se o quarto novo custar diferente)<br><select id="inn-room-delete-settlement"><option value="none">Sem diferença</option><option value="pix">Pix</option><option value="manual">Manual</option></select></label>' +
        '<label class="lodging-detail-field">Detalhe da liquidação (se houver)<br><input id="inn-room-delete-settlement-note" type="text" placeholder="Ex.: cliente pagou R$ 100 de diferença via Pix"></label>' +
        '<label class="lodging-detail-field">Motivo (obrigatório, mínimo 5 caracteres)<br><input id="inn-room-delete-reason" type="text" placeholder="Ex.: quarto criado por engano, o certo é o novo"></label>' +
        '<p class="lodging-detail-error" id="inn-room-action-error" role="alert"></p>' +
        '<div class="lodging-detail-actions">' +
          '<button type="button" class="btn btn--danger btn--sm" id="inn-room-action-confirm"' + (targetRooms.length ? '' : ' disabled') + '>Abrir realocação das ' + reservations.length + ' reserva' + (reservations.length > 1 ? 's' : '') + '</button>' +
          '<button type="button" class="btn btn--secondary btn--sm" id="inn-room-action-cancel">Cancelar</button>' +
        '</div>' +
        '' +
      '</div>';
    enhanceSelects(document); document.getElementById('inn-room-action-cancel').addEventListener('click', function () { box.innerHTML = ''; });
    var targetSelect = document.getElementById('inn-room-delete-target');
    if (targetSelect) {
      enhanceSelects(document); targetSelect.addEventListener('change', async function () {
        var targetRoomId = targetSelect.value;
        var errEl = document.getElementById('inn-room-action-error');
        var unitSelects = box.querySelectorAll('[data-res-unit]');
        unitSelects.forEach(function (sel) { sel.innerHTML = '<option value="">Carregando unidades…</option>'; });
        if (!targetRoomId) {
          unitSelects.forEach(function (sel) { sel.innerHTML = '<option value="">Escolha o quarto novo primeiro</option>'; });
          return;
        }
        var client = getAdminClient();
        if (!client) { if (errEl) errEl.textContent = 'Cliente do painel indisponível.'; return; }
        try {
          var res = await client.rpc('bdc2027_lodging_availability_by_registration', { p_registration_id: inn.id });
          if (res.error) throw res.error;
          var rows = (Array.isArray(res.data) ? res.data : []).filter(function (row) { return String(row.room_id) === String(targetRoomId); });
          unitSelects.forEach(function (sel) {
            var idx = Number(sel.getAttribute('data-res-unit'));
            var r = reservations[idx];
            var isPrivate = String(r.booking_mode || '').toLowerCase() === 'private';
            if (!isPrivate) {
              sel.innerHTML = '<option value="">Sem unidade — a Central aloca</option>' +
                rows.filter(function (row) {
                    /* Vaga fisica da unidade: pendente ja consome a do tipo. */
                    return !row.blocked &&
                      (Number(row.effective_capacity || 0) - Number(row.seats_taken || 0)) >= (r.seats || 1);
                  })
                  .map(function (row) {
                    var free = Math.max(0, Number(row.effective_capacity || 0) - Number(row.seats_taken || 0));
                    return '<option value="' + escHtml(row.unit_id) + '">' + escHtml(row.unit_label || 'Unidade') + ' (' + free + ' vagas livres)</option>';
                  }).join('');
            } else {
              var free = rows.filter(function (row) { return !row.blocked && row.private_available; });
              sel.innerHTML = free.length
                ? free.map(function (row) { return '<option value="' + escHtml(row.unit_id) + '">' + escHtml(row.unit_label || 'Unidade') + '</option>'; }).join('')
                : '<option value="">Sem unidade livre neste quarto</option>';
            }
          });
        } catch (err) {
          console.warn('Disponibilidade do quarto novo indisponível:', err);
          if (errEl) errEl.textContent = 'Não foi possível carregar as unidades do quarto novo.';
          unitSelects.forEach(function (sel) { sel.innerHTML = '<option value="">Não foi possível carregar</option>'; });
        }
      });
    }
    document.getElementById('inn-room-action-confirm').addEventListener('click', async function () {
      var errEl = document.getElementById('inn-room-action-error');
      var targetRoomId = targetSelect ? targetSelect.value : '';
      var reason = (document.getElementById('inn-room-delete-reason') || {}).value || '';
      var settlement = (document.getElementById('inn-room-delete-settlement') || {}).value || 'none';
      var settlementNote = (document.getElementById('inn-room-delete-settlement-note') || {}).value || '';
      if (!targetRoomId) { if (errEl) errEl.textContent = 'Escolha o quarto novo.'; return; }
      if (reason.trim().length < 5) { if (errEl) errEl.textContent = 'Informe o motivo (mínimo 5 caracteres).'; return; }
      var client = getAdminClient();
      if (!client) { if (errEl) errEl.textContent = 'Cliente do painel indisponível.'; return; }
      var unitSelects = box.querySelectorAll('[data-res-unit]');
      var opened = 0;
      var failed = [];
      for (var i = 0; i < reservations.length; i++) {
        var r = reservations[i];
        var unitId = unitSelects[i] ? unitSelects[i].value : '';
        try {
          var req = await client.rpc('bdc2027_admin_request_inn_change', {
            p_reservation_id: r.id, p_target_inn_id: inn.inn_id, p_target_room_id: targetRoomId,
            p_target_unit_id: unitId || null, p_reason: reason.trim(),
            p_settlement_method: settlement, p_settlement_note: settlementNote.trim() || null
          });
          if (req.error) throw new Error(req.error.message || 'Não foi possível abrir a realocação.');
          var exchangeId = (req.data && (req.data.exchange_id || req.data.id)) || null;
          if (!exchangeId) throw new Error('A solicitação não retornou o identificador da troca.');
          var dec = await client.rpc('bdc2027_admin_decide_inn_change', {
            p_exchange_id: exchangeId, p_decision: 'approved', p_notes: 'Realocação do quarto criado por engano (Decisão 33).'
          });
          if (dec.error) throw new Error(dec.error.message || 'Não foi possível aprovar a realocação.');
          opened++;
        } catch (err) {
          failed.push((orders[r.order_id] || {}).code || r.id);
          console.warn('Realocação falhou para a reserva', r.id, err);
        }
      }
      if (failed.length) {
        if (errEl) errEl.textContent = 'Realocação aberta para ' + opened + ' de ' + reservations.length + ' reserva(s). Falhou: ' + failed.join(', ') + '. Tente as que faltam pela aba Hospedagens vendidas.';
        return;
      }
      box.innerHTML =
        '<div class="allocation-box lodging-detail-action-box is-success">' +
          '<h4 class="lodging-detail-action-title">Realocação aberta e aprovada — ' + opened + ' reserva' + (opened > 1 ? 's' : '') + '</h4>' +
          '<p class="lodging-detail-action-note">Acompanhe em Hospedagens vendidas.</p>' +
          '' +
          '<div class="lodging-detail-actions"><button type="button" class="btn btn--secondary btn--sm" id="inn-room-action-close">Fechar</button></div>' +
        '</div>';
      document.getElementById('inn-room-action-close').addEventListener('click', function () { box.innerHTML = ''; });
      adminToast('Realocação aberta e aprovada para ' + opened + ' reserva(s).', 'success');
    });
  }


  function allocationOccupants(unitId) {
    return state.allocations.filter(function (a) { return String(a.unitId) === String(unitId); });
  }

  function allocationOccupantsText(unitId) {
    var occupants = allocationOccupants(unitId);
    if (!occupants.length) return '';
    return occupants.map(function (a) {
      var pref = isPrivateBookingMode(a.bookingMode) ? null : sharingModeLabel(collectiveProfile(a));
      return guestNamesOf(a).join(', ') + (pref ? ' (' + pref + ')' : '');
    }).join(', ');
  }

  // Micro 3/7 (18/12/2026): destino travado na compra. Pousada e
  // modalidade vem da selecao e nao se escolhem; Max escolhe so o
  // quarto. Troca de pousada e outro fluxo (confirmacao do cliente).
  function syncAllocationDestination(selected) {
    var innSelect = document.getElementById('alloc-inn-select');
    var modeSelect = document.getElementById('alloc-mode-select');
    var reasonGroup = document.getElementById('alloc-reason-group');
    var first = selected[0] || null;
    var moving = selected.some(function (g) { return !!g.unitId; });
    if (innSelect) {
      innSelect.innerHTML = first
        ? '<option value="' + escHtml(first.innRegistrationId || first.innId || '') + '">' +
          escHtml(first.innName || 'Pousada') + '</option>'
        : '<option value="">Selecione o hóspede</option>';
      innSelect.disabled = true;
      if (window.BDC_ADM_CSELECT) window.BDC_ADM_CSELECT.sync(innSelect);
    }
    if (modeSelect) {
      var priv = first && isPrivateBookingMode(first.bookingMode);
      modeSelect.innerHTML = first
        ? '<option value="' + (priv ? 'privativo' : 'coletivo') + '">' +
          (priv ? 'Privativo' : 'Coletivo') + '</option>'
        : '<option value="">Selecione o hóspede</option>';
      modeSelect.disabled = true;
      if (window.BDC_ADM_CSELECT) window.BDC_ADM_CSELECT.sync(modeSelect);
    }
    if (reasonGroup) reasonGroup.hidden = !moving;
    return moving;
  }

  function renderAllocationSummary() {
    var pending = document.getElementById('alloc-metric-pending');
    var allocated = document.getElementById('alloc-metric-allocated');
    var selectedMetric = document.getElementById('alloc-metric-selected');
    var unpaid = document.getElementById('alloc-metric-unpaid');
    var guestsCount = document.getElementById('alloc-guests-count');
    var activeCount = document.getElementById('alloc-active-count');
    var historyCount = document.getElementById('alloc-history-count');
    if (pending) pending.textContent = state.guests.length;
    if (allocated) allocated.textContent = state.allocations.length;
    if (selectedMetric) selectedMetric.textContent = state.selectedGuestIds.length;
    if (unpaid) unpaid.textContent = state.unpaidPendingCount || 0;
    if (guestsCount) guestsCount.textContent = state.guests.length;
    if (activeCount) activeCount.textContent = state.allocations.length;
    if (historyCount) historyCount.textContent = state.auditLogs.length;

    var summary = document.getElementById('alloc-selection-summary');
    var selected = selectedReservations();
    if (summary) {
      if (!selected.length) {
        summary.innerHTML = '<span class="allocation-summary-label">Selecionado</span><strong>Ninguém ainda</strong>';
      } else {
        summary.innerHTML = '<span class="allocation-summary-label">Selecionado</span>' + selected.map(function (g) {
          var priv = isPrivateBookingMode(g.bookingMode);
          var seats = Number(g.seats || 1);
          var facts = [g.innName || 'Pousada', priv ? 'Privativo' : 'Coletivo',
            seats + (seats === 1 ? ' vaga' : ' vagas')];
          if (!priv) facts.push(sharingModeLabel(collectiveProfile(g)));
          if (g.roomName) facts.push(g.roomName);
          if (g.unitId && g.unitName) facts.push('Hoje: ' + g.unitName);
          return '<div class="allocation-summary-person"><strong>' +
            escHtml(guestNamesOf(g).join(', ')) + '</strong><span>' +
            escHtml(facts.join(' · ')) + '</span></div>';
        }).join('');
      }
    }

    var moving = syncAllocationDestination(selected);
    var unitSelect = document.getElementById('alloc-unit-select');
    var reasonInput = document.getElementById('alloc-reason');
    var confirm = document.getElementById('btn-confirm-allocation');
    if (confirm) {
      var reasonOk = !moving || (reasonInput && reasonInput.value.trim().length >= 5);
      confirm.disabled = !(selected.length > 0 && unitSelect && unitSelect.value && reasonOk);
      confirm.textContent = moving
        ? 'Confirmar troca'
        : (selected.length > 1 ? 'Confirmar alocação de ' + selected.length : 'Confirmar alocação');
    }
    renderUnitOccupants();
  }

  function renderUnitOccupants() {
    var box = document.getElementById('alloc-unit-occupants');
    var unitSelect = document.getElementById('alloc-unit-select');
    if (!box || !unitSelect) return;
    var opt = unitSelect.options[unitSelect.selectedIndex];
    if (!unitSelect.value || !opt) {
      box.innerHTML = '<span class="allocation-occupants-label">Quem já está no quarto</span><p>Selecione o quarto</p>';
      return;
    }
    var occupants = allocationOccupants(unitSelect.value);
    var free = opt.getAttribute('data-free');
    box.innerHTML = '<div class="allocation-occupants-head"><span class="allocation-occupants-label">Quem já está no quarto</span>' +
      (free !== null && free !== '' ? '<strong>' + escHtml(free) + (Number(free) === 1 ? ' vaga livre' : ' vagas livres') + '</strong>' : '') + '</div>' +
      (occupants.length
        ? '<ul>' + occupants.map(function (a) {
            var pref = isPrivateBookingMode(a.bookingMode) ? null : sharingModeLabel(collectiveProfile(a));
            return '<li><strong>' + escHtml(guestNamesOf(a).join(', ')) + '</strong>' + (pref ? '<span>' + escHtml(pref) + '</span>' : '') + '</li>';
          }).join('') + '</ul>'
        : '<p>Quarto vazio</p>');
  }

  // Micro 3/7: pousada do destino nao se escolhe -- vem travada da
  // compra na selecao (syncAllocationDestination).
  function populateAllocationInnsSelect() {
    renderAllocationSummary();
  }

  // Micro 3/7 (18/12/2026): quartos so do tipo comprado, na pousada
  // comprada. Opcao desabilitada quando o conjunto nao cabe: bloqueio,
  // capacidade (ocupantes + vagas da selecao inteira) ou perfil
  // incompativel (unidade, ocupantes e selecionados entre si) -- a
  // mesma regra que o servidor revalida na operacao unica.
  var unitsRequestSeq = 0;
  function unitCompatibility(row, selected) {
    var priv = isPrivateBookingMode(selected[0].bookingMode);
    var selectedIds = selected.map(function (g) { return String(g.reservationId || g.id); });
    var occupants = allocationOccupants(row.unit_id).filter(function (a) {
      return selectedIds.indexOf(String(a.reservationId || a.id)) === -1;
    });
    var capacity = Number(row.effective_capacity || 0);
    var taken = occupants.reduce(function (sum, a) {
      return sum + (isPrivateBookingMode(a.bookingMode) ? capacity : Number(a.seats || 1));
    }, 0);
    var free = Math.max(0, capacity - taken);
    if (selected.some(function (g) { return String(g.unitId || '') === String(row.unit_id); })) {
      return { disabled: true, label: 'Quarto atual', free: free };
    }
        if (row.blocked) return { disabled: true, label: 'Bloqueado' + (row.block_reason ? ' — ' + row.block_reason : ''), free: free };
    if (priv) {
      if (!row.private_available && taken > 0) return { disabled: true, label: 'Ocupado', free: free };
      if (taken > 0) return { disabled: true, label: 'Ocupado', free: free };
      return { disabled: false, label: 'Privativo livre', free: free };
    }
    if (occupants.some(function (a) { return isPrivateBookingMode(a.bookingMode); })) {
      return { disabled: true, label: 'Ocupado por privativo', free: free };
    }
    var needed = selected.reduce(function (sum, g) { return sum + Number(g.seats || 1); }, 0);
    if (needed > free) {
      return { disabled: true, label: free + (free === 1 ? ' vaga livre' : ' vagas livres'), free: free };
    }
    var tag;
    if (occupants.length) {
      var profiles = [];
      occupants.forEach(function (a) {
        var pr = collectiveProfile(a);
        if (profiles.indexOf(pr) === -1) profiles.push(pr);
      });
      tag = profiles.length === 1 && profiles[0] === 'female' ? 'female'
        : profiles.length === 1 && profiles[0] === 'male' ? 'male'
        : 'occupied_mixed';
    } else {
      var unitProfile = String(row.sharing_mode || '').toLowerCase();
      tag = (unitProfile === 'female' || unitProfile === 'male') ? unitProfile : 'mixed';
    }
    for (var i = 0; i < selected.length; i++) {
      var profile = collectiveProfile(selected[i]);
      var fits = profile === 'female' ? (tag === 'female' || tag === 'mixed')
        : profile === 'male' ? (tag === 'male' || tag === 'mixed')
        : (tag === 'mixed' || tag === 'occupied_mixed');
      if (!fits) return { disabled: true, label: 'Perfil incompatível', free: free };
      if (tag === 'mixed') {
        tag = profile === 'female' ? 'female' : profile === 'male' ? 'male' : 'occupied_mixed';
      }
    }
    return { disabled: false, label: free + (free === 1 ? ' vaga livre' : ' vagas livres'), free: free };
  }

  async function updateCompatibleUnitsSelect() {
    var unitSelect = document.getElementById('alloc-unit-select');
    if (!unitSelect) return;
    var seq = ++unitsRequestSeq;
    var selected = selectedReservations();
    var syncUnit = function () {
      if (window.BDC_ADM_CSELECT) window.BDC_ADM_CSELECT.sync(unitSelect);
      renderAllocationSummary();
    };
    if (!selected.length) {
      unitSelect.innerHTML = '<option value="">Selecione o hóspede</option>';
      unitSelect.disabled = true;
      syncUnit();
      return;
    }
    var first = selected[0];
    var registrationId = first.innRegistrationId;
    if (!registrationId) {
      var reg = state.inns.find(function (i) {
        return String(i.inn_id) === String(first.innId) || String(i.id) === String(first.innId);
      });
      registrationId = reg ? reg.id : null;
    }
    var client = getAdminClient();
    if (!client || !registrationId) {
      unitSelect.innerHTML = '<option value="">Quartos indisponíveis</option>';
      unitSelect.disabled = true;
      syncUnit();
      return;
    }
    unitSelect.innerHTML = '<option value="">Carregando quartos…</option>';
    unitSelect.disabled = true;
    syncUnit();
    try {
      var resAvail = await client.rpc('bdc2027_lodging_availability_by_registration',
        { p_registration_id: registrationId });
      if (seq !== unitsRequestSeq) return;
      if (resAvail.error) throw resAvail.error;
      var rows = (Array.isArray(resAvail.data) ? resAvail.data : [])
        .filter(function (row) { return String(row.room_id) === String(first.roomId); });
      unitSelect.disabled = false;
      unitSelect.innerHTML = '<option value="">Selecione o quarto</option>' +
        rows.map(function (row) {
          var compat = unitCompatibility(row, selected);
          var roomName = row.room_name || first.roomName || 'Quarto';
          var unitLabel = row.unit_label || '';
          var label = unitLabel && unitLabel !== roomName ? roomName + ' · ' + unitLabel : roomName;
          var occupantsLabel = allocationOccupantsText(row.unit_id);
          var unitProfile = sharingModeLabel(String(row.sharing_mode || '').toLowerCase());
          return '<option value="' + escHtml(row.unit_id) + '" data-name="' +
            escHtml(unitLabel || roomName) + '" data-free="' + compat.free + '" ' +
            (compat.disabled ? 'disabled' : '') + '>' +
            escHtml(label + ' · ' + compat.label +
              (unitProfile && !isPrivateBookingMode(first.bookingMode) ? ' · ' + unitProfile : '') +
              (occupantsLabel ? ' · Já lá: ' + occupantsLabel : '')) +
          '</option>';
        }).join('');
    } catch (err) {
      if (seq !== unitsRequestSeq) return;
      console.warn('Quartos da pousada comprada indisponíveis:', err);
      unitSelect.innerHTML = '<option value="">Quartos indisponíveis</option>';
      unitSelect.disabled = true;
    }
    syncUnit();
  }

  // Micro 3/7: UMA operacao transacional no servidor valida e grava
  // a selecao inteira (tudo ou nada). Erro mantem a selecao na tela.
  async function executeAllocation() {
    var unitSelect = document.getElementById('alloc-unit-select');
    var selected = selectedReservations();
    if (!selected.length) { adminToast('Selecione pelo menos um hóspede.', 'error'); return; }
    if (!unitSelect || !unitSelect.value) { adminToast('Selecione o quarto.', 'error'); return; }
    var moving = selected.some(function (g) { return !!g.unitId; });
    var reason = ((document.getElementById('alloc-reason') || {}).value || '').trim();
    if (moving && reason.length < 5) { adminToast('Informe o motivo da troca.', 'error'); return; }
    var client = getAdminClient();
    if (!client) { adminToast('Cliente do painel indisponível.', 'error'); return; }
    var confirm = document.getElementById('btn-confirm-allocation');
    if (confirm) confirm.disabled = true;
    try {
      var res = await client.rpc('bdc2027_admin_allocate_reservations', {
        p_reservation_ids: selected.map(function (g) { return g.reservationId || g.id; }),
        p_unit_id: unitSelect.value,
        p_reason: moving ? reason : null
      });
      if (res && res.error) throw new Error(res.error.message || 'Não foi possível alocar.');
      var unitName = (res && res.data && res.data.unit_label) || 'quarto';
      state.selectedGuestIds = [];
      var reasonInput = document.getElementById('alloc-reason');
      if (reasonInput) reasonInput.value = '';
      adminToast((moving ? 'Troca confirmada · ' : 'Alocação confirmada · ') + unitName, 'success');
      await loadAllocationDataFromSupabase();
    } catch (err) {
      console.warn('Alocação recusada:', err);
      adminToast(err.message || 'Não foi possível alocar.', 'error');
      renderAllocationSummary();
    }
  }

  // Mostra quantas reservas estão aguardando pagamento: elas não entram na
  // lista de hóspedes até o pedido ser confirmado (furo 1).
  function renderUnpaidNote() {
    var noteEl = document.getElementById('alloc-unpaid-note');
    if (noteEl) noteEl.remove();
    renderAllocationSummary();
  }

  // Renderiza a lista de hóspedes para seleção
  function renderGuestsList() {
    var listEl = document.getElementById('alloc-guests-list');
    var emptyEl = document.getElementById('alloc-guests-empty');
    if (!listEl || !emptyEl) return;

    var q = ((document.getElementById('alloc-guest-search') || {}).value || '').trim().toLowerCase();
    var prefFilter = (document.getElementById('alloc-preference-filter') || {}).value || '';
    var modeFilter = (document.getElementById('alloc-guest-mode-filter') || {}).value || '';
    var filtered = state.guests.filter(function (g) {
      if (q && guestNamesOf(g).join(' ').toLowerCase().indexOf(q) === -1 && (g.email || '').toLowerCase().indexOf(q) === -1 && (g.innName || '').toLowerCase().indexOf(q) === -1) return false;
      if (prefFilter === 'none' && g.preference) return false;
      if (prefFilter && prefFilter !== 'none' && collectiveProfile(g) !== prefFilter) return false;
      if (modeFilter === 'private' && !isPrivateBookingMode(g.bookingMode)) return false;
      if (modeFilter === 'shared' && isPrivateBookingMode(g.bookingMode)) return false;
      return true;
    });

    var countEl = document.getElementById('alloc-guests-count');
    if (countEl) countEl.textContent = filtered.length === state.guests.length ? state.guests.length : filtered.length + ' de ' + state.guests.length;

    if (!filtered.length) {
      listEl.hidden = true;
      emptyEl.hidden = false;
      emptyEl.innerHTML = '<h4>' + (state.guests.length ? 'Ninguém neste filtro' : 'Ninguém pendente') + '</h4>';
      renderAllocationSummary();
      return;
    }

    listEl.hidden = false;
    emptyEl.hidden = true;
    listEl.innerHTML = filtered.map(function (g) {
      var isSelected = state.selectedGuestIds.indexOf(g.id) !== -1;
      var existingAlloc = state.allocations.find(function (a) { return a.guestId === g.id; });
      var priv = isPrivateBookingMode(g.bookingMode);
      var pref = priv ? null : sharingModeLabel(collectiveProfile(g));
      var seats = Number(g.seats || 1);
      var roomShareBtn = (isPrivateBookingMode(g.bookingMode) && g.orderId)
        ? '<button type="button" class="btn btn--secondary btn--sm guest-share-btn" data-action="room-share" data-order-id="' + escHtml(g.orderId) + '">Quarto compartilhado</button>'
        : '';
      return (
        '<article class="guest-card' + (isSelected ? ' selected' : '') + '" data-guest-id="' + escHtml(g.id) + '" tabindex="0" role="checkbox" aria-checked="' + (isSelected ? 'true' : 'false') + '" aria-label="Selecionar ' + escHtml(g.name) + '">' +
          '<span class="guest-check" aria-hidden="true">' + (isSelected ? '✓' : '') + '</span>' +
          '<div class="guest-info">' +
            '<strong>' + escHtml(guestNamesOf(g).join(', ')) + '</strong>' +
            '<span class="guest-inn">' + escHtml(g.innName || 'Pousada') + '</span>' +
            '<span class="guest-email">' + escHtml(g.email || '—') + '</span>' +
            '<span class="guest-facts"><span>' + (priv ? 'Privativo' : 'Coletivo') + '</span><span>' + seats + (seats === 1 ? ' vaga' : ' vagas') + '</span>' +
            (pref ? '<span class="guest-preference">' + escHtml(pref) + '</span>' : '') +
            (g.roomName ? '<span>' + escHtml(g.roomName) + '</span>' : '') + '</span>' +
            roomShareBtn +
          '</div>' +
          '<span class="gp-status-pill ' + (existingAlloc ? 'gp-status--approved' : 'gp-status--corrections') + '">' + (existingAlloc ? 'Alocado · ' + escHtml(existingAlloc.unitName) : 'Pendente') + '</span>' +
        '</article>'
      );
    }).join('');

    function toggleGuest(card) {
      var gid = card.getAttribute('data-guest-id');
      var idx = state.selectedGuestIds.indexOf(gid);
      if (idx !== -1) {
        state.selectedGuestIds.splice(idx, 1);
      } else {
        var guest = state.guests.find(function (g) { return g.id === gid; });
        var selected = selectedReservations();
        var first = selected[0];
        if (guest && first) {
          if (first.unitId) { adminToast('Seleção de troca em andamento.', 'error'); return; }
          if (String(guest.innId) !== String(first.innId)) { adminToast('Pousada diferente da seleção.', 'error'); return; }
          if (String(guest.roomId) !== String(first.roomId)) { adminToast('Tipo de quarto diferente da seleção.', 'error'); return; }
          if (isPrivateBookingMode(guest.bookingMode) !== isPrivateBookingMode(first.bookingMode)) { adminToast('Modalidade diferente da seleção.', 'error'); return; }
        }
        state.selectedGuestIds.push(gid);
      }
      renderGuestsList();
      updateCompatibleUnitsSelect();
    }
    listEl.querySelectorAll('.guest-card').forEach(function (card) {
      card.addEventListener('click', function () { toggleGuest(card); });
      card.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); toggleGuest(card); }
      });
      card.querySelectorAll('[data-action="room-share"]').forEach(function (btn) {
        btn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          loadRoomShareDetail(btn.getAttribute('data-order-id'), 'room-share-detail-alloc');
        });
        btn.addEventListener('keydown', function (ev) { ev.stopPropagation(); });
      });
    });
    renderAllocationSummary();
  }

  // Micro 3/7: desalocar com motivo, operacao unica no servidor.
  function openDeallocateBox(alloc) {
    var box = document.getElementById('alloc-action-box');
    if (!box) return;
    var priv = isPrivateBookingMode(alloc.bookingMode);
    var facts = [alloc.innName || 'Pousada', priv ? 'Privativo' : 'Coletivo',
      Number(alloc.seats || 1) + (Number(alloc.seats || 1) === 1 ? ' vaga' : ' vagas')];
    if (!priv) facts.push(sharingModeLabel(collectiveProfile(alloc)));
    facts.push(alloc.unitName || 'Quarto');
    box.innerHTML =
      '<div class="allocation-box alloc-deallocate-box">' +
        '<div class="allocation-box-head"><div><span class="allocation-eyebrow">Desalocar</span>' +
        '<h3>' + escHtml(guestNamesOf(alloc).join(', ')) + '</h3></div></div>' +
        '<p class="alloc-deallocate-facts">' + escHtml(facts.join(' · ')) + '</p>' +
        '<div class="form-group"><label class="form-label" for="alloc-deallocate-reason">Motivo</label>' +
        '<input id="alloc-deallocate-reason" class="form-input" type="text" autocomplete="off"></div>' +
        '<p class="alloc-action-error" id="alloc-deallocate-error" role="alert"></p>' +
        '<div class="allocation-row-actions">' +
          '<button type="button" class="btn btn--danger" id="alloc-deallocate-confirm">Desalocar</button>' +
          '<button type="button" class="btn btn--secondary" id="alloc-deallocate-cancel">Cancelar</button>' +
        '</div>' +
      '</div>';
    try { box.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
    var reasonInput = document.getElementById('alloc-deallocate-reason');
    if (reasonInput) reasonInput.focus();
    document.getElementById('alloc-deallocate-cancel').addEventListener('click', function () {
      box.innerHTML = '';
    });
    document.getElementById('alloc-deallocate-confirm').addEventListener('click', async function () {
      var reason = (reasonInput.value || '').trim();
      var errEl = document.getElementById('alloc-deallocate-error');
      if (reason.length < 5) { if (errEl) errEl.textContent = 'Informe o motivo (mínimo 5 caracteres).'; return; }
      var client = getAdminClient();
      if (!client) { if (errEl) errEl.textContent = 'Cliente do painel indisponível.'; return; }
      try {
        var res = await client.rpc('bdc2027_admin_deallocate_reservations', {
          p_reservation_ids: [alloc.reservationId || alloc.id],
          p_reason: reason
        });
        if (res && res.error) throw new Error(res.error.message || 'Não foi possível desalocar.');
        box.innerHTML = '';
        if (state.selectedGuestIds.indexOf(alloc.guestId) !== -1) state.selectedGuestIds = [];
        adminToast('Desalocado', 'info');
        await loadAllocationDataFromSupabase();
      } catch (err) {
        console.warn('Desalocar recusado:', err);
        if (errEl) errEl.textContent = err.message || 'Não foi possível desalocar.';
      }
    });
  }

  // Renderiza a tabela de alocações ativas
  function renderAllocationsTable() {
    var tbody = document.getElementById('allocations-tbody');
    var emptyEl = document.getElementById('allocations-table-empty');
    if (!tbody || !emptyEl) return;

    if (!state.allocations.length) {
      tbody.innerHTML = '';
      emptyEl.hidden = false;
      renderAllocationSummary();
      return;
    }

    emptyEl.hidden = true;
    tbody.innerHTML = state.allocations.map(function (a) {
      var date = a.allocatedAt ? new Date(a.allocatedAt) : null;
      var day = date && !isNaN(date) ? date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';
      var time = date && !isNaN(date) ? date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
      var pref = isPrivateBookingMode(a.bookingMode) ? null : sharingModeLabel(collectiveProfile(a));
      return (
        '<tr>' +
          '<td><strong class="customer-name">' + escHtml(guestNamesOf(a).join(', ')) + '</strong><span class="customer-row-meta allocation-email">' + escHtml(a.guestEmail || '—') + '</span></td>' +
          '<td><span class="gp-status-pill ' + (isPrivateBookingMode(a.bookingMode) ? 'gp-status--review' : 'gp-status--approved') + '">' + (isPrivateBookingMode(a.bookingMode) ? 'Privativo' : 'Coletivo') + '</span></td>' +
          '<td>' + escHtml(a.innName || 'Pousada') + '</td>' +
          '<td><strong>' + escHtml(a.unitName || 'Quarto') + '</strong>' + (a.roomName ? '<span class="customer-row-meta allocation-email">' + escHtml(a.roomName) + '</span>' : '') + '</td>' +
          '<td>' + (pref ? '<span class="allocation-preference">' + escHtml(pref) + '</span>' : '<span class="allocation-muted">—</span>') + '</td>' +
          '<td><span class="allocation-date">' + escHtml(day) + '</span>' + (time ? '<span class="customer-row-meta">' + escHtml(time) + '</span>' : '') + '</td>' +
          '<td><div class="allocation-row-actions">' +
              (isPrivateBookingMode(a.bookingMode) && a.orderId
                ? '<button type="button" class="btn btn--secondary btn--sm" data-action="room-share" data-alloc-id="' + escHtml(a.id) + '">Quarto compartilhado</button>'
                : '') +
              '<button type="button" class="btn btn--secondary btn--sm" data-action="view-sold-detail" data-alloc-id="' + escHtml(a.id) + '">Ver ficha</button>' +
              '<button type="button" class="btn btn--secondary btn--sm" data-action="transfer-alloc" data-alloc-id="' + escHtml(a.id) + '">Mudar quarto</button>' +
              '<button type="button" class="btn btn--danger btn--sm" data-action="cancel-alloc" data-alloc-id="' + escHtml(a.id) + '">Desalocar</button>' +
          '</div></td>' +
        '</tr>'
      );
    }).join('');

    tbody.querySelectorAll('[data-action="view-sold-detail"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var allocId = btn.getAttribute('data-alloc-id');
        var alloc = state.allocations.find(function (a) { return a.id === allocId; });
        if (!alloc || !alloc.reservationId) return;
        // Decisão 30: "Ver ficha" volta para a Hospedagens vendidas com
        // a ficha daquela reserva expandida.
        openSoldSubtab(alloc.reservationId);
      });
    });

    tbody.querySelectorAll('[data-action="room-share"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var allocId = btn.getAttribute('data-alloc-id');
        var alloc = state.allocations.find(function (a) { return a.id === allocId; });
        if (!alloc || !alloc.orderId) return;
        // A ficha vive no detalhe da pousada: abre a pousada da alocação
        // (a alocação guarda o ID do catálogo; o detalhe usa o do cadastro).
        var inn = state.inns.find(function (i) { return String(i.inn_id) === String(alloc.innId) || String(i.id) === String(alloc.innId); });
        if (inn) openInnDetailView(inn.id);
        loadRoomShareDetail(alloc.orderId, 'room-share-detail');
      });
    });

    tbody.querySelectorAll('[data-action="transfer-alloc"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var allocId = btn.getAttribute('data-alloc-id');
        var alloc = state.allocations.find(function (a) { return a.id === allocId; });
        if (!alloc) return;
        state.selectedGuestIds = [alloc.guestId];
        renderGuestsList();
        updateCompatibleUnitsSelect();
        var dest = document.querySelector('.allocation-destination-box');
        if (dest) { try { dest.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {} }
      });
    });

    tbody.querySelectorAll('[data-action="cancel-alloc"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var allocId = btn.getAttribute('data-alloc-id');
        var alloc = state.allocations.find(function (a) { return a.id === allocId; });
        if (!alloc) return;
        openDeallocateBox(alloc);
      });
    });
    renderAllocationSummary();
  }

  // Renderiza Histórico de Auditoria de Mudança de Quarto
  function renderAuditLogs() {
    var logsEl = document.getElementById('audit-history-list');
    if (!logsEl) return;
    if (!state.auditLogs.length) {
      logsEl.innerHTML = '<p class="allocation-history-empty">Nenhuma movimentação</p>';
      renderAllocationSummary();
      return;
    }
    logsEl.innerHTML = state.auditLogs.map(function (log) {
      var dt = log.timestamp ? new Date(log.timestamp).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
      var from = statusText(log.from);
      var to = statusText(log.to);
      return (
        '<article class="audit-history-item">' +
          '<div class="audit-history-meta"><span>' + escHtml(dt) + ' · ' + escHtml(log.performedBy || 'Administrador') + '</span>' +
          '<span class="gp-status-pill gp-status--corrections">' + escHtml(actionText(log.action)) + '</span></div>' +
          '<div class="audit-history-change"><strong>' + escHtml(log.guestName || 'Hóspede') + '</strong>' +
          (from !== '—' || to !== '—' ? '<span>' + escHtml(from) + ' <span aria-hidden="true">→</span> <strong>' + escHtml(to) + '</strong></span>' : '') +
          '</div>' +
        '</article>'
      );
    }).join('');
    renderAllocationSummary();
  }

  // Inicialização do Módulo de Hospedagens
  function initAdminLodging() {
    // 1. Alternância entre subabas: Pousadas & Inventário vs Alocação de Hóspedes
    var subtabBtns = document.querySelectorAll('.lodging-subtab-btn');
    subtabBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var targetSubtab = btn.getAttribute('data-lodging-subtab');
        subtabBtns.forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');

        var panelInns = document.getElementById('lodging-panel-inns');
        var panelDetail = document.getElementById('lodging-inn-detail-view');
        var panelAlloc = document.getElementById('lodging-panel-allocation');
        var panelSold = document.getElementById('lodging-panel-sold');

        if (targetSubtab === 'inns') {
          if (panelInns) panelInns.hidden = false;
          if (panelDetail) panelDetail.hidden = true;
          if (panelAlloc) panelAlloc.hidden = true;
          if (panelSold) panelSold.hidden = true;
        } else if (targetSubtab === 'sold') {
          if (panelInns) panelInns.hidden = true;
          if (panelDetail) panelDetail.hidden = true;
          if (panelAlloc) panelAlloc.hidden = true;
          if (panelSold) panelSold.hidden = false;
          if (global.AdminLodgingSold && typeof global.AdminLodgingSold.load === 'function') {
            global.AdminLodgingSold.load();
          }
        } else if (targetSubtab === 'allocation') {
          if (panelInns) panelInns.hidden = true;
          if (panelDetail) panelDetail.hidden = true;
          if (panelAlloc) panelAlloc.hidden = false;
          if (panelSold) panelSold.hidden = true;
          loadAllocationDataFromSupabase();
        }
      });
    });

    // 2. Botão Voltar da tela de detalhes
    var btnBack = document.getElementById('btn-back-to-inns-list');
    if (btnBack) {
      btnBack.addEventListener('click', function () {
        var panelInns = document.getElementById('lodging-panel-inns');
        var panelDetail = document.getElementById('lodging-inn-detail-view');
        if (panelInns) panelInns.hidden = false;
        if (panelDetail) panelDetail.hidden = true;
      });
    }

    // 3. Eventos da interface de alocação
    var unitSelect = document.getElementById('alloc-unit-select');
    if (unitSelect) unitSelect.addEventListener('change', renderAllocationSummary);
    var reasonInput = document.getElementById('alloc-reason');
    if (reasonInput) reasonInput.addEventListener('input', renderAllocationSummary);
    ['alloc-preference-filter', 'alloc-guest-mode-filter'].forEach(function (id) {
      var filter = document.getElementById(id);
      if (filter) filter.addEventListener('change', renderGuestsList);
    });
    enhanceSelects(document.getElementById('lodging-panel-allocation'));

    var btnConfirmAlloc = document.getElementById('btn-confirm-allocation');
    if (btnConfirmAlloc) btnConfirmAlloc.addEventListener('click', executeAllocation);

    var guestSearch = document.getElementById('alloc-guest-search');
    if (guestSearch) guestSearch.addEventListener('input', renderGuestsList);

    // Carrega dados iniciais do Supabase
    loadInnsFromSupabase();
    loadAllocationDataFromSupabase();
  }

  // Abre a sub-aba Hospedagens vendidas (Decisões 28–30): usada pelo
  // atalho de Clientes > Hospedagens e pelo "Ver ficha" da alocação.
  // Se passar um id de reserva, a ficha dela é expandida depois de carregar.
  function openSoldSubtab(reservationId) {
    var btn = document.querySelector('.lodging-subtab-btn[data-lodging-subtab="sold"]');
    if (btn) btn.click();
    if (reservationId && global.AdminLodgingSold && typeof global.AdminLodgingSold.openDetail === 'function') {
      global.AdminLodgingSold.openDetail(reservationId);
    }
  }

  // Abre a sub-aba Alocação com um hóspede já localizado (Decisão 30):
  // o botão "Alocar" da lista de Hospedagens vendidas preenche a busca
  // da alocação com o nome/e-mail do hóspede e seleciona o card dele.
  function openAllocationForGuest(searchText) {
    var btn = document.querySelector('.lodging-subtab-btn[data-lodging-subtab="allocation"]');
    if (btn) btn.click();
    var search = document.getElementById('alloc-guest-search');
    if (search && searchText) {
      search.value = searchText;
      renderGuestsList();
    }
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initAdminLodging);
    } else {
      initAdminLodging();
    }
  }

  var api = {
    state: state,
    loadInnsFromSupabase: loadInnsFromSupabase,
    loadAllocationDataFromSupabase: loadAllocationDataFromSupabase,
    renderInnsCentral: renderInnsCentral,
    renderGuestsList: renderGuestsList,
    renderAllocationsTable: renderAllocationsTable,
    renderAuditLogs: renderAuditLogs,
    updateCompatibleUnitsSelect: updateCompatibleUnitsSelect,
    populateAllocationInnsSelect: populateAllocationInnsSelect,
    openInnDetailView: openInnDetailView,
    openSoldSubtab: openSoldSubtab,
    openAllocationForGuest: openAllocationForGuest,
    executeAllocation: executeAllocation,
    loadRoomShareDetail: loadRoomShareDetail,
    renderRoomShareDetail: renderRoomShareDetail,
    resendRoomCompanionInvite: adminResendInvite,
    unlinkRoomCompanion: adminUnlinkCompanion,
    init: initAdminLodging
  };

  global.AdminLodging = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { AdminLodging: api };
  }
})(typeof window !== 'undefined' ? window : globalThis);
