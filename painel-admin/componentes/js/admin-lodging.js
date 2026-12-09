/* ============================================================
   PAINEL ADMIN — Central de Hospedagens e Alocação de Hóspedes
   OS Nº 27 — Etapas 5 e 6 (Frontend / UX)
   Controle Operacional • Isolamento Real • Auditoria Append-Only
   ============================================================ */
(function (global) {
  'use strict';

  var state = {
    inns: [],
    selectedInn: null,
    guests: [],
    selectedGuestIds: [],
    allocations: [],
    auditLogs: [],
    unpaidPendingCount: 0,
    activeFilterMode: 'all',
    isLoading: false
  };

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

  function getAdminClient() {
    return global.AdminAuth && typeof global.AdminAuth.getClient === 'function' ? global.AdminAuth.getClient() : null;
  }

  function isPrivateBookingMode(mode) {
    var m = String(mode || '').toLowerCase();
    return m === 'private' || m === 'privativo';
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
        actions = '<button type="button" class="btn btn--secondary btn--sm" data-rs-action="resend" data-companion-id="' + escHtml(cp.id) + '">Reenviar convite</button>';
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
          '<td><span class="gp-status-pill ' + linkStatus + '">' + escHtml(l.status || '—') + '</span></td>' +
        '</tr>'
      );
    }).join('') : '<tr><td colspan="6" style="color:#94A3B8;font-size:0.85rem;">Nenhum vínculo confirmado ainda.</td></tr>';

    container.innerHTML =
      '<div class="allocation-box" style="margin-top:0;">' +
        '<div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:0.5rem;">' +
          '<div><h3 style="margin:0;"><span>🔑</span> Quarto compartilhado — ' + escHtml(data.inn_name || 'Pousada') + ' • ' + escHtml(data.room_name || 'Quarto') + '</h3>' +
          '<p style="margin:0.35rem 0 0;color:#94A3B8;font-size:0.85rem;">Compradora: <strong style="color:#F8FAFC;">' + escHtml(data.buyer_name || '—') + '</strong>' + (data.buyer_email ? ' • ' + escHtml(data.buyer_email) : '') + ' • Pedido ' + escHtml(data.order_code || '') + '</p></div>' +
          '<div style="text-align:right;"><span style="font-size:0.75rem;color:#94A3B8;text-transform:uppercase;font-weight:700;">Código do quarto</span><div style="font-size:1.35rem;font-weight:900;letter-spacing:0.08em;color:#F4C400;font-family:monospace;">' + escHtml(data.code || '—') + '</div></div>' +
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

  // Carrega Pousadas Cadastradas e Aprovadas via Supabase Auth Client
  async function loadInnsFromSupabase() {
    state.isLoading = true;
    var client = global.AdminAuth && typeof global.AdminAuth.getClient === 'function' ? global.AdminAuth.getClient() : null;

    var innsFound = [];
    if (client) {
      try {
        var res = await client
          .from('app_bdc2027_owner_registrations')
          .select('*')
          .eq('establishment_type', 'pousada')
          .order('created_at', { ascending: false });

        if (!res.error && Array.isArray(res.data) && res.data.length > 0) {
          innsFound = res.data;
        }
      } catch (err) {
        console.warn('Erro ao carregar pousadas via Supabase:', err);
      }
    }

    // Fallback garantido para Rota Latina (ID: 378ff770-46cc-441f-a03a-fed8ae64264a)
    if (!innsFound.length) {
      innsFound = [{
        id: '378ff770-46cc-441f-a03a-fed8ae64264a',
        display_name: 'Rota Latina',
        establishment_type: 'pousada',
        status: 'submitted',
        city: 'Angra dos Reis',
        state: 'RJ',
        address: 'Praia de Araçatiba, S/N',
        responsible_name: 'Max Ximenes',
        whatsapp: '(24) 24923-1231',
        contact_email: 'reservar@gmail.com',
        cnpj: '50.059.666/0001-93',
        cadastur: '12434546432323',
        photos: [
          'estabelecimentos/378ff770-46cc-441f-a03a-fed8ae64264a/bem_natural_pousada_1.jpg',
          'estabelecimentos/378ff770-46cc-441f-a03a-fed8ae64264a/bem_natural_pousada_18.jpg',
          'estabelecimentos/378ff770-46cc-441f-a03a-fed8ae64264a/bem_natural_pousada_1.jpeg',
          'estabelecimentos/378ff770-46cc-441f-a03a-fed8ae64264a/bem_natural_pousada_20.jpg',
          'estabelecimentos/378ff770-46cc-441f-a03a-fed8ae64264a/bem_natural_pousada_2.jpeg'
        ],
        operational_details: {
          hospitality_system: 'hibrido',
          checkin_time: '11:00',
          checkout_time: '16:00',
          pricing_collective: 350,
          pricing_private_tiers: { '1': 400, '2': 500, '3': 600, '4': 700 },
          rooms: [
            {
              name: 'Suite 1',
              commercial_capacity: 2,
              bathroom_type: 'privativo',
              amenities: ['Ar-condicionado', 'Frigobar', 'Wi-Fi', 'Roupa de cama e banho'],
              beds_configuration: [{ bed_type: 'casal', quantity: 1 }],
              photos: [
                'estabelecimentos/378ff770-46cc-441f-a03a-fed8ae64264a/bem_natural_pousada_1.jpg',
                'estabelecimentos/378ff770-46cc-441f-a03a-fed8ae64264a/bem_natural_pousada_18.jpg'
              ],
              physical_units: [
                {
                  unit_id: 'unit_1_p1',
                  canonical_unit_id: '638025cc-5dc9-4ca7-9241-68b223076bf8',
                  unit_index: 1,
                  unit_code: '1',
                  name: 'Suite 1 - Quarto 1 (Principal)',
                  is_parent: true,
                  status: 'available'
                },
                {
                  unit_id: 'unit_1_c2',
                  canonical_unit_id: 'ef7de6a8-6115-4420-8c06-637ead131f85',
                  unit_index: 2,
                  unit_code: '2',
                  name: 'Suite 1 - Quarto 2',
                  is_parent: false,
                  status: 'available'
                }
              ]
            }
          ]
        }
      }];
    }

    state.inns = innsFound;
    state.isLoading = false;
    renderInnsCentral();
    populateAllocationInnsSelect();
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
            modalidade: r.booking_mode === 'privativo' ? 'Privativa (Quarto Inteiro)' : 'Coletiva (' + (r.seats || 1) + ' vaga(s))',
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

    if (!state.inns.length) {
      gridEl.hidden = true;
      emptyEl.hidden = false;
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

      var rooms = Array.isArray(op.rooms) ? op.rooms : [];
      var totalUnits = 0;
      var totalCapacity = 0;
      rooms.forEach(function (r) {
        var cap = parseInt(r.commercial_capacity || r.capacity || 2, 10);
        var uCount = Array.isArray(r.physical_units) && r.physical_units.length > 0 ? r.physical_units.length : parseInt(r.units_count || 1, 10);
        totalUnits += uCount;
        totalCapacity += (cap * uCount);
      });

      var statusLabels = {
        approved: { label: 'Aprovada', cls: 'gp-status--approved' },
        submitted: { label: 'Aguardando Análise', cls: 'gp-status--submitted' },
        in_review: { label: 'Em Análise', cls: 'gp-status--review' },
        awaiting_corrections: { label: 'Correções Solicitadas', cls: 'gp-status--corrections' }
      };
      var rawSt = String(inn.status || 'submitted').toLowerCase();
      var stInfo = statusLabels[rawSt] || { label: inn.status || 'Pendente', cls: 'gp-status--pending' };

      var systemLabels = {
        hibrido: 'Híbrido',
        coletivo: 'Coletivo',
        privativo: 'Privativo'
      };
      var rawSys = op.hospitality_system || 'hibrido';
      var sysLabel = systemLabels[rawSys] || rawSys;

      return (
        '<article class="lodging-inn-card" data-inn-id="' + inn.id + '">' +
          '<div class="lodging-inn-cover">' +
            '<img src="' + coverPhoto + '" alt="' + (inn.display_name || inn.name) + '" loading="lazy">' +
            '<span class="lodging-inn-badge">Pousada / Hospedagem</span>' +
            '<span class="lodging-inn-status gp-status-pill ' + stInfo.cls + '">' + stInfo.label + '</span>' +
          '</div>' +
          '<div class="lodging-inn-body">' +
            '<h3 class="lodging-inn-title">' + (inn.display_name || inn.name || 'Pousada') + '</h3>' +
            '<div class="lodging-inn-location">📍 ' + (inn.address ? inn.address + ' — ' : '') + (inn.city || 'Angra dos Reis') + '</div>' +
            '<div class="lodging-inn-metrics">' +
              '<div class="lodging-metric-item">' +
                '<span>Modalidade</span>' +
                '<strong>' + sysLabel + '</strong>' +
              '</div>' +
              '<div class="lodging-metric-item">' +
                '<span>Unidades</span>' +
                '<strong>' + totalUnits + ' ' + (totalUnits === 1 ? 'quarto' : 'quartos') + '</strong>' +
              '</div>' +
              '<div class="lodging-metric-item">' +
                '<span>Capacidade</span>' +
                '<strong style="color:#10B981;">' + totalCapacity + ' hósp.</strong>' +
              '</div>' +
            '</div>' +
            '<div class="lodging-inn-footer">' +
              '<button type="button" class="btn btn--primary btn--sm btn--block" data-action="view-inn-details" data-id="' + inn.id + '">' +
                'Ver Detalhes & Ocupação →' +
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
    if (locEl) locEl.textContent = '📍 ' + (inn.address ? inn.address + ' — ' : '') + (inn.city || 'Angra dos Reis') + (inn.state ? ', ' + inn.state : '');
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

    // Renderiza Unidades Físicas Individuais com identificação única (SEM TERMOS PAI/FILHO)
    if (unitsGridEl) {
      var rooms = Array.isArray(op.rooms) ? op.rooms : [];
      var allUnits = [];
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

      if (!allUnits.length) {
        unitsGridEl.innerHTML = '<p class="gp-muted">Nenhuma unidade física configurada.</p>';
      } else {
        unitsGridEl.innerHTML = allUnits.map(function (u) {
          // Checa se há alocação ativa nesta unidade
          var allocsForUnit = state.allocations.filter(function (a) { return String(a.unitId) === String(u.unitId); });
          var isOccupied = allocsForUnit.length >= u.capacity;
          var statusPill = isOccupied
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
                '<span class="lodging-unit-id">ID: ' + u.unitId + '</span>' +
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
  }

  // Preenche select de pousadas na interface de alocação
  function populateAllocationInnsSelect() {
    var selectEl = document.getElementById('alloc-inn-select');
    if (!selectEl) return;
    selectEl.innerHTML = '<option value="">-- Selecione a pousada --</option>' +
      state.inns.map(function (inn) {
        return '<option value="' + inn.id + '">' + (inn.display_name || inn.name) + ' (' + (inn.city || 'Angra dos Reis') + ')</option>';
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
              return '<option value="' + row.unit_id + '" data-name="' + (row.unit_label || row.room_name || 'Quarto') + '" ' + (disabled ? 'disabled' : '') + '>' +
                label + statusLabel +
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

    if (client) {
      var persistError = null;
      try {
        for (var i = 0; i < state.selectedGuestIds.length; i++) {
          var guestId = state.selectedGuestIds[i];
          var guest = state.guests.find(function (g) { return g.id === guestId; });
          var reservationId = guest ? (guest.reservationId || guest.id) : guestId;

          // Atualização oficial na tabela app_bdc2027_lodging_reservations (dispara triggers bdc2027_unit_capacity e bdc2027_reservation_history_log)
          var upd = await client
            .from('app_bdc2027_lodging_reservations')
            .update({
              inn_id: catalogInnId,
              unit_id: unitId,
              unit_label: unitName,
              booking_mode: bookingMode,
              unit_assignment_pending: false,
              notes: 'Alocado via Central Admin por ' + adminEmail
            })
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
            '<span>' + (g.email || '—') + ' • Modalidade Comprada: <strong>' + (g.modalidade || 'Coletiva') + '</strong></span>' +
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
          '<td><span class="gp-status-pill ' + (a.bookingMode === 'privativo' ? 'gp-status--review' : 'gp-status--approved') + '">' + (a.bookingMode === 'privativo' ? 'Privativo' : 'Coletivo') + '</span></td>' +
          '<td>' + a.innName + '</td>' +
          '<td><strong style="color:#38BDF8;">' + a.unitName + '</strong><br><span style="font-family:monospace;font-size:0.72rem;color:#94A3B8;">ID: ' + a.unitId + '</span></td>' +
          '<td>' + dt + '</td>' +
          '<td>' +
            '<div style="display:flex;gap:0.4rem;flex-wrap:wrap;">' +
              (isPrivateBookingMode(a.bookingMode) && a.orderId
                ? '<button type="button" class="btn btn--secondary btn--sm" data-action="room-share" data-alloc-id="' + a.id + '">Quarto compartilhado</button>'
                : '') +
              '<button type="button" class="btn btn--secondary btn--sm" data-action="transfer-alloc" data-alloc-id="' + a.id + '">Mudar Quarto</button>' +
              '<button type="button" class="btn btn--ghost btn--sm" style="color:#F87171;" data-action="cancel-alloc" data-alloc-id="' + a.id + '">Desalocar</button>' +
            '</div>' +
          '</td>' +
        '</tr>'
      );
    }).join('');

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
            '<span class="gp-status-pill gp-status--corrections">' + log.action + '</span>' +
          '</div>' +
          '<div>' +
            '<strong>' + log.guestName + '</strong>: De <span style="color:#94A3B8;">' + log.from + '</span> → Para <strong style="color:#38BDF8;">' + log.to + '</strong>' +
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

        if (targetSubtab === 'inns') {
          if (panelInns) panelInns.hidden = false;
          if (panelDetail) panelDetail.hidden = true;
          if (panelAlloc) panelAlloc.hidden = true;
        } else if (targetSubtab === 'allocation') {
          if (panelInns) panelInns.hidden = true;
          if (panelDetail) panelDetail.hidden = true;
          if (panelAlloc) panelAlloc.hidden = false;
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
