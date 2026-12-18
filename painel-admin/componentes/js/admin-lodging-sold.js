/* ============================================================
   PAINEL ADMIN — Central → Hospedagens vendidas (Fase 1, 10/12/2026)
   ------------------------------------------------------------
   A sub-aba Hospedagens vendidas mostra as compras confirmadas COM
   hospedagem, só leitura, via as RPCs de admin:
   - bdc2027_admin_lodging_sold_list (lista + busca + filtro)
   - bdc2027_admin_lodging_sold_detail (ficha completa)
   Filtro: pedidos confirmed/partially_paid + reservas
   confirmed/checked_in. Sem o gateway, mostra 0 linhas — e isso é
   o correto: a lista só enche quando o gateway confirmar a primeira
   compra. O crédito interno de R$ 350 nunca aparece aqui. A ficha
   reaproveita a ficha de quarto compartilhado que a Central já tem
   (AdminLodging.loadRoomShareDetail → bdc2027_admin_room_share).
   Padrão mobile igual ao de Contas/Formulário/Ingresso: caixas
   auto-fit (2 colunas) + coluna Participante fixa (sticky).
   ============================================================ */
(function (global) {
  'use strict';

  var state = {
    items: [],
    total: 0,
    metrics: null,
    selected: null,
    detail: null,
    loading: false
  };

  var PAGE_LIMIT = 100;

  function $(id) { return document.getElementById(id); }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Nome em duas partes para a coluna fixa no mobile: "nome + 1o sobrenome"
  // na primeira linha e o restante na segunda. No desktop as partes ficam
  // inline, sem quebra. Replica de admin-customers.js / admin-ticket.js
  // (cada arquivo é um IIFE próprio).
  function splitNameForMobile(name) {
    var parts = String(name || '—').split(/\s+/).filter(function (w) { return w; });
    if (!parts.length) return escapeHtml('—');
    if (parts.length <= 2) return escapeHtml(parts.join(' '));
    return '<span class="customer-name-first">' + escapeHtml(parts.slice(0, 2).join(' ')) + '</span> ' +
      '<span class="customer-name-rest">' + escapeHtml(parts.slice(2).join(' ')) + '</span>';
  }

  function enhanceSelects(scope) { if (window.BDC_ADM_CSELECT) window.BDC_ADM_CSELECT.setupAll(scope || document); }
  function statusText(raw) { var m={linked:'Vinculado',pending:'Aguardando',confirmed:'Confirmada',checked_in:'Check-in feito',cancelled:'Cancelada',canceled:'Cancelada',approved:'Aprovada',submitted:'Aguardando análise',in_review:'Em análise',awaiting_corrections:'Correções solicitadas',active:'Ativo',blocked:'Bloqueado',maintenance:'Manutenção',private:'Privativo',collective:'Coletivo',coletivo:'Coletivo',privativo:'Privativo'}; var k=String(raw||'').toLowerCase(); return m[k]||(raw?String(raw).replace(/_/g,' '):'—'); }
  function actionText(raw) { var m={allocate:'Alocação',allocated:'Alocação',deallocate:'Desalocação',transfer:'Troca de quarto',move:'Troca de quarto',change_inn:'Troca de pousada',cancel:'Cancelamento',block:'Bloqueio',unblock:'Desbloqueio'}; var k=String(raw||'').toLowerCase(); return m[k]||statusText(raw); }
  function getClient() {
    if (!global.AdminAuth || typeof global.AdminAuth.getClient !== 'function') return null;
    try { return global.AdminAuth.getClient(); } catch (e) { return null; }
  }

  function errorText(error, fallback) {
    if (!error) return fallback;
    var msg = error.message || error.details || error.hint || fallback;
    if (error.code === '42501') return 'Acesso negado: esta operação exige permissão administrativa ativa.';
    if (error.code === 'P0002') return 'Registro não encontrado.';
    return msg;
  }

  async function callRpc(name, params) {
    var client = getClient();
    if (!client) throw new Error('Sessão administrativa indisponível. Entre novamente no painel.');
    var res = await client.rpc(name, params || {});
    if (res && res.error) throw res.error;
    return res ? res.data : null;
  }

  function formatDate(value) {
    if (!value) return '—';
    // Data só com dia (YYYY-MM-DD, ex. check_in_date 2027-05-14) não pode
    // passar por new Date(): meia-noite UTC vira o dia anterior (13/05)
    // em America/Sao_Paulo. Exibir como está; timestamp com hora segue
    // o caminho normal. Mesmo padrão de cliente-area.js (11/12/2026).
    var dayOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value).trim());
    if (dayOnly) return dayOnly[3] + '/' + dayOnly[2] + '/' + dayOnly[1];
    var date = new Date(value);
    if (isNaN(date.getTime())) return String(value);
    try {
      return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
    } catch (e) {
      return date.toLocaleDateString();
    }
  }

  function modeLabel(mode) {
    var m = String(mode || '').toLowerCase();
    if (m === 'private' || m === 'privativo') return 'Privativo';
    if (m === 'shared' || m === 'coletivo') return 'Coletivo';
    return statusText(mode);
  }

  function sharingLabel(mode) {
    var m = String(mode || '').toLowerCase();
    if (m === 'female') return 'Feminino';
    if (m === 'male') return 'Masculino';
    if (m === 'mixed') return 'Misto';
    return statusText(mode);
  }

  function statusBadge(item) {
    if (!item) return '—';
    if (item.status === 'checked_in') return '<span class="gp-status-pill gp-status--approved">Check-in feito</span>';
    if (item.status === 'confirmed') return '<span class="gp-status-pill gp-status--approved">Confirmada</span>';
    if (item.status === 'hold') return '<span class="gp-status-pill gp-status--corrections">Aguardando quitação</span>';
    return '<span class="gp-status-pill gp-status--corrections">' + escapeHtml(statusText(item.status)) + '</span>';
  }

  function setMetrics(metrics) {
    var m = metrics || {};
    var total = $('lodging-sold-metric-total');
    var confirmed = $('lodging-sold-metric-confirmed');
    var checkedIn = $('lodging-sold-metric-checked-in');
    var pending = $('lodging-sold-metric-pending');
    if (total) total.textContent = String(m.total != null ? m.total : state.total);
    if (confirmed) confirmed.textContent = String(m.confirmed != null ? m.confirmed : 0);
    if (checkedIn) checkedIn.textContent = String(m.checked_in != null ? m.checked_in : 0);
    if (pending) pending.textContent = String(m.pending != null ? m.pending : 0);
  }

  function renderRows() {
    var tbody = $('lodging-sold-tbody');
    var emptyEl = $('lodging-sold-empty');
    if (!tbody || !emptyEl) return;

    if (!state.items.length) {
      tbody.innerHTML = '';
      emptyEl.hidden = false;
      return;
    }

    emptyEl.hidden = true;
    tbody.innerHTML = state.items.map(function (item) {
      var dates = '<span class="sold-dates">' + formatDate(item.check_in_date) + ' → ' + formatDate(item.check_out_date) + '</span>' +
        '<span class="sold-meta">' + escapeHtml(item.checkin_time || '—') + ' → ' + escapeHtml(item.checkout_time || '—') + '</span>';
      var innRoom = '<strong>' + escapeHtml(item.inn_name || 'Pousada') + '</strong>' +
        '<span class="sold-meta">' + escapeHtml(item.room_name || '—') +
        (item.unit_label ? ' • ' + escapeHtml(item.unit_label) : '') + '</span>';
      var pendingBadge = item.unit_assignment_pending
        ? '<span class="gp-status-pill gp-status--corrections sold-pending">Aguardando alocação</span>'
        : '';
      var actions = '<div class="sold-row-actions">' +
        '<button type="button" class="btn btn--secondary btn--sm" data-action="sold-detail" data-reservation-id="' + escapeHtml(item.reservation_id) + '">Ver ficha</button>' +
        '<button type="button" class="btn btn--secondary btn--sm" data-action="sold-change-inn" data-reservation-id="' + escapeHtml(item.reservation_id) + '">Trocar de pousada</button>' +
        (item.unit_assignment_pending
          ? '<button type="button" class="btn btn--primary btn--sm" data-action="sold-allocate" data-reservation-id="' + escapeHtml(item.reservation_id) + '" data-guest="' + escapeHtml(item.buyer_name || item.buyer_email || '') + '">Alocar</button>'
          : '') +
        '</div>';
      return (
        '<tr>' +
          '<td><strong class="customer-name">' + splitNameForMobile(item.buyer_name) + '</strong>' +
            '<span class="sold-meta sold-email">' + escapeHtml(item.buyer_email || '—') + '</span></td>' +
          '<td>' + innRoom + pendingBadge + '</td>' +
          '<td>' + dates + '</td>' +
          '<td>' + escapeHtml(modeLabel(item.booking_mode)) + '</td>' +
          '<td class="sold-nowrap">' + escapeHtml(item.order_code || '—') + '</td>' +
          '<td>' + statusBadge(item) + '</td>' +
          '<td>' + actions + '</td>' +
        '</tr>'
      );
    }).join('');

    tbody.querySelectorAll('[data-action="sold-detail"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openDetail(btn.getAttribute('data-reservation-id'));
      });
    });
    tbody.querySelectorAll('[data-action="sold-change-inn"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        // Decisão 34: o botão fica na linha da reserva. Abre a ficha e
        // já abre a troca de pousada.
        openDetail(btn.getAttribute('data-reservation-id')).then(function () {
          openInnChangeModal();
        });
      });
    });
    tbody.querySelectorAll('[data-action="sold-allocate"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        // Decisão 30: o botão "Alocar" leva direto para a alocação
        // dela na Central, com o hóspede já localizado na busca.
        if (global.AdminLodging && typeof global.AdminLodging.openAllocationForGuest === 'function') {
          global.AdminLodging.openAllocationForGuest(btn.getAttribute('data-guest') || '');
        }
      });
    });
  }

  async function load() {
    if (state.loading) return;
    state.loading = true;
    var searchEl = $('lodging-sold-search');
    var modeEl = $('lodging-sold-mode');
    var statusEl = $('lodging-sold-status');
    try {
      var data = await callRpc('bdc2027_admin_lodging_sold_list', {
        p_search: searchEl ? searchEl.value : null,
        p_mode: modeEl ? modeEl.value : null,
        p_status: statusEl ? statusEl.value : null,
        p_limit: PAGE_LIMIT,
        p_offset: 0
      });
      state.items = Array.isArray(data && data.rows) ? data.rows : [];
      state.total = (data && data.total) || 0;
      state.metrics = (data && data.metrics) || null;
      setMetrics(state.metrics);
      renderRows();
    } catch (err) {
      console.warn('Hospedagens vendidas indisponíveis:', err);
      state.items = [];
      state.total = 0;
      setMetrics(null);
      renderRows();
      var emptyEl = $('lodging-sold-empty');
      if (emptyEl) {
        emptyEl.hidden = false;
        emptyEl.innerHTML = '<h4>Não foi possível carregar</h4>' +
          '<p>' + escapeHtml(errorText(err, 'Erro no servidor.')) + '</p>';
      }
    } finally {
      state.loading = false;
    }
  }

  function formatMoney(value) {
    var n = Number(value || 0);
    try { return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
    catch (e) { return 'R$ ' + n.toFixed(2).replace('.', ','); }
  }
  function formatDateTime(value) {
    if (!value) return '—';
    var d = new Date(value);
    if (isNaN(d.getTime())) return String(value);
    return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  function cadasturLabel(data) {
    var status = String(data.cadastur_status || '').toLowerCase();
    var label = status === 'ativo' ? 'Ativo / regular' : status === 'inativo' ? 'Inativo / em regularização' : status === 'nao_possui' ? 'Não possui' : 'Não informado';
    return (data.cadastur_number ? data.cadastur_number + ' · ' : '') + label;
  }
  function paymentLabel(data) {
    if (String(data.order_status || '') === 'cancelled') return 'Pedido cancelado';
    if (Number(data.payment_pending || 0) > 0) return 'Pagamento parcial / aguardando quitação';
    if (String(data.order_status || '') === 'confirmed' || String(data.status || '') === 'confirmed' || String(data.status || '') === 'checked_in') return 'Reserva confirmada';
    return statusText(data.order_status || data.status);
  }
  function receiptFact(label, value) {
    return '<div><dt>' + escapeHtml(label) + '</dt><dd>' + escapeHtml(value == null || value === '' ? '—' : value) + '</dd></div>';
  }
  function receiptHtml(data) {
    var occupants = Array.isArray(data.receipt_occupants) && data.receipt_occupants.length ? data.receipt_occupants : (Array.isArray(data.occupants) ? data.occupants : []);
    var nights = Math.max(0, Math.round((new Date(data.check_out_date) - new Date(data.check_in_date)) / 86400000));
    var address = [data.inn_address, data.inn_city, data.inn_state].filter(Boolean).join(' · ');
    var lodgingValue = Number(data.lodging_total || 0) > 0 ? formatMoney(data.lodging_total) : 'Inclusa no pacote';
    var occupantsRows = occupants.length ? occupants.map(function (oc) {
      return '<tr><td><strong>' + escapeHtml(oc.full_name || '—') + '</strong>' + (oc.is_buyer ? ' <span>Comprador</span>' : (oc.is_companion ? ' <span>Acompanhante</span>' : '')) + '</td><td>' + escapeHtml(oc.bus_boarding ? String(oc.bus_boarding).toUpperCase() : '—') + '</td></tr>';
    }).join('') : '<tr><td colspan="2">Ocupantes ainda não nomeados.</td></tr>';
    var qrText = 'Rota Latina | Comprovante de reserva | ' + (data.verification_code || '') + ' | Pedido ' + (data.order_code || '') + ' | ' + (data.inn_name || '') + ' | ' + formatDate(data.check_in_date) + ' a ' + formatDate(data.check_out_date);
    return '<article class="lodging-receipt">' +
      '<header class="lodging-receipt-head"><div><span>Rota Latina · Bachatas do Caribe 2027</span><h2>Comprovante de reserva de hospedagem</h2><p>Araçatiba, Ilha Grande · Angra dos Reis/RJ · 14 a 16 de maio de 2027</p></div>' +
      '<div class="lodging-receipt-qr" data-receipt-qr="' + escapeHtml(qrText) + '"></div></header>' +
      '<div class="lodging-receipt-code"><span>Código de verificação</span><strong>' + escapeHtml(data.verification_code || '—') + '</strong><span>Emitido em ' + escapeHtml(formatDateTime(data.issued_at)) + '</span></div>' +
      '<section><h3>Hospedagem</h3><dl class="lodging-receipt-facts">' +
        receiptFact('Pousada', data.inn_name) + receiptFact('Razão social', data.inn_legal_name) +
        receiptFact('CNPJ / documento', data.inn_document_number) + receiptFact('CADASTUR', cadasturLabel(data)) +
        receiptFact('Alvará municipal', data.municipal_license) + receiptFact('Endereço', address) +
        receiptFact('Responsável', [data.responsible_name, data.responsible_role].filter(Boolean).join(' · ')) +
        receiptFact('Contato da pousada', [data.inn_whatsapp, data.inn_email].filter(Boolean).join(' · ')) +
      '</dl></section>' +
      '<section><h3>Reserva</h3><dl class="lodging-receipt-facts">' +
        receiptFact('Cliente / comprador', data.buyer_name) + receiptFact('Pedido', data.order_code) +
        receiptFact('Data da compra', formatDateTime(data.order_created_at)) + receiptFact('Pacote', data.package_name) +
        receiptFact('Check-in', formatDate(data.check_in_date) + ' · a partir das ' + (data.checkin_time || '11:00')) +
        receiptFact('Check-out', formatDate(data.check_out_date) + ' · até às ' + (data.checkout_time || '16:00')) +
        receiptFact('Período', nights + (nights === 1 ? ' noite' : ' noites')) +
        receiptFact('Quarto', [data.room_name, data.unit_label].filter(Boolean).join(' · ')) +
        receiptFact('Modalidade', modeLabel(data.booking_mode) + (data.sharing_mode ? ' · ' + sharingLabel(data.sharing_mode) : '')) +
        receiptFact('Vagas da reserva', data.seats) + receiptFact('Situação', statusText(data.status)) +
        receiptFact('Pagamento', paymentLabel(data)) + receiptFact('Hospedagem no pedido', lodgingValue) +
        receiptFact('Total do pedido', formatMoney(data.order_total)) +
        receiptFact('Pago / pendente', formatMoney(data.payment_paid) + ' / ' + formatMoney(data.payment_pending)) +
      '</dl></section>' +
      '<section><h3>Ocupantes</h3><div class="lodging-receipt-table-wrap"><table class="lodging-receipt-table"><thead><tr><th>Nome</th><th>Ônibus</th></tr></thead><tbody>' + occupantsRows + '</tbody></table></div></section>' +
      '<section><h3>Organização</h3><dl class="lodging-receipt-facts">' +
        receiptFact('Organizador', 'Maximiliano Salvador Ximenes de Freitas · MEI') +
        receiptFact('CNPJ', '45.073.560/0001-04') + receiptFact('Contato', 'contato@rotalatina.com.br') +
        receiptFact('Evento', 'Bachatas do Caribe 2027 · 14 a 16/05/2027') +
      '</dl></section>' +
      '<p class="lodging-receipt-note">Documento gerado pelo sistema de reservas da Rota Latina a partir dos dados do pedido e do cadastro do estabelecimento. CNPJ, CADASTUR e alvará são os informados no cadastro da pousada. Em caso de dúvida, confirme pelo código de verificação com a organização.</p>' +
      '<div class="lodging-receipt-signatures"><div><span></span><strong>Rota Latina</strong><small>Organização do evento</small></div><div><span></span><strong>' + escapeHtml(data.responsible_name || data.inn_name || 'Responsável pela pousada') + '</strong><small>Responsável pela hospedagem</small></div></div>' +
    '</article>';
  }
  function receiptCoverHtml(receipts) {
    var rows = receipts.slice().sort(function (a, b) {
      return String(a.inn_name || '').localeCompare(String(b.inn_name || '')) || String(a.buyer_name || '').localeCompare(String(b.buyer_name || ''));
    }).map(function (data) {
      var occupants = Array.isArray(data.receipt_occupants) ? data.receipt_occupants : [];
      var bus = occupants.map(function (o) { return o.bus_boarding ? String(o.bus_boarding).toUpperCase() : ''; }).filter(Boolean);
      return '<tr><td><strong>' + escapeHtml(data.inn_name || '—') + '</strong><span>' + escapeHtml(cadasturLabel(data)) + '</span></td><td>' + escapeHtml(data.buyer_name || '—') + '<span>' + occupants.length + ' ocupante(s)</span></td><td>' + escapeHtml(bus.length ? bus.join(', ') : '—') + '</td><td>' + escapeHtml(formatDate(data.check_in_date) + ' → ' + formatDate(data.check_out_date)) + '</td><td>' + escapeHtml(data.order_code || '—') + '<span>' + escapeHtml(data.verification_code || '') + '</span></td></tr>';
    }).join('');
    return '<article class="lodging-receipt lodging-receipt-cover"><header class="lodging-receipt-head"><div><span>Rota Latina · Bachatas do Caribe 2027</span><h2>Reservas de hospedagem do grupo</h2><p>Araçatiba, Ilha Grande · Angra dos Reis/RJ · 14 a 16 de maio de 2027</p></div></header>' +
      '<p class="lodging-receipt-note">Relação emitida em ' + escapeHtml(formatDateTime(new Date().toISOString())) + ' com ' + receipts.length + ' reserva(s). Os comprovantes individuais vêm nas páginas seguintes.</p>' +
      '<div class="lodging-receipt-table-wrap"><table class="lodging-receipt-table"><thead><tr><th>Pousada / CADASTUR</th><th>Comprador</th><th>Ônibus</th><th>Período</th><th>Pedido / verificação</th></tr></thead><tbody>' + rows + '</tbody></table></div></article>';
  }
  function renderReceiptQrs(scope) {
    scope.querySelectorAll('[data-receipt-qr]').forEach(function (el) {
      if (typeof global.qrcode !== 'function') { el.textContent = 'QR indisponível'; return; }
      try { var qr = global.qrcode(0, 'M'); qr.addData(el.getAttribute('data-receipt-qr')); qr.make(); el.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2 }); }
      catch (e) { el.textContent = 'QR indisponível'; }
    });
  }
  function showReceipts(receipts, batch) {
    var box = $('lodging-receipt-print');
    if (!box || !receipts.length) return;
    box.hidden = false;
    box.innerHTML = '<div class="lodging-receipt-toolbar"><strong>' + (batch ? 'Comprovantes da lista' : 'Comprovante de reserva') + '</strong><div><button type="button" class="btn btn--primary btn--sm" id="btn-lodging-receipt-print">Imprimir / salvar PDF</button><button type="button" class="btn btn--secondary btn--sm" id="btn-lodging-receipt-close">Fechar</button></div></div>' +
      '<div class="lodging-receipt-pages">' + (batch ? receiptCoverHtml(receipts) : '') + receipts.map(receiptHtml).join('') + '</div>';
    renderReceiptQrs(box);
    document.body.classList.add('lodging-receipt-open');
    $('btn-lodging-receipt-close').addEventListener('click', function () { box.hidden = true; box.innerHTML = ''; document.body.classList.remove('lodging-receipt-open'); });
    $('btn-lodging-receipt-print').addEventListener('click', function () { window.print(); });
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  async function printReceipt(reservationId) {
    var data = await callRpc('bdc2027_admin_lodging_receipt', { p_reservation_id: reservationId });
    showReceipts([data], false);
  }
  async function printReceiptBatch() {
    if (!state.items.length) return;
    var receipts = []; var skipped = 0;
    for (var i = 0; i < state.items.length; i++) {
      try {
        receipts.push(await callRpc('bdc2027_admin_lodging_receipt', { p_reservation_id: state.items[i].reservation_id }));
      } catch (err) { skipped++; }
    }
    if (!receipts.length) throw new Error('Nenhum comprovante disponível na lista (canceladas ou sem pagamento confirmado ficam fora).');
    showReceipts(receipts, true);
    if (skipped) window.alert(skipped + ' reserva(s) fora do lote: cancelada ou sem pagamento confirmado.');
  }

  function renderDetail(data) {
    var container = $('lodging-sold-detail');
    if (!container) return;
    state.detail = data;
    var occupants = Array.isArray(data.occupants) ? data.occupants : [];
    var prefs = Array.isArray(data.preferences) ? data.preferences : [];
    var items = Array.isArray(data.order_items) ? data.order_items : [];
    var history = Array.isArray(data.history) ? data.history : [];

    // Fase 2 — botões de ação (Decisões 6/7, 8). "Trocar de quarto"
    // move a reserva inteira e atualiza o código junto; "Bloquear quarto"
    // só vale para quarto livre. O "Avisar pousada" (2º aviso manual,
    // Decisões 9 e 10) não existe mais: desde 11/12/2026 os nomes vão
    // para a pousada sozinhos na venda (regra geral de Max) — o botão
    // era mais uma ilha. "Cancelar compradora (manter código)" só aparece
    // quando há acompanhantes vinculados (Decisão 4): cancela só ela, o
    // quarto continua reservado e o código continua vivo. Sem
    // acompanhantes, não há cancelamento de pedido por aqui — o caminho
    // normal (bdc2027_admin_cancel_reservation) libera a unidade.
    var linkedCompanions = (data.room_share && Array.isArray(data.room_share.companions))
      ? data.room_share.companions.filter(function (c) { return String(c.status || '') === 'linked'; }) : [];
    var showCancelBuyer = linkedCompanions.length > 0 && String(data.order_status || '') !== 'cancelled';
    var actionsHtml = '<div class="sold-detail-actions">' +
      '<button type="button" class="btn btn--primary btn--sm" id="btn-sold-receipt">Comprovante de reserva</button>' +
      '<button type="button" class="btn btn--secondary btn--sm" id="btn-sold-move">Trocar de quarto</button>' +
      '<button type="button" class="btn btn--secondary btn--sm" id="btn-sold-change-inn">Trocar de pousada</button>' +
      (data.unit_id ? '<button type="button" class="btn btn--secondary btn--sm" id="btn-sold-block">Bloquear quarto</button>' : '') +
      (showCancelBuyer ? '<button type="button" class="btn btn--secondary btn--sm" id="btn-sold-cancel-buyer">Cancelar compradora (manter código)</button>' : '') +
    '</div>' +
    '<div id="lodging-sold-action"></div>';

    var occupantsHtml = occupants.length ? occupants.map(function (oc) {
      return '<tr>' +
        '<td><strong>' + escapeHtml(oc.full_name || '—') + '</strong>' +
          (oc.is_buyer ? ' <span class="sold-role">Comprador</span>' : '') +
          '<span class="sold-meta">' + escapeHtml(oc.email || '—') + (oc.phone ? ' • ' + escapeHtml(oc.phone) : '') + '</span></td>' +
        '<td class="sold-code">' + escapeHtml(oc.short_code || '—') + '</td>' +
      '</tr>';
    }).join('') : '<tr><td colspan="2" class="sold-muted-cell">Nenhum participante vinculado a este pedido.</td></tr>';

    var prefsHtml = prefs.length ? prefs.map(function (p) {
      return '<span class="sold-line-item">' +
        'Preferência: <strong>' + escapeHtml(sharingLabel(p.desired_sharing_mode)) + '</strong>' +
        (p.partner_with ? ' • com ' + escapeHtml(p.partner_with) : '') +
      '</span>';
    }).join(' ') : '<span class="sold-muted">Sem preferência registrada.</span>';

    var itemsHtml = items.length ? items.map(function (it) {
      return '<span class="sold-line-item">' +
        escapeHtml(it.package_name || it.addon_name || it.description || it.type) +
        (it.quantity > 1 ? ' × ' + Number(it.quantity) : '') + '</span>';
    }).join(' ') : '<span class="sold-muted">Sem itens.</span>';

    var historyHtml = history.length ? history.slice(0, 10).map(function (h) {
      var dt = h.created_at ? new Date(h.created_at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
      return '<div class="audit-history-item"><div class="audit-history-meta"><span>' + dt + ' • Por: <strong>' + escapeHtml(h.actor_label || '—') + '</strong></span><span class="gp-status-pill gp-status--corrections">' + escapeHtml(actionText(h.action)) + '</span></div><div>De <span>' + escapeHtml(statusText(h.from_status)) + '</span> → Para <strong>' + escapeHtml(statusText(h.to_status)) + '</strong></div></div>';
    }).join('') : '<p class="sold-muted">Nenhum registro de movimentação.</p>';

    container.innerHTML =
      '<div class="allocation-box sold-detail-card">' +
        '<div class="sold-detail-head">' +
          '<div><span class="sold-eyebrow">Ficha da reserva</span><h3>' + escapeHtml(data.buyer_name || '—') + '</h3>' +
          '<p class="sold-detail-meta">Pedido ' + escapeHtml(data.order_code || '—') + ' • Pacote ' + escapeHtml(data.package_name || '—') + ' • Hospedagem ' + escapeHtml(data.lodging_source === 'adicional' ? 'comprada como adicional' : 'inclusa no pacote') + '</p>' +
          (String(data.order_status || '') === 'cancelled' ? '<p class="sold-detail-alert"><span class="gp-status-pill gp-status--rejected">Compradora cancelada — quarto e código mantidos</span></p>' : '') + '</div>' +
          '<button type="button" class="btn btn--secondary btn--sm" id="btn-lodging-sold-detail-close">Fechar ficha</button>' +
        '</div>' +
        '<dl class="sold-detail-facts">' +
          '<div><dt>Pousada</dt><dd>' + escapeHtml(data.inn_name || '—') + '</dd></div>' +
          '<div><dt>Quarto</dt><dd>' + escapeHtml(data.room_name || '—') + (data.unit_label ? ' • ' + escapeHtml(data.unit_label) : '') + '</dd></div>' +
          '<div><dt>Modo</dt><dd>' + escapeHtml(modeLabel(data.booking_mode)) + '</dd></div>' +
          '<div><dt>Datas</dt><dd>' + formatDate(data.check_in_date) + ' → ' + formatDate(data.check_out_date) + '</dd></div>' +
          '<div><dt>Horários</dt><dd>' + escapeHtml(data.checkin_time || '—') + ' / ' + escapeHtml(data.checkout_time || '—') + '</dd></div>' +
          '<div><dt>Vagas</dt><dd>' + Number(data.seats || 1) + '</dd></div>' +
        '</dl>' +
        actionsHtml +
        '<h4 class="sold-section-title">Ocupantes</h4>' +
        '<div class="allocations-table-wrap"><table class="allocations-table"><thead><tr><th>Ocupante</th><th>Código curto</th></tr></thead><tbody>' + occupantsHtml + '</tbody></table></div>' +
        '<h4 class="sold-section-title">Preferência de compartilhamento</h4>' +
        '<div class="sold-line-list">' + prefsHtml + '</div>' +
        '<h4 class="sold-section-title">Itens do pedido</h4>' +
        '<div class="sold-line-list">' + itemsHtml + '</div>' +
        '<h4 class="sold-section-title">Quarto compartilhado</h4>' +
        '<div id="lodging-sold-room-share"><p class="sold-muted">Carregando…</p></div>' +
        '<h4 class="sold-section-title">Histórico da reserva</h4>' +
        '<div class="audit-history-list">' + historyHtml + '</div>' +
      '</div>';

    var closeBtn = $('btn-lodging-sold-detail-close');
    if (closeBtn) closeBtn.addEventListener('click', function () { container.innerHTML = ''; state.selected = null; state.detail = null; });

    var receiptBtn = $('btn-sold-receipt');
    if (receiptBtn) receiptBtn.addEventListener('click', function () { printReceipt(data.reservation_id).catch(function (err) { console.warn('Comprovante indisponível:', err); }); });
    var moveBtn = $('btn-sold-move');
    if (moveBtn) moveBtn.addEventListener('click', function () { openMoveModal(); });
    var changeInnBtn = $('btn-sold-change-inn');
    if (changeInnBtn) changeInnBtn.addEventListener('click', function () { openInnChangeModal(); });
    var blockBtn = $('btn-sold-block');
    if (blockBtn) blockBtn.addEventListener('click', function () { openBlockModal(); });
    var cancelBuyerBtn = $('btn-sold-cancel-buyer');
    if (cancelBuyerBtn) cancelBuyerBtn.addEventListener('click', function () { openCancelBuyerModal(); });

    // Quarto compartilhado: reaproveita a ficha que a Central já tem.
    if (global.AdminLodging && typeof global.AdminLodging.loadRoomShareDetail === 'function') {
      global.AdminLodging.loadRoomShareDetail(data.order_id, 'lodging-sold-room-share');
    } else {
      var rsEl = $('lodging-sold-room-share');
      if (rsEl) rsEl.innerHTML = '<p class="sold-muted">Quarto compartilhado indisponível.</p>';
    }
    try { container.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
  }

  function actionBox(title, bodyHtml) {
    var box = $('lodging-sold-action');
    if (!box) return null;
    box.innerHTML =
      '<div class="allocation-box sold-action-box">' +
        '<h4 class="sold-action-title">' + escapeHtml(title) + '</h4>' +
        bodyHtml +
        '<p class="sold-action-error" id="lodging-sold-action-error" role="alert"></p>' +
        '<div class="sold-action-buttons">' +
          '<button type="button" class="btn btn--primary btn--sm" id="lodging-sold-action-confirm">Confirmar</button>' +
          '<button type="button" class="btn btn--secondary btn--sm" id="lodging-sold-action-cancel">Cancelar</button>' +
        '</div>' +
      '</div>';
    var cancelBtn = $('lodging-sold-action-cancel');
    if (cancelBtn) cancelBtn.addEventListener('click', function () { box.innerHTML = ''; });
    return box;
  }

  function showActionError(message) {
    var el = $('lodging-sold-action-error');
    if (el) el.textContent = message || '';
  }

  function reloadDetailAndList() {
    var box = $('lodging-sold-action');
    if (box) box.innerHTML = '';
    if (state.selected) openDetail(state.selected);
    load();
  }

  // Trocar de quarto (Decisões 6 e 7): move a reserva inteira para outra
  // unidade do MESMO tipo de quarto e atualiza o código do quarto
  // compartilhado junto. O servidor recusa se algum acompanhante já
  // fez check-in ou se a unidade de destino não comporta a reserva.
  async function openMoveModal() {
    var data = state.detail;
    if (!data) return;
    var box = actionBox('Trocar de quarto', '<p>Reserva inteira e código mudam juntos. Mesmo tipo de quarto (' + escapeHtml(data.room_name || '—') + ').</p>' +
      '<label class="sold-field">Quarto novo<select id="lodging-sold-move-unit"><option value="">Carregando quartos…</option></select></label>' +
      '<label class="sold-field">Motivo<input id="lodging-sold-move-reason" type="text" placeholder="Ex.: quarto com vazamento, troca pedida pelo cliente"></label>');
    if (!box) return;
    var select = $('lodging-sold-move-unit');
    try {
      var client = getClient();
      var res = await client.from('app_bdc2027_room_units')
        .select('id, label, status')
        .eq('room_id', data.room_id)
        .order('label');
      if (res.error) throw res.error;
      var units = (res.data || []).filter(function (u) { return String(u.id) !== String(data.unit_id); });
      select.innerHTML = units.length
        ? units.map(function (u) { return '<option value="' + escapeHtml(u.id) + '">' + escapeHtml(u.label || 'Unidade') + (u.status && u.status !== 'active' ? ' (manutenção)' : '') + '</option>'; }).join('')
        : '<option value="">Nenhuma outra unidade neste tipo de quarto</option>';
    } catch (err) {
      select.innerHTML = '<option value="">Não foi possível carregar os quartos</option>';
    }
    enhanceSelects(document); $('lodging-sold-action-confirm').addEventListener('click', async function () {
      var unitId = select.value;
      var reason = ($('lodging-sold-move-reason') || {}).value || '';
      if (!unitId) { showActionError('Escolha o quarto novo.'); return; }
      if (reason.trim().length < 5) { showActionError('Informe o motivo (mínimo 5 caracteres).'); return; }
      try {
        await callRpc('bdc2027_admin_move_reservation_with_code', {
          p_reservation_id: data.reservation_id,
          p_unit_id: unitId,
          p_reason: reason.trim()
        });
        reloadDetailAndList();
      } catch (err) {
        showActionError(errorText(err, 'Não foi possível trocar o quarto.'));
      }
    });
  }

  // Cancelar a compradora mantendo o código vivo (Decisão 4): ela não vai
  // mais, mas os amigos sim — o quarto continua reservado na mesma unidade
  // e o código continua valendo para os acompanhantes. Sem reembolso por
  // aqui. Só aparece quando há acompanhantes vinculados; sem eles, o
  // cancelamento de pedido não existe nesta tela.
  async function openCancelBuyerModal() {
    var data = state.detail;
    if (!data) return;
    var box = actionBox('Cancelar compradora (manter código)', '<p>A compradora <strong>' + escapeHtml(data.buyer_name || '—') + '</strong> sai da viagem. Quarto e código ficam para os acompanhantes. Sem reembolso por aqui.</p>' +
      '<label class="sold-field">Motivo<input id="lodging-sold-cancel-buyer-reason" type="text" placeholder="Ex.: compradora desistiu, amigos mantêm a viagem"></label>');
    if (!box) return;
    enhanceSelects(document); $('lodging-sold-action-confirm').addEventListener('click', async function () {
      var reason = ($('lodging-sold-cancel-buyer-reason') || {}).value || '';
      if (reason.trim().length < 5) { showActionError('Informe o motivo (mínimo 5 caracteres).'); return; }
      try {
        await callRpc('bdc2027_admin_cancel_order_keep_code', {
          p_order_id: data.order_id,
          p_reason: reason.trim()
        });
        reloadDetailAndList();
      } catch (err) {
        showActionError(errorText(err, 'Não foi possível cancelar a compradora.'));
      }
    });
  }

  // Bloquear quarto (Decisão 8): só vale para quarto livre. Se o quarto
  // já tem reserva confirmada, o servidor recusa dizendo qual reserva
  // está lá.
  function openBlockModal() {
    var data = state.detail;
    if (!data) return;
    var box = actionBox('Bloquear quarto', '<p>Unidade ' + escapeHtml(data.unit_label || data.room_name || '—') + ' no período escolhido. Com reserva confirmada, o bloqueio é recusado.</p>' +
      '<div class="sold-form-grid">' +
      '<label class="sold-field">De<input id="lodging-sold-block-start" type="date" value="2027-05-14"></label>' +
      '<label class="sold-field">Até<input id="lodging-sold-block-end" type="date" value="2027-05-16"></label>' +
      '</div>' +
      '<label class="sold-field">Motivo<input id="lodging-sold-block-reason" type="text" placeholder="Ex.: manutenção no banheiro"></label>' +
      '<label class="sold-field">Observação (opcional)<input id="lodging-sold-block-notes" type="text"></label>');
    if (!box) return;
    enhanceSelects(document); $('lodging-sold-action-confirm').addEventListener('click', async function () {
      var start = ($('lodging-sold-block-start') || {}).value || '';
      var end = ($('lodging-sold-block-end') || {}).value || '';
      var reason = ($('lodging-sold-block-reason') || {}).value || '';
      var notes = ($('lodging-sold-block-notes') || {}).value || null;
      if (!start || !end) { showActionError('Informe o período do bloqueio.'); return; }
      if (reason.trim().length < 5) { showActionError('Informe o motivo (mínimo 5 caracteres).'); return; }
      try {
        await callRpc('bdc2027_admin_block_unit', {
          p_inn_id: data.inn_id,
          p_unit_id: data.unit_id,
          p_start_date: start,
          p_end_date: end,
          p_reason: reason.trim(),
          p_notes: notes
        });
        reloadDetailAndList();
      } catch (err) {
        showActionError(errorText(err, 'Não foi possível bloquear o quarto.'));
      }
    });
  }

  // ============================================================
  // Trocar de pousada (Fase 6, Decisões 34–39, 44–47): reaproveita
  // o fluxo de troca do parceiro (pedido → decisão → execução),
  // estendido para outra pousada. A troca atualiza a MESMA linha da
  // reserva (Decisão 35) e o código do quarto compartilhado junto
  // (Decisões 7 e 38). A diferença de preço é liquidada fora do
  // sistema (Pix/manual, com registro — Decisão 36). O cliente é
  // avisado pela Minha Conta + e-mail enfileirado (Decisão 37).
  // DECISÃO 39 — PENDENTE DE DESENHO: a troca só vale depois que o
  // cliente confirmar, e o fluxo da confirmação (onde/como confirma,
  // o que acontece se recusar ou não responder) ainda NÃO foi
  // desenhado. A execução é TRAVADA no servidor (exige
  // p_client_confirmed) e o botão de executar NÃO é oferecido aqui.
  // ============================================================
  function formatBRL(value) {
    var n = Number(value);
    if (isNaN(n)) return 'R$ —';
    try {
      return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(n);
    } catch (e) {
      return 'R$ ' + n.toFixed(2);
    }
  }

  function settlementLabel(method) {
    if (method === 'pix') return 'Pix';
    if (method === 'manual') return 'Manual';
    return 'Sem diferença';
  }

  function innChangeSummaryHtml(ex, fromInnName, fromRoomName, fromUnitLabel) {
    var delta = Number(ex.price_difference || 0);
    var deltaText = delta === 0 ? 'Sem diferença' :
      (delta > 0 ? '+' + formatBRL(delta) + ' (o cliente paga a mais)' : formatBRL(delta) + ' (a devolver ao cliente)');
    return '<div class="sold-summary">' +
      '<div><span>De</span><strong> <strong>' + escapeHtml(fromInnName || '—') + ' • ' + escapeHtml(fromRoomName || '—') + (fromUnitLabel ? ' • ' + escapeHtml(fromUnitLabel) : '') + '</strong></div>' +
      '<div><span>Para</span><strong>' + escapeHtml(ex.to_inn_name || '—') + ' • ' + escapeHtml(ex.to_room_name || '—') + (ex.to_unit_label ? ' • ' + escapeHtml(ex.to_unit_label) : ' • unidade a definir') + '</strong></div>' +
      '<div><span>Preço</span><strong>' + formatBRL(ex.old_sale_total) + ' → ' + formatBRL(ex.new_sale_total) + '</strong></div>' +
      '<div><span>Diferença</span><strong>' + escapeHtml(deltaText) + '</strong></div>' +
      '<div><span>Liquidação</span><strong>' + escapeHtml(settlementLabel(ex.settlement_method)) + '</strong>' + (ex.settlement_note ? ' — ' + escapeHtml(ex.settlement_note) : '') + '</div>' +
      (ex.reason ? '<div><span>Motivo</span><strong>' + escapeHtml(ex.reason) + '</strong></div>' : '') +
    '</div>';
  }

  function innChangeStateLabel(state) {
    if (state === 'pending') return 'Aguardando decisão';
    if (state === 'approved') return 'Aprovada — aguardando confirmação do cliente';
    if (state === 'rejected') return 'Rejeitada';
    if (state === 'cancelled') return 'Cancelada';
    if (state === 'executed') return 'Executada';
    return state || '—';
  }

  async function showInnChangeState() {
    var data = state.detail;
    if (!data) return;
    var box = $('lodging-sold-action');
    if (box) box.innerHTML = '<div class="allocation-box sold-action-box"><p class="sold-muted">Carregando…</p></div>';
    try {
      var status = await callRpc('bdc2027_admin_inn_change_status', { p_reservation_id: data.reservation_id });
      var open = status && status.open_exchange;
      var lastTerm = status && status.last_terminated;
      var lastExec = status && status.last_executed;
      if (open) {
        var stateLabel = innChangeStateLabel(open.state);
        var body = '<p>Troca de pousada — ' + escapeHtml(stateLabel) + '.</p>' +
          innChangeSummaryHtml(open, data.inn_name, data.room_name, data.unit_label);
        if (open.state === 'pending') {
          body += '<p>Aprove ou rejeite. A troca só vale com a confirmação do cliente.</p>';
          box = actionBox('Trocar de pousada', body);
          bindInnChangeStateButtons(open, 'pending');
        } else if (open.state === 'approved') {
          // Decisão 39: a execução está travada até o fluxo de
          // confirmação do cliente ser desenhado. O botão fica
          // desativado de propósito — não é bug.
          body += '<p>Aguardando a confirmação do cliente. Execução travada até ele confirmar.</p><label class="sold-field">Motivo para cancelar a solicitação<input id="lodging-sold-cancel-change-reason" type="text" placeholder="Mínimo 5 caracteres"></label>';
          box = actionBox('Trocar de pousada', body);
          var confirmBtn = $('lodging-sold-action-confirm');
          if (confirmBtn) {
            confirmBtn.disabled = true;
            confirmBtn.textContent = 'Executar (aguardando cliente)';
            confirmBtn.title = 'A troca só vale depois que o cliente confirmar.';
          }
          bindInnChangeStateButtons(open, 'approved');
        }
      } else if (lastTerm) {
        var termState = lastTerm.state || (lastTerm.action === 'inn_change_rejected' ? 'rejected' : 'cancelled');
        var termBody = '<p>Última solicitação: ' + (termState === 'rejected' ? 'rejeitada' : 'cancelada') + '.</p>';
        box = actionBox('Trocar de pousada', termBody);
        var cancelBtn = $('lodging-sold-action-cancel');
        if (cancelBtn) cancelBtn.textContent = 'Nova solicitação';
        if (cancelBtn) cancelBtn.addEventListener('click', function () { openInnChangeRequestForm(); });
      } else if (lastExec) {
        // Decisão 47: resumo da troca após a ação. Decisão 46: se
        // precisar voltar, abre uma NOVA solicitação de volta (o
        // histórico guarda a origem). Decisão 45: as telas já abertas
        // não atualizam sozinhas — é preciso recarregar.
        var execBody = '<p>Troca executada. Cliente avisado por e-mail.</p>' +
          '<div class="sold-summary">' +
          '<div><span>Para</span><strong>' + escapeHtml(lastExec.to_inn_name || '—') + ' • ' + escapeHtml(lastExec.to_room_name || '—') + (lastExec.to_unit_label ? ' • ' + escapeHtml(lastExec.to_unit_label) : ' • unidade a definir') + '</strong></div>' +
          '<div><span>Preço</span><strong>' + formatBRL(lastExec.old_sale_total) + ' → ' + formatBRL(lastExec.new_sale_total) + '</strong></div>' +
          '<div><span>Diferença</span><strong>' + escapeHtml(Number(lastExec.price_difference || 0) === 0 ? 'Sem diferença' : formatBRL(lastExec.price_difference)) + '</strong> — ' + escapeHtml(settlementLabel(lastExec.settlement_method)) + (lastExec.settlement_note ? ' — ' + escapeHtml(lastExec.settlement_note) : '') + '</div>' +
          '</div>' +
          '<p>Telas já abertas mostram a pousada nova ao recarregar.</p>';
        box = actionBox('Trocar de pousada — resumo', execBody);
        var confirmBtn2 = $('lodging-sold-action-confirm');
        if (confirmBtn2) {
          confirmBtn2.textContent = 'Voltar para a pousada antiga';
          confirmBtn2.addEventListener('click', function () {
            openInnChangeRequestForm({
              innId: lastExec.from_inn_id, roomId: lastExec.from_room_id, unitId: lastExec.from_unit_id
            });
          });
        }
        var cancelBtn2 = $('lodging-sold-action-cancel');
        if (cancelBtn2) cancelBtn2.textContent = 'Fechar';
      } else {
        openInnChangeRequestForm();
      }
    } catch (err) {
      showActionError(errorText(err, 'Não foi possível carregar a troca de pousada.'));
    }
  }

  function bindInnChangeStateButtons(open, state) {
    var confirmBtn = $('lodging-sold-action-confirm');
    var cancelBtn = $('lodging-sold-action-cancel');
    if (state === 'pending') {
      if (confirmBtn) {
        confirmBtn.textContent = 'Aprovar solicitação';
        confirmBtn.addEventListener('click', async function () {
          try {
            await callRpc('bdc2027_admin_decide_inn_change', {
              p_exchange_id: open.exchange_id, p_decision: 'approved', p_notes: null
            });
            showInnChangeState();
          } catch (err) {
            showActionError(errorText(err, 'Não foi possível aprovar.'));
          }
        });
      }
      if (cancelBtn) {
        cancelBtn.textContent = 'Rejeitar';
        cancelBtn.addEventListener('click', async function () {
          try {
            await callRpc('bdc2027_admin_decide_inn_change', {
              p_exchange_id: open.exchange_id, p_decision: 'rejected', p_notes: null
            });
            showInnChangeState();
          } catch (err) {
            showActionError(errorText(err, 'Não foi possível rejeitar.'));
          }
        });
      }
    } else if (state === 'approved') {
      if (cancelBtn) {
        cancelBtn.textContent = 'Cancelar solicitação';
        cancelBtn.addEventListener('click', async function () {
          var reason = (($('lodging-sold-cancel-change-reason') || {}).value || '');
          if (!reason || reason.trim().length < 5) { showActionError('Informe o motivo do cancelamento (mínimo 5 caracteres).'); return; }
          try {
            await callRpc('bdc2027_admin_cancel_inn_change', {
              p_exchange_id: open.exchange_id, p_reason: reason.trim()
            });
            showInnChangeState();
          } catch (err) {
            showActionError(errorText(err, 'Não foi possível cancelar.'));
          }
        });
      }
    }
  }

  async function openInnChangeRequestForm(prefill) {
    var data = state.detail;
    if (!data) return;
    prefill = prefill || {};
    var isPrivate = String(data.booking_mode || '').toLowerCase() === 'private';
    var box = actionBox('Trocar de pousada', '<p>Reserva inteira e código mudam juntos, só com a confirmação do cliente. Atual: <strong>' + escapeHtml(data.inn_name || '—') + ' • ' + escapeHtml(data.room_name || '—') + (data.unit_label ? ' • ' + escapeHtml(data.unit_label) : '') + '</strong>.</p>' +
      '<label class="sold-field">Pousada nova<select id="lodging-sold-change-inn"><option value="">Carregando pousadas…</option></select></label>' +
      '<label class="sold-field">Quarto novo<select id="lodging-sold-change-room" disabled><option value="">Escolha a pousada primeiro</option></select></label>' +
      '<label class="sold-field">Unidade' + (isPrivate ? '' : ' (opcional)') + '<select id="lodging-sold-change-unit" disabled><option value="">Escolha o quarto primeiro</option></select></label>' +
      '<label class="sold-field">Motivo<input id="lodging-sold-change-reason" type="text" placeholder="Ex.: pousada fechou para reforma, cliente pediu a troca"></label>' +
      '<label class="sold-field">Diferença de preço<select id="lodging-sold-change-settlement"><option value="pix">Pix</option><option value="manual">Manual</option><option value="none">Sem diferença — só a troca</option></select></label>' +
      '<label class="sold-field">Detalhe da diferença<input id="lodging-sold-change-settlement-note" type="text" placeholder="Ex.: o cliente paga a diferença via Pix; devolvido via Pix"></label>');
    if (!box) return;
    var innSel = $('lodging-sold-change-inn');
    var roomSel = $('lodging-sold-change-room');
    var unitSel = $('lodging-sold-change-unit');

    async function loadRooms(innId, preselectRoomId, preselectUnitId) {
      roomSel.disabled = true;
      roomSel.innerHTML = '<option value="">Carregando quartos…</option>'; if(window.BDC_ADM_CSELECT) window.BDC_ADM_CSELECT.sync(roomSel);
      unitSel.disabled = true;
      unitSel.innerHTML = '<option value="">Escolha o quarto primeiro</option>'; if(window.BDC_ADM_CSELECT) window.BDC_ADM_CSELECT.sync(unitSel);
      try {
        var client = getClient();
        var res = await client.from('app_bdc2027_rooms')
          .select('id, name, commercial_capacity')
          .eq('inn_id', innId).eq('is_active', true).order('name');
        if (res.error) throw res.error;
        var rooms = res.data || [];
        roomSel.disabled = false;
        roomSel.innerHTML = rooms.length
          ? rooms.map(function (r) { return '<option value="' + escapeHtml(r.id) + '">' + escapeHtml(r.name || 'Quarto') + (r.commercial_capacity ? ' (' + Number(r.commercial_capacity) + ' vagas)' : '') + '</option>'; }).join('')
          : '<option value="">Nenhum quarto ativo nesta pousada</option>';
        if (preselectRoomId && rooms.some(function (r) { return String(r.id) === String(preselectRoomId); })) {
          roomSel.value = preselectRoomId;
          await loadUnits(preselectRoomId, preselectUnitId);
        }
      } catch (err) {
        roomSel.innerHTML = '<option value="">Não foi possível carregar os quartos</option>'; if(window.BDC_ADM_CSELECT) window.BDC_ADM_CSELECT.sync(roomSel);
      }
    }

    async function loadUnits(roomId, preselectUnitId) {
      unitSel.disabled = true;
      unitSel.innerHTML = '<option value="">Carregando unidades…</option>'; if(window.BDC_ADM_CSELECT) window.BDC_ADM_CSELECT.sync(unitSel);
      try {
        var client = getClient();
        var res = await client.from('app_bdc2027_room_units')
          .select('id, label, status, commercial_capacity')
          .eq('room_id', roomId).order('label');
        if (res.error) throw res.error;
        var units = (res.data || []).filter(function (u) { return u.status === 'active'; });
        unitSel.disabled = false;
        var options = isPrivate ? '' : '<option value="">Sem unidade — a Central aloca depois</option>';
        options += units.length
          ? units.map(function (u) { return '<option value="' + escapeHtml(u.id) + '">' + escapeHtml(u.label || 'Unidade') + (u.commercial_capacity ? ' (' + Number(u.commercial_capacity) + ' vagas)' : '') + '</option>'; }).join('')
          : '<option value="">Nenhuma unidade ativa neste quarto</option>';
        unitSel.innerHTML = options; if(window.BDC_ADM_CSELECT) window.BDC_ADM_CSELECT.sync(unitSel);
        if (preselectUnitId && units.some(function (u) { return String(u.id) === String(preselectUnitId); })) {
          unitSel.value = preselectUnitId;
        }
      } catch (err) {
        unitSel.innerHTML = '<option value="">Não foi possível carregar as unidades</option>'; if(window.BDC_ADM_CSELECT) window.BDC_ADM_CSELECT.sync(unitSel);
      }
    }

    innSel.addEventListener('change', function () {
      if (innSel.value) loadRooms(innSel.value);
    });
    roomSel.addEventListener('change', function () {
      if (roomSel.value) loadUnits(roomSel.value);
    });

    try {
      var client = getClient();
      var innsRes = await client.from('app_bdc2027_owner_registrations')
        .select('inn_id, display_name').eq('status', 'approved').eq('establishment_type', 'pousada').not('inn_id', 'is', null).order('display_name');
      if (innsRes.error) throw innsRes.error;
      var inns = (innsRes.data || []).filter(function (i) { return String(i.inn_id) !== String(data.inn_id); });
      innSel.innerHTML = inns.length
        ? inns.map(function (i) { return '<option value="' + escapeHtml(i.inn_id) + '">' + escapeHtml(i.display_name || 'Pousada') + '</option>'; }).join('')
        : '<option value="">Nenhuma outra pousada aprovada</option>';
      if (prefill.innId && inns.some(function (i) { return String(i.inn_id) === String(prefill.innId); })) {
        innSel.value = prefill.innId;
        await loadRooms(prefill.innId, prefill.roomId, prefill.unitId);
      }
    } catch (err) {
      innSel.innerHTML = '<option value="">Não foi possível carregar as pousadas</option>'; if(window.BDC_ADM_CSELECT) window.BDC_ADM_CSELECT.sync(innSel);
    }

    enhanceSelects(document); $('lodging-sold-action-confirm').addEventListener('click', async function () {
      var innId = innSel.value;
      var roomId = roomSel.value;
      var unitId = unitSel.value || null;
      var reason = ($('lodging-sold-change-reason') || {}).value || '';
      var settlement = ($('lodging-sold-change-settlement') || {}).value || 'none';
      var settlementNote = ($('lodging-sold-change-settlement-note') || {}).value || '';
      if (!innId) { showActionError('Escolha a pousada nova.'); return; }
      if (!roomId) { showActionError('Escolha o quarto novo.'); return; }
      if (isPrivate && !unitId) { showActionError('No privativo, escolha a unidade (quarto) da pousada nova.'); return; }
      if (reason.trim().length < 5) { showActionError('Informe o motivo (mínimo 5 caracteres).'); return; }
      if (settlement !== 'none' && settlementNote.trim().length < 5) { showActionError('Informe o detalhe da liquidação (mínimo 5 caracteres).'); return; }
      try {
        await callRpc('bdc2027_admin_request_inn_change', {
          p_reservation_id: data.reservation_id,
          p_target_inn_id: innId,
          p_target_room_id: roomId,
          p_target_unit_id: unitId,
          p_reason: reason.trim(),
          p_settlement_method: settlement,
          p_settlement_note: settlementNote.trim() || null
        });
        showInnChangeState();
      } catch (err) {
        showActionError(errorText(err, 'Não foi possível solicitar a troca de pousada.'));
      }
    });
  }

  function openInnChangeModal() {
    if (!state.detail) return;
    showInnChangeState();
  }

  async function openDetail(reservationId) {
    var container = $('lodging-sold-detail');
    if (!container) return;
    state.selected = reservationId;
    container.innerHTML = '<p class="sold-muted sold-loading">Carregando ficha…</p>';
    try {
      var data = await callRpc('bdc2027_admin_lodging_sold_detail', { p_reservation_id: reservationId });
      if (!data) throw new Error('Reserva não encontrada.');
      renderDetail(data);
    } catch (err) {
      console.warn('Ficha da reserva indisponível:', err);
      container.innerHTML = '<p class="sold-action-error">Não foi possível carregar a ficha (' + escapeHtml(errorText(err, 'erro no servidor')) + ').</p>';
    }
  }

  function init() {
    var searchEl = $('lodging-sold-search');
    var modeEl = $('lodging-sold-mode');
    var statusEl = $('lodging-sold-status');
    var refreshBtn = $('btn-lodging-sold-refresh');
    var timer = null;
    if (searchEl) searchEl.addEventListener('input', function () {
      if (timer) clearTimeout(timer);
      timer = setTimeout(load, 320);
    });
    if (modeEl) modeEl.addEventListener('change', load);
    if (statusEl) statusEl.addEventListener('change', load);
    if (refreshBtn) refreshBtn.addEventListener('click', load);
    var receiptsBtn = $('btn-lodging-sold-receipts');
    if (receiptsBtn) receiptsBtn.addEventListener('click', function () { printReceiptBatch().catch(function (err) { console.warn('Comprovantes indisponíveis:', err); }); });
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }

  var api = {
    state: state,
    load: load,
    openDetail: openDetail,
    init: init
  };

  global.AdminLodgingSold = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { AdminLodgingSold: api };
  }
})(typeof window !== 'undefined' ? window : globalThis);
