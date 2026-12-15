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
    if (!raw) return '../img-videos/logos/logo-rota-latina-emblema.png';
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
    container.innerHTML = '<p class="gp-muted" style="margin:0.5rem 0;">Carregando ocupantes do quarto…</p>';
    try { container.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
    var client = getAdminClient();
    if (!client) {
      container.innerHTML = '<p class="gp-muted" style="margin:0.5rem 0;">Cliente do painel indisponível — não foi possível consultar o quarto compartilhado.</p>';
      return;
    }
    try {
      var res = await client.rpc('bdc2027_admin_room_share', { p_order_id: orderId });
      if (res && res.error) throw new Error(res.error.message || 'RPC indisponível.');
      var data = (res && res.data) || null;
      if (!data || (!data.code && !data.order_code && !(data.companions || []).length && !(data.links || []).length)) {
        container.innerHTML = '<div class="gp-empty-state" style="padding:1.5rem 1rem;"><p class="gp-muted" style="margin:0;font-size:0.85rem;">Este pedido não tem quarto compartilhado com acompanhantes.</p></div>';
        return;
      }
      renderRoomShareDetail(data, orderId, container);
    } catch (err) {
      console.warn('Quarto compartilhado indisponível:', err);
      container.innerHTML = '<p class="gp-muted" style="margin:0.5rem 0;color:#F87171;">Não foi possível carregar o quarto compartilhado (' + escHtml(err.message || 'erro no servidor') + '). A consulta pode ainda não existir no banco.</p>';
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
        actions = '<button type="button" class="btn btn--ghost btn--sm" style="color:#F87171;" data-rs-action="unlink" data-companion-id="' + escHtml(cp.id) + '" data-companion-name="' + escHtml(cp.full_name || '') + '">Desvincular</button>';
      }
      return (
        '<tr>' +
          '<td><strong>' + escHtml(cp.full_name || '—') + '</strong><br><span style="color:#94A3B8;font-size:0.75rem;">' + escHtml(cp.email || '—') + (cp.phone ? ' • ' + escHtml(cp.phone) : '') + '</span></td>' +
          '<td>' + (cp.linked_order_code ? escHtml(cp.linked_order_code) : '—') + '</td>' +
          '<td><span class="gp-status-pill ' + statusCls + '">' + statusLabel + '</span></td>' +
          '<td><div style="display:flex;gap:0.4rem;">' + actions + '</div></td>' +
        '</tr>'
      );
    }).join('') : '<tr><td colspan="4" style="color:#94A3B8;font-size:0.85rem;">Nenhum acompanhante declarado neste quarto.</td></tr>';

    var linksHtml = links.length ? links.map(function (l) {
      var linkStatus = String(l.status || '').toLowerCase() === 'linked' ? 'gp-status--approved' : 'gp-status--corrections';
      return (
        '<tr>' +
          '<td><strong>' + escHtml(l.full_name || '—') + '</strong><br><span style="color:#94A3B8;font-size:0.75rem;">' + escHtml(l.email || '—') + '</span></td>' +
          '<td>' + escHtml(l.origin_order_code || '—') + '</td>' +
          '<td>' + escHtml(l.package_code || '—') + '</td>' +
          '<td>' + (l.ticket_count != null ? Number(l.ticket_count) : '—') + '</td>' +
          '<td>' + (l.discount_applied != null ? formatBRLAdmin(l.discount_applied) : '—') + '</td>' +
          '<td><span class="gp-status-pill ' + linkStatus + '">' + escHtml(statusText(l.status)) + '</span></td>' +
        '</tr>'
      );
    }).join('') : '<tr><td colspan="6" style="color:#94A3B8;font-size:0.85rem;">Nenhum vínculo confirmado ainda.</td></tr>';

    container.innerHTML =
      '<div class="allocation-box" style="margin-top:0;">' +
        '<div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:0.5rem;">' +
          '<div><h3 style="margin:0;"><span>🔑</span> Quarto compartilhado — ' + escHtml(data.inn_name || 'Pousada') + ' • ' + escHtml(data.room_name || 'Quarto') + '</h3>' +
          '<p style="margin:0.35rem 0 0;color:#94A3B8;font-size:0.85rem;">Compradora: <strong style="color:#F8FAFC;">' + escHtml(data.buyer_name || '—') + '</strong>' + (data.buyer_email ? ' • ' + escHtml(data.buyer_email) : '') + ' • Pedido ' + escHtml(data.order_code || '') + '</p></div>' +
          '<div style="text-align:right;"><span style="font-size:0.75rem;color:#94A3B8;text-transform:uppercase;font-weight:700;">Código do quarto</span><div style="font-size:1.35rem;font-weight:900;letter-spacing:0.08em;color:#F4C400;font-family:monospace;">' + escHtml(data.code || '—') + '</div>' +
          // Fase 7 (10/12/2026, Decisão 13): regenerar o código.
          '<button type="button" class="btn btn--secondary btn--sm" style="margin-top:0.4rem;" data-rs-action="regenerate" data-order-id="' + escHtml(orderId) + '">Regenerar código</button></div>' +
        '</div>' +
        '<div style="display:flex;gap:1.5rem;flex-wrap:wrap;margin-top:0.75rem;font-size:0.88rem;">' +
          '<span>Preço do quarto: <strong style="color:#F8FAFC;">' + (data.room_price != null ? formatBRLAdmin(data.room_price) : '—') + '</strong></span>' +
          '<span>Extra pago pela compradora: <strong style="color:#F8FAFC;">' + (data.extra_paid != null ? formatBRLAdmin(data.extra_paid) : '—') + '</strong></span>' +
        '</div>' +
        '<h4 style="margin:1rem 0 0.5rem;font-size:0.95rem;color:#F8FAFC;">Acompanhantes declarados</h4>' +
        '<div class="allocations-table-wrap"><table class="allocations-table"><thead><tr><th>Acompanhante</th><th>Pedido vinculado</th><th>Estado do vínculo</th><th>Ações</th></tr></thead><tbody>' + companionsHtml + '</tbody></table></div>' +
        '<h4 style="margin:1rem 0 0.5rem;font-size:0.95rem;color:#F8FAFC;">Vínculos confirmados (todos os pedidos)</h4>' +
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
      btn.addEventListener('click', function () {
        var name = btn.getAttribute('data-companion-name') || 'este acompanhante';
        if (!window.confirm('Desvincular ' + name + ' deste quarto? O acompanhante volta para "aguardando" e poderá vincular novamente.')) return;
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
      '<div class="allocation-box" style="margin-top:0.75rem;border-color:rgba(56,189,248,0.35);">' +
        '<h4 style="margin:0 0 0.5rem;font-size:0.95rem;color:#F8FAFC;">' + escHtml(title) + '</h4>' +
        bodyHtml +
        '<p class="gp-muted" id="room-share-action-error" style="margin:0.5rem 0 0;color:#F87171;font-size:0.85rem;"></p>' +
        '<div style="display:flex;gap:0.5rem;margin-top:0.75rem;">' +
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
      '<p style="margin:0 0 0.5rem;color:#94A3B8;font-size:0.85rem;">Gera um código novo para este quarto. Quem já vinculou continua vinculado; quem ainda não vinculou vai precisar do código novo — reenvie o convite a cada acompanhante em "Aguardando" depois da regeneração.</p>' +
      '<label style="display:block;font-size:0.85rem;color:#CBD5E1;">Motivo (obrigatório, mínimo 5 caracteres)<br><input id="room-share-regen-reason" type="text" placeholder="Ex.: código vazou, código não chega ao acompanhante" style="width:100%;margin-top:0.25rem;padding:0.5rem;border-radius:8px;background:#0F172A;color:#F8FAFC;border:1px solid rgba(255,255,255,0.15);"></label>');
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
      '<p style="margin:0 0 0.5rem;color:#94A3B8;font-size:0.85rem;">Vincula este acompanhante a um participante sem ele digitar o código. Fica registrado na auditoria quem fez e quando (exceção expressa à camada de proteção). O e-mail do participante tem que ser o mesmo do acompanhante (' + escHtml(companionEmail || '—') + '). O vínculo não aplica desconto retroativo — só vincula a ocupação.</p>' +
      '<label style="display:block;font-size:0.85rem;color:#CBD5E1;margin-bottom:0.5rem;">Participante<br><select id="room-share-link-participant" style="width:100%;margin-top:0.25rem;padding:0.5rem;border-radius:8px;background:#0F172A;color:#F8FAFC;border:1px solid rgba(255,255,255,0.15);"><option value="">Buscando participantes com este e-mail…</option></select></label>' +
      '<label style="display:block;font-size:0.85rem;color:#CBD5E1;">Motivo (obrigatório, mínimo 5 caracteres)<br><input id="room-share-link-reason" type="text" placeholder="Ex.: acompanhante não conseguiu usar o código" style="width:100%;margin-top:0.25rem;padding:0.5rem;border-radius:8px;background:#0F172A;color:#F8FAFC;border:1px solid rgba(255,255,255,0.15);"></label>');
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
        .select('id, order_id, inn_id, room_id, unit_id, booking_mode, seats, status, guests, unit_assignment_pending, unit_label')
        .eq('unit_assignment_pending', true);

      if (!resPending.error && Array.isArray(resPending.data) && resPending.data.length > 0) {
        state.guests = resPending.data.map(function (r) {
          var guestInfo = (Array.isArray(r.guests) && r.guests[0]) || {};
          return {
            id: r.id,
            reservationId: r.id,
            name: guestInfo.name || guestInfo.full_name || ('Reserva ' + r.id.slice(0, 8)),
            email: guestInfo.email || '—',
            modalidade: isPrivateBookingMode(r.booking_mode) ? 'Privativa (Quarto Inteiro)' : 'Coletiva (' + (r.seats || 1) + ' vaga(s))',
            bookingMode: r.booking_mode,
            seats: r.seats || 1,
            orderId: r.order_id
          };
        });
      } else {
        state.guests = [];
      }

      // 2. Alocações ativas reais persistidas no Supabase
      var resActive = await client
        .from('app_bdc2027_lodging_reservations')
        .select('id, order_id, inn_id, room_id, unit_id, booking_mode, seats, guests, unit_label, updated_at')
        .eq('unit_assignment_pending', false)
        .not('unit_id', 'is', null);

      if (!resActive.error && Array.isArray(resActive.data) && resActive.data.length > 0) {
        state.allocations = resActive.data.map(function (r) {
          var guestInfo = (Array.isArray(r.guests) && r.guests[0]) || {};
          // A reserva guarda o ID da pousada no catálogo (app_bdc2027_inns);
          // o cadastro tem esse ID em inn_id. Comparar só com o ID do
          // cadastro (i.id) nunca achava a pousada e mostrava só "Pousada".
          var inn = state.inns.find(function (i) { return String(i.inn_id) === String(r.inn_id) || String(i.id) === String(r.inn_id); });
          return {
            id: r.id,
            reservationId: r.id,
            orderId: r.order_id,
            guestId: r.id,
            guestName: guestInfo.name || guestInfo.full_name || 'Hóspede Alocado',
            guestEmail: guestInfo.email || '—',
            innId: r.inn_id,
            innName: inn ? (inn.display_name || inn.name) : 'Pousada',
            unitId: r.unit_id,
            unitName: r.unit_label || 'Quarto ' + String(r.unit_id).slice(0, 8),
            bookingMode: r.booking_mode,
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
            resPrefs.data.forEach(function (p) { prefByRes[p.reservation_id] = p; });
            state.guests.forEach(function (g) {
              var p = prefByRes[g.reservationId];
              if (p) g.preference = p.desired_sharing_mode || null;
            });
            state.allocations.forEach(function (a) {
              var p2 = prefByRes[a.reservationId];
              if (p2) a.preference = p2.desired_sharing_mode || null;
            });
          }
        }
      } catch (err) {
        console.warn('Preferências de compartilhamento indisponíveis:', err);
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
      var coverPhoto = photos.length > 0 ? resolvePhotoUrl(photos[0]) : '../img-videos/logos/logo-rota-latina-emblema.png';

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
      statusEl.textContent = inn.status === 'approved' ? 'Aprovada' : 'Aguardando Análise';
      statusEl.className = 'gp-status-pill ' + (inn.status === 'approved' ? 'gp-status--approved' : 'gp-status--corrections');
    }
    if (locEl) locEl.textContent = (inn.address ? inn.address + ' — ' : '') + (inn.city || 'Angra dos Reis') + (inn.state ? ', ' + inn.state : '');
    if (cnpjEl) cnpjEl.textContent = inn.cnpj || op.cnpj || '50.059.666/0001-93';
    if (cadasturEl) cadasturEl.textContent = inn.cadastur || op.cadastur || '12434546432323';
    if (checkinEl) checkinEl.textContent = op.checkin_time || '11:00';
    if (checkoutEl) checkoutEl.textContent = op.checkout_time || '16:00';
    if (collectiveEl) collectiveEl.textContent = op.pricing_collective ? 'R$ ' + parseFloat(op.pricing_collective).toFixed(2).replace('.', ',') : 'R$ 350,00';

    if (privateTiersEl) {
      var tiers = op.pricing_private_tiers || { '1': 400, '2': 500, '3': 600, '4': 700 };
      privateTiersEl.innerHTML = Object.keys(tiers).sort(function (a, b) { return Number(a) - Number(b); }).map(function (k) {
        return '<span style="background:rgba(56,189,248,0.12);border:1px solid rgba(56,189,248,0.3);color:#38BDF8;padding:4px 8px;border-radius:6px;font-size:0.8rem;font-weight:600;">' +
          k + (k === '1' ? ' hóspede: ' : ' hóspedes: ') + '<strong>R$ ' + parseFloat(tiers[k]).toFixed(2).replace('.', ',') + '</strong>' +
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
        unitsGridEl.innerHTML = '<p class="gp-muted">Nenhuma unidade física configurada.</p>';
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
            ? '<div style="margin-top:0.5rem;"><button type="button" class="btn btn--secondary btn--sm" data-action="room-share" data-order-id="' + escHtml(privateAllocs[0].orderId) + '">Ver ocupantes do quarto</button></div>'
            : '';

          return (
            '<div class="lodging-unit-card">' +
              '<div class="lodging-unit-header">' +
                '<span class="lodging-unit-title">' + u.name + '</span>' +
              '</div>' +
              '<div class="lodging-unit-specs">' +
                '<span>Capacidade: <strong>' + u.capacity + ' hósp.</strong></span>' +
                '<span>Banheiro: <strong>' + (u.bathroom === 'shared' ? 'Compartilhado' : 'Privativo') + '</strong></span>' +
              '</div>' +
              '<div style="margin-top:0.35rem;display:flex;justify-content:space-between;align-items:center;">' +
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
    var heading = '<h4 style="margin:0 0 0.75rem 0;font-size:1.1rem;color:#F8FAFC;font-weight:700;">Reservas e Hóspedes Associados</h4>';
    var emptyHtml = heading +
      '<div class="gp-empty-state" style="padding: 2rem 1rem; background: rgba(11,19,43,0.5); border: 1px dashed rgba(255,255,255,0.1); border-radius: 8px;">' +
        '<div class="gp-empty-icon" aria-hidden="true">📅</div>' +
        '<h4 style="margin:0.35rem 0;font-size:1rem;color:#F8FAFC;">Nenhuma reserva vinculada a esta pousada no momento</h4>' +
        '<p style="margin:0;color:#94A3B8;font-size:0.85rem;">Nenhuma reserva nesta pousada.</p>' +
      '</div>';
    if (!inn || !inn.inn_id) {
      container.innerHTML = emptyHtml;
      return;
    }
    var client = global.AdminAuth && typeof global.AdminAuth.getClient === 'function' ? global.AdminAuth.getClient() : null;
    if (!client) {
      container.innerHTML = emptyHtml;
      return;
    }
    container.innerHTML = heading + '<p class="gp-muted" style="margin:0.5rem 0;">Carregando reservas…</p>';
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
          var d = new Date(v);
          return isNaN(d.getTime()) ? String(v) : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
        };
        var mode = String(r.booking_mode || '').toLowerCase();
        var modeLabel = mode === 'private' || mode === 'privativo' ? 'Privativo' : (mode === 'shared' || mode === 'coletivo' ? 'Coletivo' : (r.booking_mode || '—'));
        return '<tr>' +
          '<td><strong class="customer-name">' + escHtml(o.buyer_name || '—') + '</strong><br><span class="customer-row-meta">' + escHtml(o.buyer_email || '—') + '</span></td>' +
          '<td style="white-space:nowrap;">' + escHtml(o.code || '—') + '</td>' +
          '<td>' + escHtml(roomById[r.room_id] || '—') + (r.unit_label ? ' • ' + escHtml(r.unit_label) : '') + '</td>' +
          '<td>' + fmt(r.check_in_date) + ' → ' + fmt(r.check_out_date) + '</td>' +
          '<td>' + escHtml(modeLabel) + '</td>' +
          '<td>' + (r.status === 'checked_in' ? 'Check-in feito' : 'Confirmada') + '</td>' +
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
      container.innerHTML = heading + '<p class="gp-muted" style="margin:0.5rem 0;">Não foi possível carregar as reservas desta pousada.</p>';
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
    var heading = '<h4 style="margin:0 0 0.75rem 0;font-size:1.1rem;color:#F8FAFC;font-weight:700;">Quartos</h4>';
    if (!catalogRooms.length) {
      container.innerHTML = heading + '<p class="gp-muted" style="margin:0.5rem 0;">Nenhum quarto cadastrado nesta pousada.</p>';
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
        '<td><strong>' + escHtml(rm.name || 'Quarto') + '</strong><br><span style="color:#94A3B8;font-size:0.75rem;">' + (rm.bathroom_type === 'shared' ? 'Banheiro compartilhado' : 'Banheiro privativo') + '</span></td>' +
        '<td>' + (cap || '—') + ' hósp.</td>' +
        '<td>' + units.length + ' unidade' + (units.length === 1 ? '' : 's') + '</td>' +
        '<td>' + (roomRes.length ? roomRes.length + ' reserva' + (roomRes.length > 1 ? 's' : '') + ' ativa' + (roomRes.length > 1 ? 's' : '') : 'Sem reservas') + '</td>' +
        '<td>' + action + '</td>' +
      '</tr>';
    }).join('');
    container.innerHTML = heading +
      '<p style="margin:0 0 0.5rem;color:#94A3B8;font-size:0.85rem;">Se o dono criou um quarto por engano e ele foi vendido, só o Max pode apagar aquele quarto e realocar as pessoas para o quarto novo criado pelo dono (Decisão 33). O quarto só é apagado depois que todas as reservas saírem dele.</p>' +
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
        '<div class="allocation-box" style="margin-top:0.75rem;border-color:rgba(248,113,113,0.4);">' +
          '<h4 style="margin:0 0 0.5rem;font-size:0.95rem;color:#F8FAFC;">Apagar o quarto "' + escHtml(roomName || 'Quarto') + '"?</h4>' +
          '<p style="margin:0 0 0.5rem;color:#94A3B8;font-size:0.85rem;">O quarto não tem reservas. Ele será apagado de verdade (tarifas, camas, unidades, cadastro e site) — não dá para desfazer.</p>' +
          '<label style="display:block;font-size:0.85rem;color:#CBD5E1;">Motivo (obrigatório, mínimo 5 caracteres)<br><input id="inn-room-delete-reason" type="text" placeholder="Ex.: quarto criado por engano pelo dono" style="width:100%;margin-top:0.25rem;padding:0.5rem;border-radius:8px;background:#0F172A;color:#F8FAFC;border:1px solid rgba(255,255,255,0.15);"></label>' +
          '<p class="gp-muted" id="inn-room-action-error" style="margin:0.5rem 0 0;color:#F87171;font-size:0.85rem;"></p>' +
          '<div style="display:flex;gap:0.5rem;margin-top:0.75rem;">' +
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
      return '<tr><td><strong>' + escHtml(o.buyer_name || '—') + '</strong><br><span style="color:#94A3B8;font-size:0.75rem;">' + escHtml(o.code || '') + '</span></td>' +
        '<td>' + escHtml(modeLabel) + '</td><td>' + (r.seats != null ? Number(r.seats) : '—') + ' hósp.</td>' +
        '<td><select data-res-unit="' + idx + '" style="width:100%;padding:0.4rem;border-radius:8px;background:#0F172A;color:#F8FAFC;border:1px solid rgba(255,255,255,0.15);"><option value="">Escolha o quarto novo primeiro</option></select></td></tr>';
    }).join('');

    box.innerHTML =
      '<div class="allocation-box" style="margin-top:0.75rem;border-color:rgba(248,113,113,0.4);">' +
        '<h4 style="margin:0 0 0.5rem;font-size:0.95rem;color:#F8FAFC;">Apagar e realocar — "' + escHtml(roomName || 'Quarto') + '"</h4>' +
        '<p style="margin:0 0 0.5rem;color:#94A3B8;font-size:0.85rem;">Este quarto tem ' + reservations.length + ' reserva' + (reservations.length > 1 ? 's' : '') + ' ativa' + (reservations.length > 1 ? 's' : '') + '. As reservas mudam para o quarto novo (mesma pousada) pela mesma operação da troca de pousada, com a mesma regra de diferença de preço. O quarto só é apagado depois que as trocas forem executadas.</p>' +
        (targetRooms.length
          ? '<label style="display:block;font-size:0.85rem;color:#CBD5E1;margin-bottom:0.5rem;">Quarto novo (criado pelo dono)<br><select id="inn-room-delete-target" style="width:100%;margin-top:0.25rem;padding:0.5rem;border-radius:8px;background:#0F172A;color:#F8FAFC;border:1px solid rgba(255,255,255,0.15);"><option value="">— Escolha o quarto novo —</option>' +
              targetRooms.map(function (rm) { return '<option value="' + escHtml(rm.id) + '">' + escHtml(rm.name || 'Quarto') + '</option>'; }).join('') +
            '</select></label>'
          : '<p style="margin:0 0 0.5rem;color:#F87171;font-size:0.9rem;font-weight:700;">O dono ainda não criou o quarto novo — a ação fica bloqueada até ele criar (Decisão 52).</p>') +
        '<div class="allocations-table-wrap"><table class="allocations-table"><thead><tr><th>Comprador</th><th>Modo</th><th>Vagas</th><th>Unidade no quarto novo</th></tr></thead><tbody>' + resListHtml + '</tbody></table></div>' +
        '<label style="display:block;font-size:0.85rem;color:#CBD5E1;margin-top:0.5rem;">Liquidação da diferença de preço (se o quarto novo custar diferente)<br><select id="inn-room-delete-settlement" style="width:100%;margin-top:0.25rem;padding:0.5rem;border-radius:8px;background:#0F172A;color:#F8FAFC;border:1px solid rgba(255,255,255,0.15);"><option value="none">Sem diferença</option><option value="pix">Pix</option><option value="manual">Manual</option></select></label>' +
        '<label style="display:block;font-size:0.85rem;color:#CBD5E1;margin-top:0.5rem;">Detalhe da liquidação (se houver)<br><input id="inn-room-delete-settlement-note" type="text" placeholder="Ex.: cliente pagou R$ 100 de diferença via Pix" style="width:100%;margin-top:0.25rem;padding:0.5rem;border-radius:8px;background:#0F172A;color:#F8FAFC;border:1px solid rgba(255,255,255,0.15);"></label>' +
        '<label style="display:block;font-size:0.85rem;color:#CBD5E1;margin-top:0.5rem;">Motivo (obrigatório, mínimo 5 caracteres)<br><input id="inn-room-delete-reason" type="text" placeholder="Ex.: quarto criado por engano, o certo é o novo" style="width:100%;margin-top:0.25rem;padding:0.5rem;border-radius:8px;background:#0F172A;color:#F8FAFC;border:1px solid rgba(255,255,255,0.15);"></label>' +
        '<p class="gp-muted" id="inn-room-action-error" style="margin:0.5rem 0 0;color:#F87171;font-size:0.85rem;"></p>' +
        '<div style="display:flex;gap:0.5rem;margin-top:0.75rem;">' +
          '<button type="button" class="btn btn--danger btn--sm" id="inn-room-action-confirm"' + (targetRooms.length ? '' : ' disabled') + '>Abrir realocação das ' + reservations.length + ' reserva' + (reservations.length > 1 ? 's' : '') + '</button>' +
          '<button type="button" class="btn btn--secondary btn--sm" id="inn-room-action-cancel">Cancelar</button>' +
        '</div>' +
        '<p style="margin:0.5rem 0 0;color:#94A3B8;font-size:0.8rem;">Depois de abrir, as solicitações aparecem na aba Hospedagens vendidas (pedido → decisão). A execução depende da confirmação do cliente (Decisão 39 — fluxo pendente de desenho) e continua bloqueada no painel.</p>' +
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
                rows.filter(function (row) { return !row.blocked && (row.seats_available || 0) >= (r.seats || 1); })
                  .map(function (row) { return '<option value="' + escHtml(row.unit_id) + '">' + escHtml(row.unit_label || 'Unidade') + ' (' + (row.seats_available || 0) + ' vagas livres)</option>'; }).join('');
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
        '<div class="allocation-box" style="margin-top:0.75rem;border-color:rgba(16,185,129,0.4);">' +
          '<h4 style="margin:0 0 0.5rem;font-size:0.95rem;color:#F8FAFC;">Realocação aberta e aprovada — ' + opened + ' reserva' + (opened > 1 ? 's' : '') + '</h4>' +
          '<p style="margin:0 0 0.5rem;color:#94A3B8;font-size:0.85rem;">As reservas saem do quarto "' + escHtml(roomName || 'Quarto') + '" para o quarto novo quando a troca for executada. A execução depende da confirmação do cliente (Decisão 39 — fluxo pendente de desenho) e continua bloqueada no painel. Depois de executadas, o quarto "' + escHtml(roomName || 'Quarto') + '" fica sem reservas e o botão "Apagar quarto" libera a exclusão.</p>' +
          '<p style="margin:0;color:#94A3B8;font-size:0.85rem;">Acompanhe em Hospedagens vendidas → ficha da reserva.</p>' +
          '<div style="display:flex;gap:0.5rem;margin-top:0.75rem;"><button type="button" class="btn btn--secondary btn--sm" id="inn-room-action-close">Fechar</button></div>' +
        '</div>';
      document.getElementById('inn-room-action-close').addEventListener('click', function () { box.innerHTML = ''; });
      adminToast('Realocação aberta e aprovada para ' + opened + ' reserva(s).', 'success');
    });
  }

  // Preenche select de pousadas na interface de alocação
  function populateAllocationInnsSelect() {
    var selectEl = document.getElementById('alloc-inn-select');
    if (!selectEl) return;
    selectEl.innerHTML = '<option value="">-- Selecione a pousada --</option>' +
      state.inns.map(function (inn) {
        return '<option value="' + inn.id + '">' + (inn.display_name || inn.name) + ' (' + (inn.city || 'Angra dos Reis') + ')</option>'; if(window.BDC_ADM_CSELECT) window.BDC_ADM_CSELECT.sync(selectEl);
      }).join('');
  }

  // Atualiza as unidades compatíveis na interface de alocação (Etapa 6)
  // Furo 2 + furo 3: as unidades agora vêm da disponibilidade do catálogo
  // (mesma RPC do site do cliente), com o ID real da unidade, vagas livres
  // e o bloqueio do dono. O cadastro só é usado como reserva, e só entram
  // unidades com código do catálogo — sem ele a gravação falharia.
  async function updateCompatibleUnitsSelect() {
    var innId = (document.getElementById('alloc-inn-select') || {}).value;
    var unitSelect = document.getElementById('alloc-unit-select');
    if (!unitSelect) return;

    if (!innId) {
      unitSelect.innerHTML = '<option value="">Selecione primeiro uma pousada...</option>';
      unitSelect.disabled = true;
      return;
    }

    var inn = state.inns.find(function (i) { return String(i.id) === String(innId); });
    if (!inn) return;

    var client = global.AdminAuth && typeof global.AdminAuth.getClient === 'function' ? global.AdminAuth.getClient() : null;
    if (client) {
      try {
        var resAvail = await client.rpc('bdc2027_lodging_availability_by_registration', { p_registration_id: innId });
        if (!resAvail.error && Array.isArray(resAvail.data) && resAvail.data.length > 0) {
          unitSelect.disabled = false;
          unitSelect.innerHTML = '<option value="">-- Selecione a unidade física --</option>' +
            resAvail.data.map(function (row) {
              var blocked = !!row.blocked;
              var seatsFree = row.seats_available || 0;
              // Usável se tem vaga coletiva ou está livre para privativo.
              var isFull = !blocked && seatsFree <= 0 && !row.private_available;
              var disabled = blocked || isFull;
              var label = (row.room_name || 'Quarto') + ' — ' + (row.unit_label || 'Unidade');
              var statusLabel = blocked
                ? ' (Bloqueado — ' + (row.block_reason || 'bloqueio do dono') + ')'
                : (isFull ? ' (LOTADO)' : (seatsFree > 0 ? ' (' + seatsFree + ' vagas livres)' : ' (privativo livre)'));
              // Decisão 22: quem já está naquele quarto, com nomes e
              // preferências — sem isso o Max não decide se a próxima
              // pessoa cabe no mesmo quarto.
              var occupants = state.allocations.filter(function (a) { return String(a.unitId) === String(row.unit_id); });
              var occupantsLabel = occupants.length
                ? ' • Já lá: ' + occupants.map(function (a) {
                    return a.guestName + (sharingModeLabel(a.preference) ? ' (' + sharingModeLabel(a.preference) + ')' : '');
                  }).join(', ')
                : '';
              return '<option value="' + row.unit_id + '" data-name="' + (row.unit_label || row.room_name || 'Quarto') + '" ' + (disabled ? 'disabled' : '') + '>' +
                label + statusLabel + occupantsLabel +
              '</option>';
            }).join('');
          return;
        }
      } catch (err) {
        console.warn('Disponibilidade do catálogo indisponível, usando cadastro:', err);
      }
    }

    // Reserva: cadastro. Não conhece bloqueios do dono nem reservas ativas do
    // site — por isso só é usada quando a RPC não responde.
    var op = inn.operational_details || {};
    if (typeof op === 'string') {
      try { op = JSON.parse(op); } catch (e) { op = {}; }
    }

    var rooms = Array.isArray(op.rooms) ? op.rooms : [];
    var compatibleUnits = [];

    rooms.forEach(function (r) {
      var rUnits = Array.isArray(r.physical_units) ? r.physical_units : [];
      rUnits.forEach(function (u, uIdx) {
        var canonicalId = u.canonical_unit_id;
        if (!canonicalId) return;
        var allocs = state.allocations.filter(function (a) { return String(a.unitId) === String(canonicalId); });
        var cap = r.commercial_capacity || 2;
        var vagasLivres = cap - allocs.length;

        compatibleUnits.push({
          unitId: canonicalId,
          name: u.name || (r.name + ' - Quarto ' + (uIdx + 1)),
          capacity: cap,
          vagasLivres: vagasLivres,
          isFull: vagasLivres <= 0
        });
      });
    });

    unitSelect.disabled = false;
    unitSelect.innerHTML = '<option value="">-- Selecione a unidade física --</option>' +
      compatibleUnits.map(function (cu) {
        var statusLabel = cu.isFull ? ' (LOTADO)' : ' (' + cu.vagasLivres + ' vagas livres)';
        return '<option value="' + cu.unitId + '" data-name="' + cu.name + '" ' + (cu.isFull ? 'disabled' : '') + '>' +
          cu.name + statusLabel +
        '</option>';
      }).join('');
  }

  // Executa a alocação de hóspede(s) (Etapa 6) - Persistência Oficial no Supabase
  async function executeAllocation() {
    var innSelect = document.getElementById('alloc-inn-select');
    var unitSelect = document.getElementById('alloc-unit-select');
    var bookingModeSelect = document.getElementById('alloc-mode-select');

    if (!innSelect || !unitSelect || !bookingModeSelect) return;

    var innId = innSelect.value;
    var unitId = unitSelect.value;
    var bookingMode = bookingModeSelect.value || 'coletivo';
    var selectedOpt = unitSelect.options[unitSelect.selectedIndex];
    var unitName = selectedOpt ? selectedOpt.getAttribute('data-name') : 'Quarto';

    if (!innId || !unitId) {
      if (typeof global.showToast === 'function') global.showToast('Selecione a pousada e a unidade física.', 'error');
      return;
    }

    if (!state.selectedGuestIds.length) {
      if (typeof global.showToast === 'function') global.showToast('Selecione pelo menos um hóspede para alocar.', 'error');
      return;
    }

    var inn = state.inns.find(function (i) { return String(i.id) === String(innId); });
    var innName = inn ? (inn.display_name || inn.name) : 'Pousada';
    // Furo 2: a reserva guarda o ID da pousada no catálogo (app_bdc2027_inns),
    // não o ID do cadastro. O select carrega o ID do cadastro; resolve aqui.
    var catalogInnId = (inn && inn.inn_id) || innId;
    // A unidade também precisa ser o ID do catálogo (UUID). IDs locais do
    // cadastro (ex.: "unit_1_p1") seriam recusados pelo banco.
    var uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRe.test(unitId)) {
      if (typeof global.showToast === 'function') global.showToast('Esta unidade não tem código do catálogo — não é possível alocar.', 'error');
      return;
    }

    var client = global.AdminAuth && typeof global.AdminAuth.getClient === 'function' ? global.AdminAuth.getClient() : null;
    var user = (global.AdminAuth && typeof global.AdminAuth.getUser === 'function') ? global.AdminAuth.getUser() : null;
    var adminEmail = (user && user.email) || 'rotalatina86@gmail.com';

    // Auditoria 12/12/2026: o select fala 'coletivo'/'privativo', mas o
    // banco so aceita 'shared'/'private' (CHECK) — a alocacao era
    // recusada sempre. E a reserva precisa do room_id da unidade
    // nova, senao o gatilho de capacidade recusa a troca de quarto.
    var dbBookingMode = bookingMode === 'privativo' ? 'private' : 'shared';

    if (client) {
      var persistError = null;
      var unitRoomId = null;
      try {
        var unitRes = await client
          .from('app_bdc2027_room_units')
          .select('room_id')
          .eq('id', unitId)
          .maybeSingle();
        if (!unitRes.error && unitRes.data) unitRoomId = unitRes.data.room_id;
      } catch (errUnit) { /* sem room_id, o banco recusa troca de quarto */ }
      try {
        for (var i = 0; i < state.selectedGuestIds.length; i++) {
          var guestId = state.selectedGuestIds[i];
          var guest = state.guests.find(function (g) { return g.id === guestId; });
          var reservationId = guest ? (guest.reservationId || guest.id) : guestId;

          // Atualização oficial na tabela app_bdc2027_lodging_reservations (dispara triggers bdc2027_unit_capacity e bdc2027_reservation_history_log)
          var patch = {
            inn_id: catalogInnId,
            unit_id: unitId,
            unit_label: unitName,
            booking_mode: dbBookingMode,
            unit_assignment_pending: false,
            notes: 'Alocado via Central Admin por ' + adminEmail
          };
          if (unitRoomId) patch.room_id = unitRoomId;
          var upd = await client
            .from('app_bdc2027_lodging_reservations')
            .update(patch)
            .eq('id', reservationId);
          if (upd.error) { persistError = upd.error; break; }
        }
      } catch (err) {
        persistError = err;
        console.warn('Erro ao persistir alocação no Supabase:', err);
      }
      // Antes o toast de sucesso aparecia mesmo quando a gravação falhava.
      if (persistError) {
        if (typeof global.showToast === 'function') global.showToast('Não foi possível salvar a alocação. Tente novamente.', 'error');
        await loadAllocationDataFromSupabase();
        return;
      }
      await loadAllocationDataFromSupabase();
    }

    state.selectedGuestIds = [];
    if (typeof global.showToast === 'function') {
      global.showToast('Hóspede(s) alocado(s) com sucesso na unidade ' + unitName + '!', 'success');
    }

    renderGuestsList();
    renderAllocationsTable();
    renderAuditLogs();
    updateCompatibleUnitsSelect();
  }

  // Mostra quantas reservas estão aguardando pagamento: elas não entram na
  // lista de hóspedes até o pedido ser confirmado (furo 1).
  function renderUnpaidNote() {
    var listEl = document.getElementById('alloc-guests-list');
    if (!listEl) return;
    var noteEl = document.getElementById('alloc-unpaid-note');
    if (!state.unpaidPendingCount) {
      if (noteEl) noteEl.remove();
      return;
    }
    if (!noteEl) {
      noteEl = document.createElement('p');
      noteEl.id = 'alloc-unpaid-note';
      noteEl.className = 'gp-muted';
      noteEl.style.cssText = 'margin:0.25rem 0 0;font-size:0.8rem;';
      listEl.parentNode.insertBefore(noteEl, listEl.nextSibling);
    }
    noteEl.textContent = 'Aguardando pagamento: ' + state.unpaidPendingCount + ' reserva(s) — entram na lista quando o pedido for confirmado.';
  }

  // Renderiza a lista de hóspedes para seleção
  function renderGuestsList() {
    var listEl = document.getElementById('alloc-guests-list');
    var emptyEl = document.getElementById('alloc-guests-empty');
    if (!listEl || !emptyEl) return;

    renderUnpaidNote();

    var q = ((document.getElementById('alloc-guest-search') || {}).value || '').trim().toLowerCase();
    var filtered = state.guests.filter(function (g) {
      if (q && g.name.toLowerCase().indexOf(q) === -1 && (g.email || '').toLowerCase().indexOf(q) === -1) return false;
      return true;
    });

    if (!filtered.length) {
      listEl.hidden = true;
      emptyEl.hidden = false;
      emptyEl.innerHTML = '<p class="gp-muted" style="margin:0;font-size:0.85rem;">Nenhum participante com vaga de hospedagem pendente de alocação no momento.</p>';
      return;
    }

    listEl.hidden = false;
    emptyEl.hidden = true;

    listEl.innerHTML = filtered.map(function (g) {
      var isSelected = state.selectedGuestIds.indexOf(g.id) !== -1;
      var existingAlloc = state.allocations.find(function (a) { return a.guestId === g.id; });
      var allocBadge = existingAlloc
        ? '<span class="gp-status-pill gp-status--approved" style="font-size:0.75rem;">Alocado: ' + existingAlloc.unitName + '</span>'
        : '<span class="gp-status-pill gp-status--corrections" style="font-size:0.75rem;">Pendente de Alocação</span>';
      // Quarto compartilhado (§6.6): mesmo antes da alocação da unidade, o
      // pedido privativo pode já ter acompanhantes declarados.
      var roomShareBtn = (isPrivateBookingMode(g.bookingMode) && g.orderId)
        ? '<button type="button" class="btn btn--secondary btn--sm" data-action="room-share" data-order-id="' + g.orderId + '" style="margin-top:0.5rem;">Ver quarto compartilhado</button>'
        : '';

      return (
        '<div class="guest-card ' + (isSelected ? 'selected' : '') + '" data-guest-id="' + g.id + '">' +
          '<div class="guest-info">' +
            '<strong>' + g.name + '</strong>' +
            '<span>' + (g.email || '—') + ' • Modalidade Comprada: <strong>' + (g.modalidade || 'Coletiva') + '</strong>' +
            (sharingModeLabel(g.preference) ? ' • Preferência: <strong style="color:#38BDF8;">' + sharingModeLabel(g.preference) + '</strong>' : '') +
            '</span>' +
            roomShareBtn +
          '</div>' +
          '<div>' + allocBadge + '</div>' +
        '</div>'
      );
    }).join('');

    listEl.querySelectorAll('.guest-card').forEach(function (card) {
      card.addEventListener('click', function () {
        var gid = card.getAttribute('data-guest-id');
        var idx = state.selectedGuestIds.indexOf(gid);
        if (idx === -1) {
          state.selectedGuestIds.push(gid);
        } else {
          state.selectedGuestIds.splice(idx, 1);
        }
        renderGuestsList();
      });
      card.querySelectorAll('[data-action="room-share"]').forEach(function (btn) {
        btn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          loadRoomShareDetail(btn.getAttribute('data-order-id'), 'room-share-detail-alloc');
        });
      });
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
      return;
    }

    emptyEl.hidden = true;
    tbody.innerHTML = state.allocations.map(function (a) {
      var dt = a.allocatedAt ? new Date(a.allocatedAt).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
      return (
        '<tr>' +
          '<td><strong>' + a.guestName + '</strong><br><span style="color:#94A3B8;font-size:0.75rem;">' + a.guestEmail + '</span></td>' +
          '<td><span class="gp-status-pill ' + (isPrivateBookingMode(a.bookingMode) ? 'gp-status--review' : 'gp-status--approved') + '">' + (isPrivateBookingMode(a.bookingMode) ? 'Privativo' : 'Coletivo') + '</span></td>' +
          '<td>' + a.innName + '</td>' +
          '<td><strong>' + a.unitName + '</strong></td>' +
          '<td>' + dt + '</td>' +
          '<td>' +
            '<div style="display:flex;gap:0.4rem;flex-wrap:wrap;">' +
              (isPrivateBookingMode(a.bookingMode) && a.orderId
                ? '<button type="button" class="btn btn--secondary btn--sm" data-action="room-share" data-alloc-id="' + a.id + '">Quarto compartilhado</button>'
                : '') +
              '<button type="button" class="btn btn--secondary btn--sm" data-action="view-sold-detail" data-alloc-id="' + a.id + '">Ver ficha</button>' +
              '<button type="button" class="btn btn--secondary btn--sm" data-action="transfer-alloc" data-alloc-id="' + a.id + '">Mudar Quarto</button>' +
              '<button type="button" class="btn btn--ghost btn--sm" style="color:#F87171;" data-action="cancel-alloc" data-alloc-id="' + a.id + '">Desalocar</button>' +
            '</div>' +
          '</td>' +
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
        if (typeof global.showToast === 'function') {
          global.showToast('Hóspede ' + alloc.guestName + ' selecionado. Escolha a nova unidade acima e clique em Confirmar.', 'info');
        }
      });
    });

    tbody.querySelectorAll('[data-action="cancel-alloc"]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var allocId = btn.getAttribute('data-alloc-id');
        var alloc = state.allocations.find(function (a) { return a.id === allocId; });
        if (!alloc) return;

        var client = global.AdminAuth && typeof global.AdminAuth.getClient === 'function' ? global.AdminAuth.getClient() : null;
        if (client && alloc.reservationId) {
          try {
            await client
              .from('app_bdc2027_lodging_reservations')
              .update({
                unit_id: null,
                unit_label: null,
                unit_assignment_pending: true,
                notes: 'Desalocado via Central Admin'
              })
              .eq('id', alloc.reservationId);
          } catch (err) {
            console.warn('Erro ao desalocar no Supabase:', err);
          }
          await loadAllocationDataFromSupabase();
        } else {
          var idx = state.allocations.findIndex(function (a) { return a.id === allocId; });
          if (idx !== -1) {
            state.allocations.splice(idx, 1);
            renderAllocationsTable();
            renderGuestsList();
            renderAuditLogs();
            updateCompatibleUnitsSelect();
          }
        }
        if (typeof global.showToast === 'function') global.showToast('Alocação removida.', 'info');
      });
    });
  }

  // Renderiza Histórico de Auditoria de Mudança de Quarto
  function renderAuditLogs() {
    var logsEl = document.getElementById('audit-history-list');
    if (!logsEl) return;

    if (!state.auditLogs.length) {
      logsEl.innerHTML = '<p class="gp-muted" style="margin:0.5rem 0;">Nenhum registro de movimentação de quarto até o momento.</p>';
      return;
    }

    logsEl.innerHTML = state.auditLogs.map(function (log) {
      var dt = log.timestamp ? new Date(log.timestamp).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
      return (
        '<div class="audit-history-item">' +
          '<div class="audit-history-meta">' +
            '<span>' + dt + ' • Por: <strong>' + log.performedBy + '</strong></span>' +
            '<span class="gp-status-pill gp-status--corrections">' + actionText(log.action) + '</span>' +
          '</div>' +
          '<div>' +
            '<strong>' + log.guestName + '</strong>: De <span style="color:#94A3B8;">' + statusText(log.from) + '</span> → Para <strong style="color:#38BDF8;">' + statusText(log.to) + '</strong>' +
          '</div>' +
        '</div>'
      );
    }).join('');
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
    var innSelect = document.getElementById('alloc-inn-select');
    if (innSelect) innSelect.addEventListener('change', updateCompatibleUnitsSelect);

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
