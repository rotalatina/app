/* ============================================================
   PAINEL ADMIN — Comunicações (10/12/2026, Decisões 57 e 66)
   ------------------------------------------------------------
   A aba Comunicações mostra a fila de e-mails do evento — o que
   foi enviado, o que falhou e o que está na fila — via as RPCs
   de notificação (nenhuma tela chamava nenhuma delas até aqui):
   - bdc2027_notification_overview (resumo por status + provedor)
   - bdc2027_notification_provider_state (provedor configurado?)
   - bdc2027_notification_list (lista + filtros)
   - bdc2027_notification_detail (ficha + prévia do e-mail)
   - bdc2027_notification_retry (Reprocessar um item falhado)
   O template notification_failed continua inativo (Decisão 66):
   o Max vê as falhas aqui, nesta aba. Nada é enviado por aqui —
   o envio depende do provedor + consumidor (Decisões 53–55),
   ainda desligados: o executor agendado está indisponível
   (overview.scheduled_runner = 'indisponivel_pg_cron').
   O Reprocessar só aparece no item falhado dentro do limite de
   tentativas (o servidor recusa fora do limite). Não há botão
   destrutivo nesta aba: nada de excluir em massa, nada de
   cancelar — o cancelamento da compradora segue pendente de
   decisão (decisão 4 do quarto compartilhado).
   O aviso de URLs faltando lê app_bdc2027_settings pelo mesmo
   cliente do admin (o provider_state não informa as URLs);
   se a leitura falhar, o aviso some sem quebrar a aba.
   Padrão mobile igual ao de Contas/Formulário/Ingresso e
   Hospedagens vendidas: caixas auto-fit (2 colunas) + coluna
   Destinatário fixa (sticky). O crédito interno de R$ 350 nunca
   aparece aqui.
   ============================================================ */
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

  /* Rótulos em português dos 14 tipos da política (Decisão 63) e
     dos tipos antigos que ainda existem na fila (só no site). */
  var EVENT_TYPE_LABELS = {
    order_payment_confirmed: 'Pagamento confirmado',
    order_cancelled: 'Pedido cancelado',
    order_action_required: 'Ação necessária no pedido',
    order_payment_failed: 'Falha no pagamento',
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
    order_created: 'Pedido criado (só no site)',
    order_pending_payment: 'Aguardando pagamento (só no site)',
    admin_order_attention: 'Atenção do admin (só no painel)',
    lodging_requested: 'Reserva criada (só no site)',
    lodging_unit_pending: 'Unidade pendente (só no site)',
    admin_lodging_unit_pending: 'Unidade pendente (só no painel)',
    admin_owner_corrections: 'Cópia de correções (só no painel)',
    notification_failed: 'Falha de notificação (só no painel)',
    partner_establishment_trashed: 'Estabelecimento na lixeira (só no painel)',
    partner_establishment_restored: 'Estabelecimento restaurado (só no painel)'
  };

  function eventTypeLabel(type) {
    return EVENT_TYPE_LABELS[type] || type || '—';
  }

  function audienceLabel(audience) {
    if (audience === 'participant') return 'Participante';
    if (audience === 'owner') return 'Dono (parceiro)';
    if (audience === 'admin') return 'Admin';
    return audience || '—';
  }

  function statusLabel(status) {
    if (status === 'pending') return 'Pendente';
    if (status === 'awaiting_provider') return 'Aguardando provedor';
    if (status === 'processing') return 'Enviando';
    if (status === 'sent') return 'Enviado';
    if (status === 'failed') return 'Falhou';
    if (status === 'cancelled') return 'Cancelado';
    if (status === 'skipped') return 'Ignorado';
    return status || '—';
  }

  function statusBadge(item) {
    var label = statusLabel(item && item.status);
    if (item && item.status === 'sent') return '<span class="partner-status-badge partner-status-badge--active">' + escapeHtml(label) + '</span>';
    if (item && (item.status === 'failed' || item.status === 'cancelled')) return '<span class="partner-status-badge partner-status-badge--blocked">' + escapeHtml(label) + '</span>';
    return '<span class="partner-status-badge partner-status-badge--pending">' + escapeHtml(label) + '</span>';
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
    var html = '<div class="comm-provider-head">' +
      '<strong>' + (configured ? 'Provedor de e-mail configurado' : 'Provedor de e-mail desligado') + '</strong>' +
      '<span class="partner-status-badge ' + (configured ? 'partner-status-badge--active' : 'partner-status-badge--blocked') + '">' +
      (configured ? 'Ativo' : 'Desligado') + '</span></div>';
    if (configured) {
      html += '<p class="gp-muted">Domínio remetente: <strong style="color:#F8FAFC;">' + escapeHtml(p.domain || '—') + '</strong>' +
        (p.activated_at ? ' · ativado em ' + escapeHtml(formatDateTime(p.activated_at)) : '') + '.</p>';
    } else {
      html += '<p class="gp-muted">' + escapeHtml(p.reason || 'EMAIL_SENDING_DISABLED — nenhum domínio remetente está publicado e habilitado.') + '</p>' +
        '<p class="gp-muted">Nada foi enviado até aqui: 0 tentativas de envio na vida do sistema. Os e-mails ficam na fila até o provedor ser ligado (Decisões 53 e 65).</p>';
    }
    // Decisão 60: sem as URLs o e-mail sai com o link vazio. O
    // provider_state não informa as URLs — a leitura é direta em
    // settings (mesmo cliente do admin); se falhar, o aviso some.
    if (state.urlsChecked) {
      var missing = [];
      if (!state.urls || !state.urls.sales_base_url) missing.push('sales_base_url');
      if (!state.urls || !state.urls.minha_conta_url) missing.push('minha_conta_url');
      if (missing.length) {
        html += '<p class="comm-provider-warning">Faltam as URLs do fluxo (' + escapeHtml(missing.join(' e ')) + ') — o convite do quarto compartilhado e o e-mail do voucher sairiam com o link vazio. As URLs só funcionam depois da publicação do fluxo na Hostinger.</p>';
      }
    }
    var runner = state.overview && state.overview.scheduled_runner;
    if (runner === 'indisponivel_pg_cron') {
      html += '<p class="comm-provider-warning">O executor agendado está indisponível — o envio automático ainda não roda; as comunicações ficam na fila até o consumidor ser ligado (Decisões 54 e 55).</p>';
    }
    box.innerHTML = html;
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
      tbody.innerHTML = '<tr><td colspan="7" class="customer-table-state">Nenhuma comunicação encontrada com os filtros atuais.</td></tr>';
      return;
    }
    tbody.innerHTML = state.items.map(function (item) {
      var attempts = (item.attempts == null ? 0 : item.attempts) + ' / ' + (item.max_attempts == null ? '—' : item.max_attempts);
      var actions = '<div style="display:flex;gap:0.4rem;flex-wrap:wrap;">' +
        '<button type="button" class="btn btn--secondary btn--sm" data-comm-detail="' + escapeHtml(item.id) + '">Ver</button>' +
        (canRetry(item) ? '<button type="button" class="btn btn--primary btn--sm" data-comm-retry="' + escapeHtml(item.id) + '">Reprocessar</button>' : '') +
        '</div>';
      return '<tr>' +
        '<td><strong class="customer-name">' + splitNameForMobile(item.recipient_email) + '</strong>' +
          '<span class="customer-row-meta">' + escapeHtml(audienceLabel(item.audience)) + '</span></td>' +
        '<td>' + escapeHtml(eventTypeLabel(item.event_type)) +
          '<span class="customer-row-meta">' + escapeHtml(item.template_id || '') + '</span></td>' +
        '<td>' + escapeHtml(item.subject || '—') + '</td>' +
        '<td>' + statusBadge(item) + '</td>' +
        '<td>' + escapeHtml(attempts) + '</td>' +
        '<td style="white-space:nowrap;">' + escapeHtml(formatDateTime(item.created_at)) + '</td>' +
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
    if (tbody) tbody.innerHTML = '<tr><td colspan="7" class="customer-table-state">Carregando comunicações…</td></tr>';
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
      renderListFeedback(errorText(err, 'Não foi possível carregar as comunicações.'), true);
    } finally {
      state.loading = false;
    }
  }

  /* ------------------------- ficha ------------------------- */

  function summaryRow(label, value) {
    return '<div><span class="customer-summary-label">' + escapeHtml(label) + '</span><strong>' + value + '</strong></div>';
  }

  function renderDetail(d) {
    var container = $('comm-detail');
    if (!container) return;
    state.selected = d;
    var history = Array.isArray(d.attempts_history) ? d.attempts_history : [];
    var historyHtml = history.length ? history.map(function (h) {
      return '<div class="customer-msg-item"><strong>' + escapeHtml('Tentativa ' + (h.attempt_no == null ? '—' : h.attempt_no) + ' · ' + (h.outcome || '—')) + '</strong>' +
        '<span class="customer-row-meta">' + escapeHtml(formatDateTime(h.finished_at || h.started_at)) +
        (h.actor_label ? ' · ' + escapeHtml(h.actor_label) : '') +
        (h.provider_message_id ? ' · id do provedor: ' + escapeHtml(h.provider_message_id) : '') +
        (h.error_message ? ' · ' + escapeHtml(h.error_message) : '') + '</span></div>';
    }).join('') : '<p class="gp-muted">Nenhuma tentativa registrada para esta comunicação.</p>';
    container.innerHTML =
      '<div class="allocation-box" style="margin-top:1rem;">' +
        '<div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:0.5rem;">' +
          '<div><h3 style="margin:0;">Comunicação — ' + escapeHtml(d.recipient_email || '—') + '</h3>' +
          '<p style="margin:0.35rem 0 0;color:#94A3B8;font-size:0.85rem;">' + escapeHtml(eventTypeLabel(d.event_type)) + ' · ' + escapeHtml(audienceLabel(d.audience)) + '</p></div>' +
          '<button type="button" class="btn btn--secondary btn--sm" id="btn-comm-detail-close">Fechar ficha</button>' +
        '</div>' +
        '<div class="customer-summary-grid" style="margin-top:0.75rem;">' +
          summaryRow('Assunto', escapeHtml(d.subject || '—')) +
          summaryRow('Destinatário', escapeHtml(d.recipient_email || '—')) +
          summaryRow('Tipo', escapeHtml(eventTypeLabel(d.event_type))) +
          summaryRow('Template', escapeHtml(d.template_id || '—')) +
          summaryRow('Status', statusBadge(d)) +
          summaryRow('Tentativas', escapeHtml(String(d.attempts == null ? 0 : d.attempts) + ' / ' + (d.max_attempts == null ? '—' : d.max_attempts))) +
          summaryRow('Último erro', escapeHtml(d.last_error || '—') + (d.error_code ? ' (' + escapeHtml(d.error_code) + ')' : '')) +
          summaryRow('Última tentativa', escapeHtml(formatDateTime(d.last_attempt_at))) +
          summaryRow('Enviado em', escapeHtml(formatDateTime(d.sent_at))) +
          summaryRow('Criado em', escapeHtml(formatDateTime(d.created_at))) +
          summaryRow('Id do provedor', escapeHtml(d.provider_message_id || '—')) +
        '</div>' +
        (canRetry(d) ? '<div style="margin-top:0.75rem;"><button type="button" class="btn btn--primary btn--sm" id="btn-comm-detail-retry">Reprocessar</button></div>' : '') +
        '<h4 class="partners-detail-subheading" style="margin-top:1rem;">Prévia do e-mail</h4>' +
        '<pre class="comm-email-preview">' + escapeHtml(d.body || 'Sem corpo registrado.') + '</pre>' +
        '<h4 class="partners-detail-subheading">Histórico de tentativas</h4>' +
        '<div class="customer-msg-list">' + historyHtml + '</div>' +
      '</div>';
    var closeBtn = $('btn-comm-detail-close');
    if (closeBtn) closeBtn.addEventListener('click', function () {
      container.innerHTML = '';
      state.selected = null;
    });
    var retryBtn = $('btn-comm-detail-retry');
    if (retryBtn) retryBtn.addEventListener('click', function () {
      retryItem(d.id);
    });
    try { container.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
  }

  async function openDetail(id) {
    if (!id) return;
    var container = $('comm-detail');
    if (container) container.innerHTML = '<p class="gp-muted" style="margin:1rem 0;">Carregando ficha…</p>';
    renderDetailFeedback('', false);
    try {
      var d = await callRpc('bdc2027_notification_detail', { p_id: id });
      if (!d) throw new Error('Comunicação não encontrada.');
      renderDetail(d);
    } catch (err) {
      if (container) container.innerHTML = '';
      renderDetailFeedback(errorText(err, 'Não foi possível carregar a ficha da comunicação.'), true);
    }
  }

  /* ------------------------- reprocessar ------------------------- */

  async function retryItem(id) {
    if (!id || state.retryBusy) return;
    var item = null;
    state.items.forEach(function (it) { if (String(it.id) === String(id)) item = it; });
    if (state.selected && String(state.selected.id) === String(id)) item = state.selected;
    if (item && !canRetry(item)) {
      renderListFeedback('Esta comunicação não pode ser reprocessada (já enviada ou limite de tentativas atingido).', true);
      return;
    }
    if (!global.confirm('Reprocessar esta comunicação? Ela volta para a fila como pendente.')) return;
    state.retryBusy = true;
    renderListFeedback('', false);
    try {
      var result = await callRpc('bdc2027_notification_retry', {
        p_id: id,
        p_actor: actorEmail()
      });
      renderListFeedback('Comunicação reprocessada — voltou para a fila como pendente (' + ((result && result.attempts) || 0) + ' tentativa(s) registrada(s)).', false);
      var container = $('comm-detail');
      if (container) container.innerHTML = '';
      state.selected = null;
      await load();
    } catch (err) {
      renderListFeedback(errorText(err, 'Não foi possível reprocessar a comunicação.'), true);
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
