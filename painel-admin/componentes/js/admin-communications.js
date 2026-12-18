/* Painel admin — Comunicações: fila de e-mails do evento.
   RPCs de notificação preservadas; nada é enviado por aqui.
   Reprocessar só no item falhado dentro do limite. */
(function (global) {
  'use strict';

  var state = {
    items: [],
    overview: null,
    provider: null,
    urls: null,
    urlsChecked: false,
    selected: null,
    loading: false,
    retryBusy: false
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
  // (cada arquivo é um IIFE próprio). O destinatário é um e-mail (sem
  // espaços), então o split devolve o e-mail inteiro — o helper existe
  // para manter o mesmo padrão de coluna fixa das outras abas.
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
    if (error.code === '42501') return 'Acesso negado.';
    if (error.code === 'P0002') return 'Registro não encontrado.';
    if (error.code === '22023') return msg;
    return msg;
  }

  async function callRpc(name, params) {
    var client = getClient();
    if (!client) throw new Error('Sessão indisponível. Entre novamente.');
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

  /* Rótulos em português dos 14 tipos da política (Decisão 63) e
     dos tipos antigos que ainda existem na fila (só no site). */
  var EVENT_TYPE_LABELS = {
    order_payment_confirmed: 'Pagamento confirmado',
    order_cancelled: 'Pedido cancelado',
    order_action_required: 'Ação necessária no pedido',
    order_payment_failed: 'Falha no pagamento',
    installment_reminder: 'Lembrete Pix parcelado',
    installment_deadline_warning: 'Aviso de prazo Pix parcelado',
    installment_suspended: 'Venda suspensa',
    installment_final_warning: 'Última chance Pix parcelado',
    installment_extended: 'Prazo prorrogado',
    installment_cancelled: 'Cancelamento por falta de quitação',
    owner_corrections_requested: 'Correções solicitadas',
    owner_registration_approved: 'Cadastro aprovado',
    owner_registration_rejected: 'Cadastro rejeitado',
    participant_invite: 'Convite do voucher',
    room_companion_invite: 'Convite do quarto compartilhado',
    lodging_sold_to_owner: 'Quarto vendido (aviso à pousada)',
    owner_registration_updated: 'Cadastro atualizado',
    unit_blocked: 'Quarto bloqueado',
    inn_changed_to_participant: 'Troca de pousada',
    lodging_room_changed: 'Troca de quarto',
    order_created: 'Pedido criado',
    order_pending_payment: 'Aguardando pagamento',
    admin_order_attention: 'Atenção do admin',
    lodging_requested: 'Reserva criada',
    lodging_unit_pending: 'Unidade pendente',
    admin_lodging_unit_pending: 'Unidade pendente (admin)',
    admin_owner_corrections: 'Cópia de correções (admin)',
    notification_failed: 'Falha de notificação',
    partner_establishment_trashed: 'Estabelecimento na lixeira',
    partner_establishment_restored: 'Estabelecimento restaurado'
  };

  function eventTypeLabel(type) {
    return EVENT_TYPE_LABELS[type] || type || '—';
  }

  function audienceLabel(audience) {
    if (audience === 'participant') return 'Participante';
    if (audience === 'owner') return 'Parceiro';
    if (audience === 'admin') return 'Admin';
    return audience || '—';
  }

  function statusLabel(status) {
    if (status === 'pending') return 'Na fila';
    if (status === 'awaiting_provider') return 'Aguardando envio';
    if (status === 'processing') return 'Enviando';
    if (status === 'sent') return 'Enviado';
    if (status === 'failed') return 'Falhou';
    if (status === 'cancelled') return 'Cancelado';
    if (status === 'skipped') return 'Ignorado';
    return status || '—';
  }

  function statusBadge(item) {
    var st = item && item.status;
    var cls = st === 'sent' ? 'is-sent' : (st === 'failed' || st === 'cancelled') ? 'is-failed'
      : (st === 'pending' || st === 'awaiting_provider' || st === 'processing') ? 'is-pending' : '';
    return '<span class="comm-status ' + cls + '"><i aria-hidden="true"></i>' + escapeHtml(statusLabel(st)) + '</span>';
  }

  function outcomeLabel(outcome) {
    if (outcome === 'sent' || outcome === 'delivered') return 'Enviado';
    if (outcome === 'failed' || outcome === 'error') return 'Falhou';
    if (outcome === 'skipped') return 'Ignorado';
    if (outcome === 'cancelled') return 'Cancelado';
    if (outcome === 'pending' || outcome === 'processing') return 'Na fila';
    return outcome || '—';
  }

  function actorEmail() {
    var el = $('header-user-email');
    var email = el ? (el.textContent || '').trim() : '';
    return email || 'admin';
  }

  /* ------------------------- feedback ------------------------- */

  function renderListFeedback(message, isError) {
    var el = $('comm-list-feedback');
    if (!el) return;
    if (!message) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false;
    el.textContent = message;
    el.classList.toggle('customer-feedback--error', !!isError);
    el.classList.toggle('customer-feedback--ok', !isError);
  }

  function renderDetailFeedback(message, isError) {
    var el = $('comm-detail-feedback');
    if (!el) return;
    if (!message) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false;
    el.textContent = message;
    el.classList.toggle('customer-feedback--error', !!isError);
    el.classList.toggle('customer-feedback--ok', !isError);
  }

  /* ------------------------- provedor + resumo ------------------------- */

  function renderProvider() {
    var box = $('comm-provider-card');
    if (!box) return;
    var p = state.provider || {};
    var configured = p.configured === true;
    var warnings = [];
    if (state.urlsChecked && (!state.urls || !state.urls.sales_base_url || !state.urls.minha_conta_url)) {
      warnings.push('Links do fluxo ainda não configurados.');
    }
    var runner = state.overview && state.overview.scheduled_runner;
    if (runner && runner !== 'ok' && runner !== 'ativo') warnings.push('Envio automático desligado.');
    box.innerHTML =
      '<div class="comm-provider-head">' +
        '<div><span class="comm-eyebrow">Envio de e-mails</span>' +
        '<strong>' + (configured ? 'Ligado' : 'Desligado') + '</strong></div>' +
        '<span class="comm-status ' + (configured ? 'is-sent' : 'is-failed') + '"><i aria-hidden="true"></i>' +
          (configured ? 'Ativo' : 'Desligado') + '</span>' +
      '</div>' +
      (configured && p.domain ? '<p class="comm-provider-meta">Remetente: ' + escapeHtml(p.domain) +
        (p.activated_at ? ' · desde ' + escapeHtml(formatDateTime(p.activated_at)) : '') + '</p>' : '') +
      warnings.map(function (w) { return '<p class="comm-provider-warning">' + escapeHtml(w) + '</p>'; }).join('');
  }

  function renderMetrics() {
    var counts = (state.overview && state.overview.counts) || {};
    function n(key) {
      var v = counts[key];
      return typeof v === 'number' ? v : (parseInt(v, 10) || 0);
    }
    var total = $('comm-metric-total');
    var pending = $('comm-metric-pending');
    var sent = $('comm-metric-sent');
    var failed = $('comm-metric-failed');
    var cancelled = $('comm-metric-cancelled');
    // Pendente = na fila (pending) + esperando o provedor
    // (awaiting_provider): nos dois casos nada foi enviado ainda.
    if (total) total.textContent = String(state.overview && typeof state.overview.total === 'number' ? state.overview.total : n('pending') + n('awaiting_provider') + n('processing') + n('sent') + n('failed') + n('cancelled') + n('skipped'));
    if (pending) pending.textContent = String(n('pending') + n('awaiting_provider'));
    if (sent) sent.textContent = String(n('sent'));
    if (failed) failed.textContent = String(n('failed'));
    if (cancelled) cancelled.textContent = String(n('cancelled'));
  }

  /* ------------------------- lista ------------------------- */

  function getFilterParams() {
    var search = $('comm-search');
    var status = $('comm-status');
    var type = $('comm-type');
    return {
      p_search: search ? search.value.trim() : '',
      p_status: status ? status.value : '',
      p_event_type: type ? type.value : ''
    };
  }

  function canRetry(item) {
    // Decisão 56: até 3 tentativas; depois fica failed para o Max
    // reprocessar — mas o servidor recusa se o limite estourou.
    // O botão só aparece quando o reprocessar pode funcionar.
    return item && item.status === 'failed' &&
      (item.attempts == null || item.max_attempts == null || item.attempts < item.max_attempts);
  }

  function renderList() {
    var tbody = $('comm-list-tbody');
    if (!tbody) return;
    if (!state.items.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="customer-table-state">Nenhum e-mail encontrado.</td></tr>';
      return;
    }
    tbody.innerHTML = state.items.map(function (item) {
      var attempts = (item.attempts == null ? 0 : item.attempts) + ' / ' + (item.max_attempts == null ? '—' : item.max_attempts);
      var actions = '<div class="comm-row-actions">' +
        '<button type="button" class="btn btn--secondary adm-customer-action" data-comm-detail="' + escapeHtml(item.id) + '">Ver ficha</button>' +
        (canRetry(item) ? '<button type="button" class="btn btn--primary adm-customer-action" data-comm-retry="' + escapeHtml(item.id) + '">Reprocessar</button>' : '') +
        '</div>';
      return '<tr>' +
        '<td><strong class="customer-name">' + splitNameForMobile(item.recipient_email) + '</strong>' +
          '<span class="customer-row-meta">' + escapeHtml(audienceLabel(item.audience)) + '</span></td>' +
        '<td>' + escapeHtml(eventTypeLabel(item.event_type)) + '</td>' +
        '<td>' + escapeHtml(item.subject || '—') + '</td>' +
        '<td>' + statusBadge(item) + '</td>' +
        '<td>' + escapeHtml(attempts) + '</td>' +
        '<td class="comm-date">' + escapeHtml(formatDateTime(item.created_at)) + '</td>' +
        '<td>' + actions + '</td>' +
      '</tr>';
    }).join('');
    tbody.querySelectorAll('[data-comm-detail]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openDetail(btn.getAttribute('data-comm-detail'));
      });
    });
    tbody.querySelectorAll('[data-comm-retry]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        retryItem(btn.getAttribute('data-comm-retry'));
      });
    });
  }

  async function loadUrls() {
    // Leitura direta em settings (só as duas chaves de URL). O admin
    // autenticado é staff, então a política de leitura permite.
    // Qualquer falha some com o aviso — a aba não depende disso.
    state.urlsChecked = false;
    state.urls = null;
    try {
      var client = getClient();
      if (!client) return;
      var res = await client.from('app_bdc2027_settings')
        .select('key, value')
        .in('key', ['sales_base_url', 'minha_conta_url']);
      if (res.error) return;
      var urls = {};
      (res.data || []).forEach(function (row) {
        var v = row.value;
        if (v && typeof v === 'object') v = v.value != null ? v.value : (v.url != null ? v.url : '');
        if (typeof v === 'string' && v.trim()) urls[row.key] = v.trim();
      });
      state.urls = urls;
      state.urlsChecked = true;
    } catch (e) { /* sem aviso de URLs — a aba segue sem ele */ }
  }

  async function load() {
    if (state.loading) return;
    var panel = $('tab-communications');
    if (!panel) return;
    state.loading = true;
    renderListFeedback('', false);
    var tbody = $('comm-list-tbody');
    if (tbody) tbody.innerHTML = '<tr><td colspan="7" class="customer-table-state">Carregando…</td></tr>';
    try {
      var params = getFilterParams();
      var overview = await callRpc('bdc2027_notification_overview', {});
      state.overview = overview || {};
      state.provider = (overview && overview.provider) || await callRpc('bdc2027_notification_provider_state', {});
      await loadUrls();
      var data = await callRpc('bdc2027_notification_list', {
        p_status: params.p_status || null,
        p_event_type: params.p_event_type || null,
        p_audience: null,
        p_recipient: params.p_search || null,
        p_from: null,
        p_to: null,
        p_limit: PAGE_LIMIT
      });
      state.items = Array.isArray(data) ? data : [];
      renderProvider();
      renderMetrics();
      renderList();
    } catch (err) {
      state.items = [];
      state.overview = null;
      state.provider = null;
      renderProvider();
      renderMetrics();
      renderList();
      renderListFeedback(errorText(err, 'Não foi possível carregar.'), true);
    } finally {
      state.loading = false;
    }
  }

  /* ------------------------- ficha ------------------------- */

  function summaryRow(label, value) {
    return '<div class="comm-fact"><span class="comm-fact-label">' + escapeHtml(label) + '</span><strong>' + value + '</strong></div>';
  }

  function renderDetail(d) {
    var container = $('comm-detail');
    if (!container) return;
    state.selected = d;
    var history = Array.isArray(d.attempts_history) ? d.attempts_history : [];
    var historyHtml = history.length ? history.map(function (h) {
      return '<div class="comm-history-item"><div class="comm-history-head">' +
        '<strong>Tentativa ' + escapeHtml(h.attempt_no == null ? '—' : h.attempt_no) + '</strong>' +
        '<span class="comm-status ' + ((h.outcome === 'sent' || h.outcome === 'delivered') ? 'is-sent' : (h.outcome === 'failed' || h.outcome === 'error') ? 'is-failed' : 'is-pending') + '"><i aria-hidden="true"></i>' + escapeHtml(outcomeLabel(h.outcome)) + '</span></div>' +
        '<span class="customer-row-meta">' + escapeHtml(formatDateTime(h.finished_at || h.started_at)) +
        (h.actor_label ? ' · ' + escapeHtml(h.actor_label) : '') + '</span>' +
        (h.error_message ? '<p class="comm-history-error">' + escapeHtml(h.error_message) + '</p>' : '') + '</div>';
    }).join('') : '<p class="comm-empty">Nenhuma tentativa registrada.</p>';
    container.innerHTML =
      '<section class="comm-detail-card" aria-label="Ficha do e-mail">' +
        '<div class="comm-detail-top">' +
          '<div class="comm-detail-title-wrap"><span class="comm-eyebrow">' + escapeHtml(eventTypeLabel(d.event_type)) + ' · ' + escapeHtml(audienceLabel(d.audience)) + '</span>' +
          '<h3 class="comm-detail-title">' + escapeHtml(d.recipient_email || '—') + '</h3></div>' +
          '<div class="comm-detail-actions">' +
            (canRetry(d) ? '<button type="button" class="btn btn--primary" id="btn-comm-detail-retry">Reprocessar</button>' : '') +
            '<button type="button" class="btn btn--secondary" id="btn-comm-detail-close">Fechar</button>' +
          '</div>' +
        '</div>' +
        '<div class="comm-facts">' +
          summaryRow('Assunto', escapeHtml(d.subject || '—')) +
          summaryRow('Situação', statusBadge(d)) +
          summaryRow('Tentativas', escapeHtml(String(d.attempts == null ? 0 : d.attempts) + ' / ' + (d.max_attempts == null ? '—' : d.max_attempts))) +
          summaryRow('Criado em', escapeHtml(formatDateTime(d.created_at))) +
          summaryRow('Última tentativa', escapeHtml(formatDateTime(d.last_attempt_at))) +
          summaryRow('Enviado em', escapeHtml(formatDateTime(d.sent_at))) +
          (d.last_error ? summaryRow('Último erro', escapeHtml(d.last_error)) : '') +
        '</div>' +
        '<h4 class="comm-section-title">Prévia do e-mail</h4>' +
        '<pre class="comm-email-preview">' + escapeHtml(d.body || 'Sem texto registrado.') + '</pre>' +
        '<h4 class="comm-section-title">Tentativas</h4>' +
        '<div class="comm-history">' + historyHtml + '</div>' +
      '</section>';
    var closeBtn = $('btn-comm-detail-close');
    if (closeBtn) closeBtn.addEventListener('click', function () {
      container.innerHTML = '';
      state.selected = null;
    });
    var retryBtn = $('btn-comm-detail-retry');
    if (retryBtn) retryBtn.addEventListener('click', function () { retryItem(d.id); });
    try { container.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
  }

  async function openDetail(id) {
    if (!id) return;
    var container = $('comm-detail');
    if (container) container.innerHTML = '<p class="comm-empty">Carregando ficha…</p>';
    renderDetailFeedback('', false);
    try {
      var d = await callRpc('bdc2027_notification_detail', { p_id: id });
      if (!d) throw new Error('E-mail não encontrado.');
      renderDetail(d);
    } catch (err) {
      if (container) container.innerHTML = '';
      renderDetailFeedback(errorText(err, 'Não foi possível carregar a ficha.'), true);
    }
  }

  /* ------------------------- reprocessar ------------------------- */

  var retryPendingId = null;

  function closeRetryModal() {
    var modal = $('comm-retry-modal');
    if (modal) modal.hidden = true;
    retryPendingId = null;
  }

  function retryItem(id) {
    if (!id || state.retryBusy) return;
    var item = null;
    state.items.forEach(function (it) { if (String(it.id) === String(id)) item = it; });
    if (state.selected && String(state.selected.id) === String(id)) item = state.selected;
    if (item && !canRetry(item)) {
      renderListFeedback('Este e-mail não pode ser reprocessado.', true);
      return;
    }
    retryPendingId = id;
    var modal = $('comm-retry-modal');
    var text = $('comm-retry-text');
    if (text) text.textContent = item && item.recipient_email
      ? 'O e-mail para ' + item.recipient_email + ' volta para a fila.'
      : 'Ele volta para a fila.';
    if (modal) modal.hidden = false;
    var confirmBtn = $('btn-comm-retry-confirm');
    if (confirmBtn) confirmBtn.focus();
  }

  async function confirmRetry() {
    var id = retryPendingId;
    closeRetryModal();
    if (!id || state.retryBusy) return;
    state.retryBusy = true;
    renderListFeedback('', false);
    try {
      await callRpc('bdc2027_notification_retry', { p_id: id, p_actor: actorEmail() });
      renderListFeedback('Voltou para a fila.', false);
      var container = $('comm-detail');
      if (container) container.innerHTML = '';
      state.selected = null;
      await load();
    } catch (err) {
      renderListFeedback(errorText(err, 'Não foi possível reprocessar.'), true);
    } finally {
      state.retryBusy = false;
    }
  }

  /* ------------------------- bind/init ------------------------- */

  function sectionIsActive() {
    var panel = $('tab-communications');
    return !!(panel && panel.classList.contains('active'));
  }

  function bind() {
    var refresh = $('btn-comm-refresh');
    if (refresh) refresh.addEventListener('click', load);
    var search = $('comm-search');
    if (search) {
      var timer = null;
      search.addEventListener('input', function () {
        if (timer) clearTimeout(timer);
        timer = setTimeout(load, 320);
      });
    }
    var status = $('comm-status');
    if (status) status.addEventListener('change', load);
    var type = $('comm-type');
    if (type) type.addEventListener('change', load);
    // A troca de abas é genérica no app.js (só troca a classe active);
    // a aba carrega quando o Max clica nela — e também quando ela já
    // vem ativa do estado salvo da navegação (restauração do app.js).
    var retryCancel = $('btn-comm-retry-cancel');
    if (retryCancel) retryCancel.addEventListener('click', closeRetryModal);
    var retryConfirm = $('btn-comm-retry-confirm');
    if (retryConfirm) retryConfirm.addEventListener('click', confirmRetry);
    var retryModal = $('comm-retry-modal');
    if (retryModal) {
      retryModal.addEventListener('click', function (event) {
        if (event.target === retryModal) closeRetryModal();
      });
      retryModal.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') closeRetryModal();
      });
    }
    var navBtn = document.querySelector('.nav-tab[data-tab="tab-communications"]');
    if (navBtn) navBtn.addEventListener('click', load);
    setTimeout(function () { if (sectionIsActive()) load(); }, 0);
  }

  function init() {
    if (global.__adminCommunicationsInitialized) return;
    global.__adminCommunicationsInitialized = true;
    bind();
  }

  global.AdminCommunications = {
    init: init,
    load: load,
    openDetail: openDetail
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
