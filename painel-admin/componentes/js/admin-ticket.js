/* ============================================================
   PAINEL ADMIN — Clientes → Ingresso (Parte 3, 10/12/2026)
   ------------------------------------------------------------
   A sub-aba Ingresso mostra os MESMOS dados do voucher da Minha
   Conta (mesma fonte: bdc2027_my_credential +
   bdc2027_participant_credits), por cliente, via as RPCs de admin:
   - bdc2027_admin_ticket_list (lista + busca + filtro)
   - bdc2027_admin_ticket_detail (ficha completa + histórico)
   - bdc2027_admin_reissue_credential (Reemitir, já existia)
   - bdc2027_admin_revoke_credential (Revogar, já existia)
   - bdc2027_admin_mark_credit_used (Marcar como usado)
   - bdc2027_admin_resend_voucher (Reenviar; só enfileira o e-mail)
   Editar (decisão de Max, 11/12/2026): corrige os dados cadastrais do
   participante (nome, telefone, cidade, UF) pela RPC
   bdc2027_admin_update_participant, com motivo e auditoria; o e-mail
   não é editável aqui (o código do quarto e o voucher são validados
   pelo e-mail cadastrado). Excluir (mesma decisão): cancela o ingresso
   pela RPC bdc2027_admin_cancel_ticket — comprador com código vivo vai
   pelo cancelamento certo (Decisão 4: reserva e código mantidos);
   demais casos revogam a credencial e, sendo o único participante do
   pedido, cancelam o pedido e liberam a reserva. Nada é apagado: o
   cancelamento fica no histórico. O crédito
   interno de R$ 350 nunca aparece aqui. O QR guarda só o código
   curto (biblioteca qrcode-generator vendada em componentes/js/).
   ============================================================ */
(function (global) {
  'use strict';

  var state = {
    items: [],
    total: 0,
    selected: null,
    loading: false,
    exporting: false,
    action: null,
    actionBusy: false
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
  // na primeira linha e o restante na segunda (ex.: "Maximiliano Salvador" /
  // "Ximenes De Freitas"). No desktop as partes ficam inline, sem quebra.
  // Replica de admin-customers.js (cada arquivo é um IIFE próprio).
  function splitNameForMobile(name) {
    var parts = String(name || '—').split(/\s+/).filter(function (w) { return w; });
    if (!parts.length) return escapeHtml('—');
    if (parts.length <= 2) return escapeHtml(parts.join(' '));
    return '<span class="customer-name-first">' + escapeHtml(parts.slice(0, 2).join(' ')) + '</span> ' +
      '<span class="customer-name-rest">' + escapeHtml(parts.slice(2).join(' ')) + '</span>';
  }

  function getClient() {
    if (!global.AdminAuth || typeof global.AdminAuth.getClient !== 'function') return null;
    try { return global.AdminAuth.getClient(); } catch (e) { return null; }
  }

  function errorText(error, fallback) {
    if (!error) return fallback;
    var msg = error.message || error.details || error.hint || fallback;
    if (error.code === '42501') return 'Acesso negado: esta operação exige permissão administrativa ativa.';
    if (error.code === 'P0002') return 'Registro não encontrado.';
    if (error.code === '22023') return msg;
    return msg;
  }

  async function callRpc(name, params) {
    var client = getClient();
    if (!client) throw new Error('Sessão administrativa indisponível. Entre novamente no painel.');
    var res = await client.rpc(name, params || {});
    if (res && res.error) throw res.error;
    return res ? res.data : null;
  }

  function formatDateTime(value) {
    if (!value) return '—';
    var date = new Date(value);
    if (isNaN(date.getTime())) return '—';
    try {
      return new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
      }).format(date);
    } catch (e) {
      return date.toLocaleString();
    }
  }

  function formatDate(value) {
    if (!value) return '—';
    var date = new Date(value);
    if (isNaN(date.getTime())) return '—';
    try {
      return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
    } catch (e) {
      return date.toLocaleDateString();
    }
  }

  function formatMoney(value) {
    if (value == null || value === '') return '—';
    var n = Number(value);
    if (isNaN(n)) return '—';
    try {
      return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(n);
    } catch (e) {
      return 'R$ ' + n.toFixed(2);
    }
  }

  function statusLabel(item) {
    if (!item) return '—';
    if (item.revoked) return 'Revogado';
    if (item.credential_state === 'ready') return 'Pronto';
    if (item.credential_state === 'cancelled') return 'Cancelado';
    return 'Aguardando pagamento';
  }

  function statusBadge(item) {
    var label = statusLabel(item);
    if (item && item.revoked) return '<span class="partner-status-badge partner-status-badge--blocked">' + escapeHtml(label) + '</span>';
    if (item && item.credential_state === 'ready') return '<span class="partner-status-badge partner-status-badge--active">' + escapeHtml(label) + '</span>';
    if (item && item.credential_state === 'cancelled') return '<span class="partner-status-badge partner-status-badge--blocked">' + escapeHtml(label) + '</span>';
    return '<span class="partner-status-badge partner-status-badge--pending">' + escapeHtml(label) + '</span>';
  }

  function orderStatusLabel(status) {
    if (status === 'confirmed') return 'Confirmado';
    if (status === 'partially_paid') return 'Parcialmente pago';
    if (status === 'pending_payment') return 'Aguardando pagamento';
    if (status === 'cancelled') return 'Cancelado';
    if (status === 'draft') return 'Rascunho';
    return status || '—';
  }

  // Modalidade da reserva, sem concatenar com pousada/quarto: cada
  // dado tem a própria linha no resumo (reorganização 11/12/2026).
  function lodgingModeLabel(mode) {
    if (mode === 'private') return 'Privativo';
    if (mode === 'shared') return 'Coletivo';
    return mode || '—';
  }

  function dayLabel(day) {
    if (day === 'sexta') return 'Sexta-feira';
    if (day === 'sabado') return 'Sábado';
    if (day === 'domingo') return 'Domingo';
    return 'Pode usar sexta ou sábado';
  }

  function dayOrder(day) {
    if (day === 'sexta') return 1;
    if (day === 'sabado') return 2;
    if (day === 'domingo') return 3;
    return 4;
  }

  /* ------------------------- feedback ------------------------- */

  function renderListFeedback(message, isError) {
    var el = $('customer-ticket-list-feedback');
    if (!el) return;
    if (!message) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false;
    el.textContent = message;
    el.classList.toggle('customer-feedback--error', !!isError);
    el.classList.toggle('customer-feedback--ok', !isError);
  }

  function renderDetailFeedback(message, isError) {
    var el = $('customer-ticket-detail-feedback');
    if (!el) return;
    if (!message) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false;
    el.textContent = message;
    el.classList.toggle('customer-feedback--error', !!isError);
    el.classList.toggle('customer-feedback--ok', !isError);
  }

  function renderActionFeedback(message, isError) {
    var el = $('customer-ticket-action-feedback');
    if (!el) return;
    if (!message) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false;
    el.textContent = message;
    el.classList.toggle('customer-feedback--error', !!isError);
    el.classList.toggle('customer-feedback--ok', !isError);
  }

  /* ------------------------- lista ------------------------- */

  function getFilterParams() {
    var search = $('customer-ticket-search');
    var status = $('customer-ticket-status');
    return {
      p_search: search ? search.value.trim() : '',
      p_status: status ? status.value : ''
    };
  }

  function showListView() {
    var list = $('customer-ticket-list-view');
    var detail = $('customer-ticket-detail-view');
    if (list) list.hidden = false;
    if (detail) detail.hidden = true;
  }

  function showDetailView() {
    var list = $('customer-ticket-list-view');
    var detail = $('customer-ticket-detail-view');
    if (list) list.hidden = true;
    if (detail) detail.hidden = false;
  }

  function renderMetrics() {
    var total = $('customer-ticket-metric-total');
    var ready = $('customer-ticket-metric-ready');
    var notReady = $('customer-ticket-metric-not-ready');
    var revoked = $('customer-ticket-metric-revoked');
    var counts = { ready: 0, not_ready: 0, revoked: 0 };
    state.items.forEach(function (item) {
      if (item.revoked) counts.revoked += 1;
      else if (item.credential_state === 'ready') counts.ready += 1;
      else if (item.credential_state === 'not_ready') counts.not_ready += 1;
    });
    if (total) total.textContent = String(state.total);
    if (ready) ready.textContent = String(counts.ready);
    if (notReady) notReady.textContent = String(counts.not_ready);
    if (revoked) revoked.textContent = String(counts.revoked);
  }

  function renderList() {
    var tbody = $('customer-ticket-tbody');
    if (!tbody) return;
    if (!state.items.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="customer-table-state">Nenhum ingresso encontrado com os filtros atuais.</td></tr>';
      return;
    }
    tbody.innerHTML = state.items.map(function (item) {
      var credits = (item.credits_used || 0) + ' / ' + (item.credits_total || 0);
      return '<tr>' +
        '<td><strong class="customer-name">' + splitNameForMobile(item.participant_name) + '</strong>' +
          '<span class="customer-row-meta">' + escapeHtml(item.participant_email || '') + '</span></td>' +
        '<td>' + escapeHtml(item.order_code || '—') +
          '<span class="customer-row-meta">' + escapeHtml(orderStatusLabel(item.order_status)) + '</span></td>' +
        '<td>' + escapeHtml(item.package_name || '—') +
          '<span class="customer-row-meta">' + escapeHtml(String(item.tickets_count || 1)) + ' ingresso(s)</span></td>' +
        '<td><code>' + escapeHtml(item.short_code || '—') + '</code></td>' +
        '<td>' + statusBadge(item) + '</td>' +
        '<td>' + escapeHtml(credits) + '</td>' +
        '<td><button type="button" class="btn btn--secondary btn--sm" data-ticket-detail="' + escapeHtml(item.participant_id) + '">Ver ficha</button></td>' +
      '</tr>';
    }).join('');
    tbody.querySelectorAll('[data-ticket-detail]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openDetail(btn.getAttribute('data-ticket-detail'));
      });
    });
  }

  async function load() {
    if (state.loading) return;
    var panel = $('subtab-customers-ticket');
    if (!panel) return;
    showListView();
    state.loading = true;
    renderListFeedback('', false);
    var tbody = $('customer-ticket-tbody');
    if (tbody) tbody.innerHTML = '<tr><td colspan="7" class="customer-table-state">Carregando ingressos…</td></tr>';
    try {
      var params = getFilterParams();
      var data = await callRpc('bdc2027_admin_ticket_list', {
        p_search: params.p_search || null,
        p_status: params.p_status || null,
        p_limit: PAGE_LIMIT,
        p_offset: 0
      });
      state.total = (data && typeof data.total === 'number') ? data.total : 0;
      state.items = (data && Array.isArray(data.rows)) ? data.rows : [];
      renderMetrics();
      renderList();
    } catch (err) {
      state.items = [];
      state.total = 0;
      renderMetrics();
      renderList();
      renderListFeedback(errorText(err, 'Não foi possível carregar os ingressos.'), true);
    } finally {
      state.loading = false;
    }
  }

  /* ------------------------- ficha ------------------------- */

  // Linha rótulo → valor do resumo da ficha (reorganização
  // 11/12/2026): um dado por linha, sem concatenar valores com " · ".
  function summaryRow(label, value) {
    return '<div class="ticket-summary-row"><span class="ticket-summary-label">' + escapeHtml(label) + '</span><span class="ticket-summary-value">' + value + '</span></div>';
  }

  // Título numerado das seções 4 e 5, renderizadas pelo JS (o
  // título traz a contagem de créditos). Seções 1, 2, 3 e 6 têm o
  // título estático no HTML.
  function ticketSectionTitle(num, text) {
    return '<h4 class="ticket-section-title"><span class="ticket-section-num">' + num + '</span> ' + escapeHtml(text) + '</h4>';
  }

  function renderQrInto(el, shortCode) {
    if (!el) return;
    if (!shortCode) {
      el.innerHTML = '<p class="gp-muted">Sem código curto.</p>';
      return;
    }
    if (typeof global.qrcode !== 'function') {
      el.innerHTML = '<p class="gp-muted">Biblioteca de QR indisponível — use o código abaixo.</p>';
      return;
    }
    try {
      var qr = global.qrcode(0, 'M');
      qr.addData(shortCode);
      qr.make();
      el.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 4 });
    } catch (e) {
      el.innerHTML = '<p class="gp-muted">Não foi possível gerar o QR (' + escapeHtml(e.message || 'erro') + ').</p>';
    }
  }

  function renderVoucher(d) {
    var box = $('customer-ticket-voucher');
    if (!box) return;
    var canShowQr = d.credential_state === 'ready' && !d.revoked && d.short_code;
    var note = '';
    if (d.revoked) note = 'Este voucher foi revogado e não valida mais.';
    else if (d.credential_state === 'cancelled') note = 'Pedido cancelado — voucher sem validade.';
    else if (d.credential_state !== 'ready') note = 'Voucher disponível após a confirmação do pagamento.';
    // O nome do participante e o selo de status não se repetem aqui:
    // o nome já está no título da ficha e na seção 1, e o status é
    // o selo do próprio cartão (reorganização 11/12/2026).
    box.innerHTML =
      '<div class="ticket-voucher-card">' +
        '<div class="ticket-qr-box" id="customer-ticket-qr"></div>' +
        (note ? '<p class="gp-muted ticket-voucher-note">' + escapeHtml(note) + '</p>' : '') +
        '<div class="ticket-code-row"><span class="customer-summary-label">Código curto</span>' +
          '<strong class="ticket-short-code">' + escapeHtml(d.short_code || '—') + '</strong>' +
          '<button type="button" class="btn btn--secondary btn--sm" data-copy-code="' + escapeHtml(d.short_code || '') + '">Copiar</button></div>' +
        '<div class="ticket-code-row"><span class="customer-summary-label">Código da credencial</span>' +
          '<code class="ticket-long-code">' + escapeHtml(d.credential_code || '—') + '</code>' +
          '<button type="button" class="btn btn--secondary btn--sm" data-copy-code="' + escapeHtml(d.credential_code || '') + '">Copiar</button></div>' +
        '<div class="ticket-voucher-status">' + statusBadge(d) + '</div>' +
        '<p class="ticket-voucher-footer">Apresente este voucher na entrada do evento.</p>' +
      '</div>';
    if (canShowQr) renderQrInto($('customer-ticket-qr'), d.short_code);
    else {
      var qrEl = $('customer-ticket-qr');
      if (qrEl) qrEl.innerHTML = '<p class="gp-muted">QR indisponível — ' + escapeHtml(note || 'aguardando liberação.') + '</p>';
    }
    box.querySelectorAll('[data-copy-code]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var code = btn.getAttribute('data-copy-code') || '';
        copyText(code, btn);
      });
    });
  }

  function copyText(text, btn) {
    if (!text) return;
    function done() {
      if (!btn) return;
      var old = btn.textContent;
      btn.textContent = 'Copiado';
      setTimeout(function () { btn.textContent = old; }, 1500);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
    } else {
      fallbackCopy(text);
      done();
    }
  }

  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) { /* sem fallback */ }
  }

  function renderCredits(d) {
    var box = $('customer-ticket-credits');
    if (!box) return;
    var credits = Array.isArray(d.credits) ? d.credits : [];
    if (!credits.length) {
      box.innerHTML = ticketSectionTitle(4, 'Créditos por serviço') + '<p class="gp-muted">Nenhum crédito para este participante.</p>';
      return;
    }
    var groups = {};
    credits.forEach(function (c) {
      var day = c.day || 'flexivel';
      if (!groups[day]) groups[day] = [];
      groups[day].push(c);
    });
    var days = Object.keys(groups).sort(function (a, b) { return dayOrder(a) - dayOrder(b); });
    var html = ticketSectionTitle(4, 'Créditos por serviço (' + (d.credits_used || 0) + ' de ' + (d.credits_total || 0) + ' usados)');
    days.forEach(function (day) {
      html += '<div class="ticket-credit-day"><strong>' + escapeHtml(dayLabel(day)) + '</strong><ul class="ticket-credit-list">';
      groups[day].forEach(function (c) {
        var used = c.status === 'usado';
        html += '<li class="ticket-credit' + (used ? ' is-used' : '') + '">' +
          '<span>' + escapeHtml(c.label || c.service_code || '—') + '</span>' +
          '<span class="ticket-credit-status">' + (used ? 'Usado em ' + escapeHtml(formatDateTime(c.used_at)) : 'Disponível') + '</span></li>';
      });
      html += '</ul></div>';
    });
    box.innerHTML = html;
  }

  function renderItems(d) {
    var box = $('customer-ticket-items');
    if (!box) return;
    var items = Array.isArray(d.order_items) ? d.order_items : [];
    if (!items.length) {
      box.innerHTML = ticketSectionTitle(5, 'Itens do pedido') + '<p class="gp-muted">Sem itens registrados.</p>';
      return;
    }
    var html = ticketSectionTitle(5, 'Itens do pedido') +
      '<div class="partners-table-wrap"><table class="partners-table customer-table"><thead><tr>' +
      '<th>Item</th><th>Qtd.</th><th>Unitário</th><th>Total</th></tr></thead><tbody>';
    items.forEach(function (it) {
      var name = it.package_name || it.addon_name || it.description || '—';
      var desc = it.description && it.description !== name ? ' <span class="customer-row-meta">' + escapeHtml(it.description) + '</span>' : '';
      html += '<tr><td><strong>' + escapeHtml(name) + '</strong>' + desc + '</td>' +
        '<td>' + escapeHtml(String(it.quantity == null ? 1 : it.quantity)) + '</td>' +
        '<td>' + escapeHtml(formatMoney(it.unit_price)) + '</td>' +
        '<td>' + escapeHtml(formatMoney(it.line_total)) + '</td></tr>';
    });
    html += '</tbody></table></div>' +
      '<p class="ticket-order-total">Total do pedido: <strong>' + escapeHtml(formatMoney(d.order_total)) + '</strong></p>';
    box.innerHTML = html;
  }

  function renderHistory(d) {
    var listEl = $('customer-ticket-history-list');
    var auditEl = $('customer-ticket-audit-list');
    var history = Array.isArray(d.history) ? d.history : [];
    var audit = Array.isArray(d.audit) ? d.audit : [];
    if (listEl) {
      if (!history.length) {
        listEl.innerHTML = '<p class="gp-muted">Nenhuma validação registrada para este voucher.</p>';
      } else {
        listEl.innerHTML = history.map(function (h) {
          return '<div class="customer-msg-item"><strong>' + escapeHtml(h.service_label || h.service_type || '—') + '</strong>' +
            '<span class="customer-row-meta">' + escapeHtml(formatDateTime(h.at)) +
            (h.establishment_name ? ' · ' + escapeHtml(h.establishment_name) : '') +
            (h.operator_email ? ' · ' + escapeHtml(h.operator_email) : '') +
            (h.status ? ' · ' + escapeHtml(h.status) : '') + '</span></div>';
        }).join('');
      }
    }
    if (auditEl) {
      if (!audit.length) {
        auditEl.innerHTML = '<p class="gp-muted">Nenhum evento de auditoria da credencial.</p>';
      } else {
        auditEl.innerHTML = '<h5 class="partners-detail-subheading">Auditoria da credencial</h5>' + audit.map(function (a) {
          return '<div class="customer-msg-item"><strong>' + escapeHtml(a.action || '—') + '</strong>' +
            '<span class="customer-row-meta">' + escapeHtml(formatDateTime(a.created_at)) +
            (a.actor_label ? ' · ' + escapeHtml(a.actor_label) : '') +
            (a.reason ? ' · ' + escapeHtml(a.reason) : '') + '</span></div>';
        }).join('');
      }
    }
  }

  function renderDetail(d) {
    var title = $('customer-ticket-detail-title');
    if (title) title.textContent = 'Ficha do ingresso — ' + (d.participant_name || '');
    // Seção 1 — Participante: só os dados da pessoa.
    var participant = $('customer-ticket-detail-summary');
    if (participant) {
      participant.innerHTML =
        summaryRow('Participante', escapeHtml(d.participant_name || '—') + (d.is_buyer ? ' (comprador)' : '')) +
        summaryRow('E-mail', escapeHtml(d.participant_email || '—')) +
        summaryRow('Telefone', escapeHtml(d.participant_phone || '—'));
    }
    // Seção 2 — Pedido: um dado por linha, sem concatenar valores;
    // o status do voucher não se repete aqui — ele é o selo do
    // cartão da seção 3.
    var order = $('customer-ticket-order-summary');
    if (order) {
      var lodging = d.lodging || {};
      var html =
        summaryRow('Pedido', escapeHtml(d.order_code || '—')) +
        summaryRow('Status do pedido', escapeHtml(orderStatusLabel(d.order_status))) +
        summaryRow('Data do pedido', escapeHtml(formatDateTime(d.order_created_at))) +
        summaryRow('Comprador', escapeHtml(d.buyer_name || '—')) +
        summaryRow('E-mail do comprador', escapeHtml(d.buyer_email || '—')) +
        summaryRow('Pacote', escapeHtml(d.package_name || '—')) +
        summaryRow('Ingressos', escapeHtml(String(d.tickets_count || 1)) + ' ingresso(s)');
      if (lodging.inn_name) {
        html += summaryRow('Pousada', escapeHtml(lodging.inn_name));
        if (lodging.room_name) html += summaryRow('Quarto', escapeHtml(lodging.room_name));
        if (lodging.unit_label) html += summaryRow('Unidade', escapeHtml(lodging.unit_label));
        if (lodging.booking_mode) html += summaryRow('Modalidade', escapeHtml(lodgingModeLabel(lodging.booking_mode)));
      } else {
        html += summaryRow('Hospedagem', 'Sem hospedagem confirmada');
      }
      if (d.eligibility_reason) html += summaryRow('Motivo', escapeHtml(d.eligibility_reason));
      if (d.room_share) {
        html += summaryRow('Quarto compartilhado', escapeHtml(d.room_share.buyer_name || '—'));
        if (d.room_share.code) html += summaryRow('Código do quarto', escapeHtml(d.room_share.code));
      }
      order.innerHTML = html;
    }
    renderVoucher(d);
    renderCredits(d);
    renderItems(d);
    renderHistory(d);
    var historyView = $('customer-ticket-history-view');
    if (historyView) historyView.hidden = true;
  }

  async function openDetail(participantId) {
    if (!participantId) return;
    renderDetailFeedback('', false);
    showDetailView();
    var summary = $('customer-ticket-detail-summary');
    if (summary) summary.innerHTML = '<p class="gp-muted">Carregando ficha…</p>';
    try {
      var d = await callRpc('bdc2027_admin_ticket_detail', { p_participant_id: participantId });
      if (!d) throw new Error('Ficha não encontrada.');
      state.selected = d;
      renderDetail(d);
    } catch (err) {
      state.selected = null;
      renderDetailFeedback(errorText(err, 'Não foi possível carregar a ficha do ingresso.'), true);
    }
  }

  /* ------------------------- ações ------------------------- */

  var TICKET_EXPORT_COLUMNS = [
    { key: 'order_code', label: 'Código do Pedido' },
    { key: 'participant_name', label: 'Participante' },
    { key: 'participant_email', label: 'E-mail' },
    { key: 'participant_phone', label: 'Telefone' },
    { key: 'package_name', label: 'Pacote' },
    { key: 'short_code', label: 'Código curto' },
    { key: 'status_label', label: 'Status' },
    { key: 'credits_label', label: 'Créditos usados/total' },
    { key: 'inn_name', label: 'Pousada' },
    { key: 'buyer_name', label: 'Comprador' },
    { key: 'buyer_email', label: 'E-mail do comprador' },
    { key: 'order_total', label: 'Total do pedido' }
  ];

  async function exportExcel() {
    var btn = $('btn-customer-ticket-export');
    if (state.exporting) return;
    if (!global.BC_XLSX_LITE || typeof global.BC_XLSX_LITE.downloadXlsx !== 'function') {
      renderListFeedback('Módulo de geração Excel (.xlsx) indisponível.', true);
      return;
    }
    if (!state.items.length) {
      renderListFeedback('Nenhum ingresso carregado para exportar com os filtros atuais.', true);
      return;
    }
    state.exporting = true;
    if (btn) { btn.disabled = true; btn.textContent = 'Exportando...'; }
    renderListFeedback('', false);
    try {
      var rows = state.items.map(function (item) {
        return {
          order_code: item.order_code || '',
          participant_name: item.participant_name || '',
          participant_email: item.participant_email || '',
          participant_phone: item.participant_phone || '',
          package_name: item.package_name || '',
          short_code: item.short_code || '',
          status_label: statusLabel(item),
          credits_label: (item.credits_used || 0) + ' / ' + (item.credits_total || 0),
          inn_name: (item.lodging && item.lodging.inn_name) || '',
          buyer_name: item.buyer_name || '',
          buyer_email: item.buyer_email || '',
          order_total: item.order_total == null ? '' : Number(item.order_total)
        };
      });
      var todayStr = new Date().toISOString().slice(0, 10);
      global.BC_XLSX_LITE.downloadXlsx('ingressos-bc2027-' + todayStr + '.xlsx', 'Ingressos BC 2027', TICKET_EXPORT_COLUMNS, rows);
      renderListFeedback('Planilha Excel (.xlsx) exportada com ' + rows.length + ' ingresso(s).', false);
    } catch (err) {
      renderListFeedback(errorText(err, 'Não foi possível gerar a planilha Excel.'), true);
    } finally {
      state.exporting = false;
      if (btn) { btn.disabled = false; btn.textContent = 'EXPORTAR EXCEL'; }
    }
  }

  // Fase 7 (10/12/2026, Decisão 11): usedOnly lista os créditos JÁ
  // usados, para desmarcar um uso feito por engano.
  async function openActionModal(action, title, desc, showCredit, usedOnly) {
    state.action = action;
    var modal = $('customer-ticket-action-modal');
    var titleEl = $('customer-ticket-action-modal-title');
    var descEl = $('customer-ticket-action-modal-desc');
    var creditWrap = $('customer-ticket-action-credit-wrap');
    var estWrap = $('customer-ticket-action-establishment-wrap');
    var editWrap = $('customer-ticket-edit-wrap');
    var reason = $('customer-ticket-action-reason');
    if (titleEl) titleEl.textContent = title;
    if (descEl) descEl.textContent = desc;
    if (creditWrap) creditWrap.hidden = !showCredit;
    if (editWrap) editWrap.hidden = true;
    // Decisão 11: desmarcar não precisa de estabelecimento — só do
    // crédito já usado e do motivo.
    if (estWrap) estWrap.hidden = !showCredit || !!usedOnly;
    if (reason) reason.value = '';
    renderActionFeedback('', false);
    if (showCredit && state.selected) {
      var select = $('customer-ticket-action-credit');
      var credits = (state.selected.credits || []).filter(function (c) {
        return usedOnly ? c.status === 'usado' : c.status !== 'usado';
      });
      if (select) {
        select.innerHTML = credits.map(function (c) {
          return '<option value="' + escapeHtml(c.service_code) + '">' + escapeHtml(c.label || c.service_code) + ' — ' + escapeHtml(dayLabel(c.day)) + (usedOnly && c.used_at ? ' (usado em ' + escapeHtml(formatDateTime(c.used_at)) + ')' : '') + '</option>';
        }).join('') || '<option value="">' + (usedOnly ? 'Nenhum crédito usado' : 'Nenhum crédito disponível') + '</option>';
      }
      var estSelect = $('customer-ticket-action-establishment');
      if (estSelect && !usedOnly) {
        estSelect.innerHTML = '<option value="">Carregando estabelecimentos…</option>';
        try {
          var establishments = await callRpc('bdc2027_admin_ticket_establishments', {});
          var lodgingInnId = (state.selected.lodging && state.selected.lodging.inn_id) || '';
          estSelect.innerHTML = (Array.isArray(establishments) ? establishments : []).map(function (e) {
            var selected = lodgingInnId && e.inn_id === lodgingInnId ? ' selected' : '';
            return '<option value="' + escapeHtml(e.id) + '"' + selected + '>' + escapeHtml(e.display_name || '—') + '</option>';
          }).join('') || '<option value="">Nenhum estabelecimento aprovado</option>';
        } catch (e) {
          estSelect.innerHTML = '<option value="">Não foi possível carregar os estabelecimentos</option>';
        }
      }
    }
    if (modal) modal.hidden = false;
    if (reason) reason.focus();
  }

  function closeActionModal() {
    var modal = $('customer-ticket-action-modal');
    if (modal) modal.hidden = true;
    var editWrap = $('customer-ticket-edit-wrap');
    if (editWrap) editWrap.hidden = true;
    state.action = null;
  }

  // Editar (decisão de Max, 11/12/2026): corrige os dados cadastrais do
  // participante — nome, telefone, cidade, UF — pela RPC
  // bdc2027_admin_update_participant (motivo + auditoria). O e-mail fica
  // só leitura: o código do quarto e o voucher são validados pelo e-mail
  // cadastrado (a RPC até aceitaria trocar, mas a troca quebraria a
  // resolução da compradora por e-mail e o vínculo do acompanhante).
  function openEditModal() {
    if (!state.selected) return;
    state.action = 'edit';
    var modal = $('customer-ticket-action-modal');
    var titleEl = $('customer-ticket-action-modal-title');
    var descEl = $('customer-ticket-action-modal-desc');
    var creditWrap = $('customer-ticket-action-credit-wrap');
    var estWrap = $('customer-ticket-action-establishment-wrap');
    var editWrap = $('customer-ticket-edit-wrap');
    var reason = $('customer-ticket-action-reason');
    if (titleEl) titleEl.textContent = 'Editar dados do participante';
    if (descEl) descEl.textContent = 'Corrige os dados cadastrais deste participante. O pedido, o pagamento e a credencial não mudam.';
    if (creditWrap) creditWrap.hidden = true;
    if (estWrap) estWrap.hidden = true;
    if (editWrap) editWrap.hidden = false;
    var nameEl = $('customer-ticket-edit-name');
    if (nameEl) nameEl.value = state.selected.participant_name || '';
    var phoneEl = $('customer-ticket-edit-phone');
    if (phoneEl) phoneEl.value = state.selected.participant_phone || '';
    var cityEl = $('customer-ticket-edit-city');
    if (cityEl) cityEl.value = state.selected.participant_city || '';
    var stateEl = $('customer-ticket-edit-state');
    if (stateEl) stateEl.value = state.selected.participant_state || '';
    var emailEl = $('customer-ticket-edit-email');
    if (emailEl) emailEl.value = state.selected.participant_email || '';
    if (reason) reason.value = '';
    renderActionFeedback('', false);
    if (modal) modal.hidden = false;
    if (nameEl) nameEl.focus();
  }

  async function confirmAction() {
    if (!state.selected || !state.action || state.actionBusy) return;
    var reasonEl = $('customer-ticket-action-reason');
    var reason = reasonEl ? reasonEl.value.trim() : '';
    if (reason.length < 5) {
      renderActionFeedback('Informe o motivo (mínimo 5 caracteres).', true);
      return;
    }
    var action = state.action;
    var confirmBtn = $('btn-customer-ticket-action-confirm');
    state.actionBusy = true;
    if (confirmBtn) confirmBtn.disabled = true;
    renderActionFeedback('', false);
    try {
      var result;
      if (action === 'reissue') {
        result = await callRpc('bdc2027_admin_reissue_credential', {
          p_participant_id: state.selected.participant_id, p_reason: reason
        });
        renderDetailFeedback('Credencial reemitida. O código longo mudou; o código curto continua o mesmo. Novo código: ' + (result && result.credential_code ? result.credential_code : '—'), false);
      } else if (action === 'revoke') {
        result = await callRpc('bdc2027_admin_revoke_credential', {
          p_participant_id: state.selected.participant_id, p_reason: reason
        });
        renderDetailFeedback('Voucher revogado. Ele não valida mais no scanner.', false);
      } else if (action === 'mark-used') {
        var select = $('customer-ticket-action-credit');
        var serviceCode = select ? select.value : '';
        if (!serviceCode) {
          renderActionFeedback('Escolha um crédito disponível para marcar como usado.', true);
          return;
        }
        var estSelect = $('customer-ticket-action-establishment');
        var establishmentId = estSelect ? estSelect.value : '';
        result = await callRpc('bdc2027_admin_mark_credit_used', {
          p_participant_id: state.selected.participant_id, p_service_code: serviceCode, p_reason: reason,
          p_establishment_id: establishmentId || null
        });
        if (result && result.ok === false) {
          renderActionFeedback(result.error === 'credito_ja_usado' ? 'Este crédito já estava usado.' : result.error === 'credencial_revogada' ? 'A credencial está revogada.' : result.error === 'estabelecimento_obrigatorio' ? 'Escolha onde o serviço foi usado (o participante não tem hospedagem para usar como padrão).' : 'Este crédito não existe para o participante.', true);
          return;
        }
        renderDetailFeedback('Crédito marcado como usado: ' + ((result && result.service_label) || serviceCode) + '.', false);
      } else if (action === 'void-used') {
        // Decisão 11 (Fase 7): desmarcar um crédito usado por engano.
        // O resgate é anulado (não apagado) e o crédito volta a ficar
        // disponível.
        var voidSelect = $('customer-ticket-action-credit');
        var voidServiceCode = voidSelect ? voidSelect.value : '';
        if (!voidServiceCode) {
          renderActionFeedback('Escolha um crédito usado para desmarcar.', true);
          return;
        }
        result = await callRpc('bdc2027_admin_void_redemption', {
          p_participant_id: state.selected.participant_id, p_service_code: voidServiceCode, p_reason: reason
        });
        if (result && result.ok === false) {
          renderActionFeedback(result.error === 'credito_nao_usado' ? 'Este crédito não está marcado como usado (ou já foi desmarcado).' : 'Não foi possível desmarcar o crédito.', true);
          return;
        }
        renderDetailFeedback('Uso desmarcado: ' + ((result && result.service_label) || voidServiceCode) + ' voltou a ficar disponível. O registro do uso anterior continua na auditoria, marcado como anulado.', false);
      } else if (action === 'edit') {
        var nameEl = $('customer-ticket-edit-name');
        var phoneEl = $('customer-ticket-edit-phone');
        var cityEl = $('customer-ticket-edit-city');
        var stateEl = $('customer-ticket-edit-state');
        var newName = nameEl ? nameEl.value.trim() : '';
        if (!newName) {
          renderActionFeedback('Informe o nome do participante.', true);
          return;
        }
        result = await callRpc('bdc2027_admin_update_participant', {
          p_participant_id: state.selected.participant_id,
          p_payload: {
            full_name: newName,
            phone: phoneEl ? phoneEl.value.trim() : '',
            city: cityEl ? cityEl.value.trim() : '',
            state: stateEl ? stateEl.value.trim() : ''
          },
          p_reason: reason
        });
        renderDetailFeedback('Dados do participante atualizados.', false);
      } else if (action === 'cancel-ticket') {
        result = await callRpc('bdc2027_admin_cancel_ticket', {
          p_participant_id: state.selected.participant_id, p_reason: reason
        });
        if (result && result.ok === false) {
          renderActionFeedback(result.error === 'already_cancelled' ? 'Este ingresso já está cancelado.' : 'Não foi possível cancelar o ingresso.', true);
          return;
        }
        var cancelParts = [];
        if (result && result.kept_code) cancelParts.push('o quarto continua reservado e o código continua vivo para os acompanhantes');
        if (result && result.reservation_cancelled) cancelParts.push('o quarto foi liberado para venda');
        if (result && result.other_participants > 0) cancelParts.push('o pedido continua válido para os outros ' + result.other_participants + ' participante(s)');
        renderDetailFeedback('Ingresso cancelado: o voucher não valida mais.' + (cancelParts.length ? ' ' + cancelParts.join('; ') + '.' : '') + ' O cancelamento fica no histórico.', false);
      }
      closeActionModal();
      await openDetail(state.selected.participant_id);
    } catch (err) {
      renderActionFeedback(errorText(err, 'Não foi possível concluir a ação.'), true);
    } finally {
      state.actionBusy = false;
      if (confirmBtn) confirmBtn.disabled = false;
    }
  }

  async function resendVoucher() {
    if (!state.selected) return;
    renderDetailFeedback('', false);
    try {
      var result = await callRpc('bdc2027_admin_resend_voucher', {
        p_participant_id: state.selected.participant_id
      });
      if (!result || result.ok !== true) {
        renderDetailFeedback('Não foi possível reenviar o voucher.', true);
        return;
      }
      var msg = 'E-mail do voucher enfileirado para ' + (result.recipient || '') + ' (' + (result.template || '') + ').';
      if (result.provider_configured) {
        msg += ' O provedor de e-mail está configurado; o envio segue pela fila.';
      } else {
        msg += ' O provedor de e-mail ainda está desligado, então nada foi enviado de fato — o e-mail fica na fila até o provedor ser ligado.';
      }
      renderDetailFeedback(msg, false);
    } catch (err) {
      renderDetailFeedback(errorText(err, 'Não foi possível reenviar o voucher.'), true);
    }
  }

  /* ------------------------- bind/init ------------------------- */

  function bind() {
    var refresh = $('btn-customer-ticket-refresh');
    if (refresh) refresh.addEventListener('click', load);
    var exportBtn = $('btn-customer-ticket-export');
    if (exportBtn) exportBtn.addEventListener('click', exportExcel);
    var search = $('customer-ticket-search');
    if (search) {
      var timer = null;
      search.addEventListener('input', function () {
        if (timer) clearTimeout(timer);
        timer = setTimeout(load, 320);
      });
    }
    var status = $('customer-ticket-status');
    if (status) status.addEventListener('change', load);

    var back = $('btn-back-customer-ticket-list');
    if (back) back.addEventListener('click', function () {
      state.selected = null;
      renderDetailFeedback('', false);
      showListView();
    });

    var btnEdit = $('btn-ticket-edit');
    if (btnEdit) btnEdit.addEventListener('click', openEditModal);
    var btnDelete = $('btn-ticket-delete');
    if (btnDelete) btnDelete.addEventListener('click', function () {
      var d = state.selected;
      var desc = 'Cancela este ingresso: o pedido é cancelado e o voucher deixa de valer. Nada é apagado — o cancelamento fica no histórico.';
      if (d) {
        if (d.is_buyer && d.room_share && d.room_share.code) {
          desc = 'Cancela este ingresso: o pedido é cancelado e o voucher deixa de valer. O quarto continua reservado e o código do quarto compartilhado continua vivo para os acompanhantes. Nada é apagado — o cancelamento fica no histórico.';
        } else if ((d.tickets_count || 1) > 1) {
          desc = 'Cancela este ingresso: o voucher deste participante deixa de valer. O pedido continua válido para os outros participantes e o quarto continua reservado. Nada é apagado — o cancelamento fica no histórico.';
        } else if (d.lodging && d.lodging.inn_name) {
          desc = 'Cancela este ingresso: o pedido é cancelado, o voucher deixa de valer e o quarto é liberado para venda. Nada é apagado — o cancelamento fica no histórico.';
        }
      }
      openActionModal('cancel-ticket', 'Excluir (cancelar) ingresso?', desc, false);
    });
    var btnReissue = $('btn-ticket-reissue');
    if (btnReissue) btnReissue.addEventListener('click', function () {
      openActionModal('reissue', 'Reemitir credencial?',
        'Gera um código longo novo para o participante. O código antigo deixa de valer e o QR antigo não valida mais. O código curto continua o mesmo.', false);
    });
    var btnRevoke = $('btn-ticket-revoke');
    if (btnRevoke) btnRevoke.addEventListener('click', function () {
      openActionModal('revoke', 'Revogar voucher?',
        'Invalida o voucher deste participante. Depois de revogado, ele não valida mais no scanner. A revogação fica registrada na auditoria.', false);
    });
    var btnMarkUsed = $('btn-ticket-mark-used');
    if (btnMarkUsed) btnMarkUsed.addEventListener('click', function () {
      openActionModal('mark-used', 'Marcar crédito como usado',
        'Registra o uso manualmente, quando a leitura falhou no local (sem câmera, sem internet). O crédito passa a aparecer riscado no admin, na pousada e no voucher do cliente.', true);
    });
    // Fase 7 (10/12/2026, Decisão 11): desmarcar um uso feito por
    // engano — só o admin, com motivo; o crédito volta a ficar
    // disponível e a anulação fica na auditoria.
    var btnVoidUsed = $('btn-ticket-void-used');
    if (btnVoidUsed) btnVoidUsed.addEventListener('click', function () {
      openActionModal('void-used', 'Desmarcar crédito usado por engano',
        'Anula o registro de uso deste crédito (ele volta a ficar disponível). O registro anterior não é apagado — fica marcado como anulado, com quem fez, quando e por quê.', true, true);
    });
    var btnResend = $('btn-ticket-resend');
    if (btnResend) btnResend.addEventListener('click', resendVoucher);
    var btnHistory = $('btn-ticket-history');
    if (btnHistory) btnHistory.addEventListener('click', function () {
      var view = $('customer-ticket-history-view');
      if (!view) return;
      view.hidden = !view.hidden;
      if (!view.hidden) view.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    var modal = $('customer-ticket-action-modal');
    if (modal) modal.addEventListener('click', function (e) { if (e.target === modal) closeActionModal(); });
    var btnCancel = $('btn-customer-ticket-action-cancel');
    if (btnCancel) btnCancel.addEventListener('click', closeActionModal);
    var btnConfirm = $('btn-customer-ticket-action-confirm');
    if (btnConfirm) btnConfirm.addEventListener('click', confirmAction);
    var reasonEl = $('customer-ticket-action-reason');
    if (reasonEl) reasonEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); confirmAction(); }
    });
  }

  function init() {
    if (global.__adminTicketInitialized) return;
    global.__adminTicketInitialized = true;
    bind();
  }

  global.AdminTicket = {
    init: init,
    load: load,
    openDetail: openDetail,
    exportExcel: exportExcel
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
