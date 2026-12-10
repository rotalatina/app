/* ============================================================
   PAINEL ADMIN — Clientes → Contas (OS 84761-B)
   ------------------------------------------------------------
   Consome exclusivamente as RPCs aplicadas na OS 84761-A:
   - bdc2027_admin_customer_accounts_list
   - bdc2027_admin_customer_account_detail
   - bdc2027_admin_customer_account_update
   - bdc2027_admin_customer_account_delete
   - bdc2027_admin_customer_send_message
   - bdc2027_admin_customer_list_messages
   Zero service_role • zero dados fictícios • erros explícitos.
   ============================================================ */
(function (global) {
  'use strict';

  var state = {
    items: [],
    counts: { active: 0, deleted: 0, total: 0 },
    selected: null,
    messages: [],
    loading: false,
    detailLoading: false,
    saving: false,
    sending: false,
    forms: [],
    formCounts: { submitted: 0, reviewed: 0, total: 0 },
    selectedForm: null,
    formAudit: [],
    formsLoading: false,
    formDetailLoading: false,
    formSaving: false
  };

  var MAX_MESSAGE = 500;

  function $(id) { return document.getElementById(id); }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getClient() {
    if (!global.AdminAuth || typeof global.AdminAuth.getClient !== 'function') return null;
    try { return global.AdminAuth.getClient(); } catch (e) { return null; }
  }

  function errorText(error, fallback) {
    if (!error) return fallback;
    var msg = error.message || error.details || error.hint || fallback;
    if (error.code === '42501') return 'Acesso negado: esta operação exige permissão administrativa ativa.';
    if (error.code === 'P0002') return 'Conta de cliente não encontrada.';
    if (error.code === '23505') return 'Este e-mail já está em uso por outra conta.';
    if (error.code === '23514') return msg;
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

  function digitsOnly(v) { return String(v || '').replace(/\D/g, ''); }
  function formatCpf(v) {
    var d = digitsOnly(v).slice(0, 11);
    if (d.length <= 3) return d;
    if (d.length <= 6) return d.slice(0,3)+'.'+d.slice(3);
    if (d.length <= 9) return d.slice(0,3)+'.'+d.slice(3,6)+'.'+d.slice(6);
    return d.slice(0,3)+'.'+d.slice(3,6)+'.'+d.slice(6,9)+'-'+d.slice(9);
  }
  function isValidCpf(v) {
    var cpf = digitsOnly(v);
    if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
    var sum=0,rest,i;
    for(i=1;i<=9;i++) sum += parseInt(cpf.substring(i-1,i),10)*(11-i);
    rest=(sum*10)%11; if(rest===10||rest===11) rest=0; if(rest!==parseInt(cpf.substring(9,10),10)) return false;
    sum=0; for(i=1;i<=10;i++) sum += parseInt(cpf.substring(i-1,i),10)*(12-i);
    rest=(sum*10)%11; if(rest===10||rest===11) rest=0; return rest===parseInt(cpf.substring(10,11),10);
  }
  function ageFromBirthDate(value) {
    if (!value) return null;
    var parts = String(value).split('-'); if (parts.length !== 3) return null;
    var y=parseInt(parts[0],10), m=parseInt(parts[1],10)-1, d=parseInt(parts[2],10);
    if (!y||m<0||!d) return null;
    var birth=new Date(Date.UTC(y,m,d)); if(isNaN(birth.getTime())) return null;
    var now=new Date(); var age=now.getUTCFullYear()-birth.getUTCFullYear();
    var mm=now.getUTCMonth()-birth.getUTCMonth();
    if (mm<0||(mm===0&&now.getUTCDate()<birth.getUTCDate())) age--;
    return age;
  }

  function statusBadge(status) {
    if (status === 'deleted') {
      return '<span class="partner-status-badge partner-status-badge--blocked">Excluída</span>';
    }
    return '<span class="partner-status-badge partner-status-badge--active">Ativa</span>';
  }

  // Nome em duas partes para a coluna fixa no mobile: "nome + 1o sobrenome"
  // na primeira linha e o restante na segunda (ex.: "Maximiliano Salvador" /
  // "Ximenes De Freitas"). No desktop as partes ficam inline, sem quebra.
  function splitNameForMobile(name) {
    var parts = String(name || '—').split(/\s+/).filter(function (w) { return w; });
    if (!parts.length) return escapeHtml('—');
    if (parts.length <= 2) return escapeHtml(parts.join(' '));
    return '<span class="customer-name-first">' + escapeHtml(parts.slice(0, 2).join(' ')) + '</span> ' +
      '<span class="customer-name-rest">' + escapeHtml(parts.slice(2).join(' ')) + '</span>';
  }

  function emailStatusLabel(item) {
    var status = item && item.email_delivery_status;
    if (status === 'sent') return { cls: 'is-sent', label: 'E-mail enviado' };
    if (status === 'pending') return { cls: 'is-pending', label: 'E-mail pendente' };
    if (status === 'failed') return { cls: 'is-failed', label: 'E-mail falhou' };
    return { cls: 'is-unavailable', label: 'E-mail indisponível' };
  }

  /* ---------------------------------------------------------
     LISTAGEM
     --------------------------------------------------------- */
  function renderListFeedback(message, isError) {
    var box = $('customer-list-feedback');
    if (!box) return;
    if (!message) { box.hidden = true; box.textContent = ''; return; }
    box.hidden = false;
    box.className = 'customer-feedback ' + (isError ? 'customer-feedback--error' : 'customer-feedback--ok');
    box.textContent = message;
  }

  function renderMetrics() {
    var active = $('customer-metric-active');
    var deleted = $('customer-metric-deleted');
    var total = $('customer-metric-total');
    if (active) active.textContent = String(state.counts.active || 0);
    if (deleted) deleted.textContent = String(state.counts.deleted || 0);
    if (total) total.textContent = String(state.counts.total || 0);
  }

  function renderTable() {
    var tbody = $('customer-accounts-tbody');
    if (!tbody) return;

    if (state.loading) {
      tbody.innerHTML = '<tr><td colspan="6" class="customer-table-state">Carregando contas de clientes...</td></tr>';
      return;
    }
    if (!state.items.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="customer-table-state">' +
        (state.error ? escapeHtml(state.error) : 'Nenhuma conta de cliente encontrada para esta busca.') +
        '</td></tr>';
      return;
    }

    tbody.innerHTML = state.items.map(function (item) {
      var phone = item.whatsapp || item.phone || '—';
      return '<tr data-customer-id="' + escapeHtml(item.user_id) + '">' +
        '<td><strong class="customer-name">' + splitNameForMobile(item.full_name) + '</strong>' +
          (item.orders_count ? '<span class="customer-row-meta">' + Number(item.orders_count) + ' compra(s)</span>' : '') +
        '</td>' +
        '<td>' + escapeHtml(item.email || '—') + '</td>' +
        '<td>' + escapeHtml(phone) + '</td>' +
        '<td>' + statusBadge(item.status) + '</td>' +
        '<td>' + formatDate(item.created_at) + '</td>' +
        '<td><button type="button" class="btn btn--secondary btn--sm" data-open-customer="' + escapeHtml(item.user_id) + '">Gerir Conta</button></td>' +
      '</tr>';
    }).join('');

    tbody.querySelectorAll('[data-open-customer]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openDetail(btn.getAttribute('data-open-customer'));
      });
    });
  }

  async function loadList() {
    var searchEl = $('customer-acc-search');
    var deletedEl = $('customer-acc-include-deleted');
    var search = searchEl ? searchEl.value.trim() : '';
    var includeDeleted = deletedEl ? !!deletedEl.checked : false;

    state.loading = true;
    state.error = null;
    renderTable();
    renderListFeedback('', false);

    try {
      var data = await callRpc('bdc2027_admin_customer_accounts_list', {
        p_search: search || null,
        p_include_deleted: includeDeleted
      });
      state.items = data && Array.isArray(data.items) ? data.items : [];
      state.counts = {
        active: data && data.active_count != null ? data.active_count : 0,
        deleted: data && data.deleted_count != null ? data.deleted_count : 0,
        total: data && data.total != null ? data.total : state.items.length
      };
    } catch (err) {
      state.items = [];
      state.counts = { active: 0, deleted: 0, total: 0 };
      state.error = errorText(err, 'Não foi possível carregar as contas de clientes.');
      renderListFeedback(state.error, true);
    } finally {
      state.loading = false;
      renderTable();
      renderMetrics();
    }
  }

  /* ---------------------------------------------------------
     TELA INDIVIDUAL
     --------------------------------------------------------- */
  function setValue(id, value) {
    var el = $(id);
    if (el) el.value = value == null ? '' : value;
  }

  function applyAccountEditability(account) {
    var deleted = !account || account.status === 'deleted';
    [
      'customer-edit-name', 'customer-edit-email', 'customer-edit-phone', 'customer-edit-reason',
      'btn-customer-save', 'btn-customer-delete',
      'customer-message-subject', 'customer-message-body', 'btn-customer-send-message'
    ].forEach(function (id) {
      var el = $(id);
      if (el) el.disabled = deleted;
    });
    var sendBtn = $('btn-customer-send-message');
    if (sendBtn) sendBtn.textContent = deleted ? 'Conta excluída' : 'Enviar Mensagem';
  }

  function renderDetailSummary(account) {
    var box = $('customer-detail-summary');
    if (!box || !account) return;
    box.innerHTML =
      '<div class="customer-summary-grid">' +
        '<div><span class="customer-summary-label">ID do Usuário</span><code class="customer-summary-code">' + escapeHtml(account.user_id) + '</code></div>' +
        '<div><span class="customer-summary-label">Situação Atual</span>' + statusBadge(account.status) + '</div>' +
        '<div><span class="customer-summary-label">Cadastro</span><strong>' + formatDate(account.created_at) + '</strong></div>' +
        '<div><span class="customer-summary-label">Compras</span><strong>' + Number(account.orders_count || 0) + '</strong></div>' +
        '<div><span class="customer-summary-label">Mensagens</span><strong>' + Number(account.messages_count || 0) + '</strong></div>' +
      '</div>' +
      (account.status === 'deleted' ?
        '<p class="customer-deleted-note">Conta excluída logicamente em ' + formatDateTime(account.deleted_at) +
        '. O usuário de autenticação foi preservado, mas está bloqueado de acessar Minha Conta.</p>' : '');
  }

  function renderMessages() {
    var box = $('customer-messages-list');
    if (!box) return;
    if (!state.messages.length) {
      box.innerHTML = '<p class="customer-empty-note">Nenhuma mensagem enviada para esta conta até o momento.</p>';
      return;
    }
    box.innerHTML = state.messages.map(function (msg) {
      var email = emailStatusLabel(msg);
      return '<article class="customer-msg-card">' +
        '<header class="customer-msg-head">' +
          '<div>' +
            '<strong class="customer-msg-subject">' + escapeHtml(msg.subject || 'Mensagem da equipe Rota Latina') + '</strong>' +
            '<span class="customer-msg-date">' + escapeHtml(msg.sender_label || 'Equipe Rota Latina') + ' • ' + formatDateTime(msg.created_at) + '</span>' +
          '</div>' +
          '<div class="customer-msg-badges">' +
            '<span class="customer-badge is-registered">Registrada</span>' +
            '<span class="customer-badge ' + email.cls + '">' + email.label + '</span>' +
            '<span class="customer-badge ' + (msg.read_at ? 'is-read' : 'is-unread') + '">' +
              (msg.read_at ? 'Lida em ' + formatDateTime(msg.read_at) : 'Não lida') + '</span>' +
          '</div>' +
        '</header>' +
        '<p class="customer-msg-body">' + escapeHtml(msg.body).replace(/\n/g, '<br>') + '</p>' +
      '</article>';
    }).join('');
  }

  function showDetailView() {
    var section = $('tab-customers');
    if (!section) return;
    var subtabs = section.querySelector('.partners-subtabs');
    var panels = section.querySelectorAll('.partners-subtab-panel');
    if (subtabs) subtabs.style.display = 'none';
    panels.forEach(function (panel) { panel.hidden = true; });
    var detail = $('customer-account-detail-view');
    if (detail) {
      detail.hidden = false;
      detail.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function showListView() {
    var section = $('tab-customers');
    if (!section) return;
    var subtabs = section.querySelector('.partners-subtabs');
    var detail = $('customer-account-detail-view');
    if (detail) detail.hidden = true;
    if (subtabs) subtabs.style.display = 'flex';
    var accountsPanel = $('subtab-customers-accounts');
    if (accountsPanel) accountsPanel.hidden = false;
    loadList();
  }

  async function openDetail(userId) {
    if (!userId) return;
    state.detailLoading = true;
    state.selected = null;
    state.messages = [];
    state.error = null;

    var title = $('customer-detail-title');
    if (title) title.textContent = 'Gestão da Conta';
    var summary = $('customer-detail-summary');
    if (summary) summary.innerHTML = '<p class="customer-empty-note">Carregando dados da conta...</p>';
    renderMessages();
    renderMessageFeedback('', false);
    showDetailView();

    try {
      var data = await callRpc('bdc2027_admin_customer_account_detail', { p_user_id: userId });
      if (!data || !data.account) throw new Error('Conta de cliente não encontrada.');
      state.selected = data.account;
      state.messages = Array.isArray(data.messages) ? data.messages : [];

      if (title) title.textContent = 'Gestão da Conta: ' + (data.account.full_name || data.account.email || 'Cliente');
      renderDetailSummary(data.account);
      setValue('customer-edit-name', data.account.full_name);
      setValue('customer-edit-email', data.account.email);
      setValue('customer-edit-phone', data.account.whatsapp || data.account.phone);
      setValue('customer-edit-reason', '');
      applyAccountEditability(data.account);
      renderMessages();

      var body = $('customer-message-body');
      if (body) { body.value = ''; updateCounter(); }
      var subject = $('customer-message-subject');
      if (subject) subject.value = '';
    } catch (err) {
      if (summary) summary.innerHTML = '<p class="customer-feedback customer-feedback--error">' +
        escapeHtml(errorText(err, 'Não foi possível carregar a conta do cliente.')) + '</p>';
      renderListFeedback(errorText(err, 'Não foi possível carregar a conta do cliente.'), true);
    } finally {
      state.detailLoading = false;
    }
  }

  async function saveAccount(event) {
    if (event) event.preventDefault();
    if (!state.selected || state.saving) return;
    if (state.selected.status === 'deleted') {
      showDetailFeedback('Conta excluída logicamente não pode ser editada.', true);
      return;
    }

    var name = ($('customer-edit-name') || {}).value || '';
    var email = ($('customer-edit-email') || {}).value || '';
    var phone = ($('customer-edit-phone') || {}).value || '';
    var reason = ($('customer-edit-reason') || {}).value || '';
    var feedback = $('customer-detail-feedback');

    name = name.trim();
    email = email.trim();
    phone = phone.trim();

    if (name.length < 2) {
      showDetailFeedback('Informe o nome completo do cliente.', true);
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showDetailFeedback('Informe um e-mail válido para o acesso do cliente.', true);
      return;
    }

    state.saving = true;
    var btn = $('btn-customer-save');
    if (btn) { btn.disabled = true; btn.textContent = 'Salvando...'; }
    if (feedback) { feedback.hidden = true; feedback.textContent = ''; }

    try {
      var data = await callRpc('bdc2027_admin_customer_account_update', {
        p_user_id: state.selected.user_id,
        p_full_name: name,
        p_email: email,
        p_phone: phone,
        p_reason: reason || 'Atualização cadastral pelo painel administrativo'
      });
      if (data && data.account) {
        state.selected = data.account;
        renderDetailSummary(data.account);
      }
      showDetailFeedback(
        data && data.email_changed
          ? 'Dados cadastrais salvos. O e-mail de acesso foi alterado e já vale para o próximo login.'
          : 'Dados cadastrais salvos com sucesso.',
        false
      );
      await loadList();
    } catch (err) {
      showDetailFeedback(errorText(err, 'Não foi possível salvar os dados cadastrais.'), true);
    } finally {
      state.saving = false;
      if (btn) { btn.disabled = false; btn.textContent = 'Salvar Dados Cadastrais'; }
    }
  }

  function showDetailFeedback(message, isError) {
    var box = $('customer-detail-feedback');
    if (!box) return;
    if (!message) { box.hidden = true; box.textContent = ''; return; }
    box.hidden = false;
    box.className = 'customer-feedback ' + (isError ? 'customer-feedback--error' : 'customer-feedback--ok');
    box.textContent = message;
  }

  /* ---------------------------------------------------------
     EXCLUSÃO LÓGICA (com confirmação)
     --------------------------------------------------------- */
  function openDeleteModal() {
    if (!state.selected) return;
    var modal = $('customer-delete-modal');
    var nameEl = $('customer-delete-name');
    var reason = $('customer-delete-reason');
    if (nameEl) nameEl.textContent = state.selected.full_name || state.selected.email || 'este cliente';
    if (reason) reason.value = '';
    if (modal) {
      modal.hidden = false;
      if (reason) reason.focus();
    }
  }

  function closeDeleteModal() {
    var modal = $('customer-delete-modal');
    if (modal) modal.hidden = true;
  }

  async function confirmDelete() {
    if (!state.selected) return;
    var reason = ($('customer-delete-reason') || {}).value || '';
    var btn = $('btn-customer-delete-confirm');
    if (btn) { btn.disabled = true; btn.textContent = 'Excluindo...'; }

    try {
      await callRpc('bdc2027_admin_customer_account_delete', {
        p_user_id: state.selected.user_id,
        p_reason: reason.trim() || 'Exclusão lógica solicitada pelo administrador'
      });
      closeDeleteModal();
      state.selected = null;
      showListView();
      renderListFeedback('Conta excluída logicamente. O histórico foi preservado e o acesso do cliente está bloqueado.', false);
    } catch (err) {
      closeDeleteModal();
      showDetailFeedback(errorText(err, 'Não foi possível excluir a conta do cliente.'), true);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Confirmar Exclusão'; }
    }
  }

  /* ---------------------------------------------------------
     MENSAGENS
     --------------------------------------------------------- */
  function updateCounter() {
    var body = $('customer-message-body');
    var counter = $('customer-message-counter');
    if (!body || !counter) return;
    if (body.value.length > MAX_MESSAGE) body.value = body.value.slice(0, MAX_MESSAGE);
    counter.textContent = body.value.length + '/' + MAX_MESSAGE;
    counter.classList.toggle('is-limit', body.value.length >= MAX_MESSAGE);
  }

  function renderMessageFeedback(message, isError) {
    var box = $('customer-message-feedback');
    if (!box) return;
    if (!message) { box.hidden = true; box.textContent = ''; return; }
    box.hidden = false;
    box.className = 'customer-feedback ' + (isError ? 'customer-feedback--error' : 'customer-feedback--ok');
    box.textContent = message;
  }

  async function sendMessage(event) {
    if (event) event.preventDefault();
    if (!state.selected || state.sending) return;
    if (state.selected.status === 'deleted') {
      renderMessageFeedback('Não é possível enviar mensagem para uma conta excluída.', true);
      return;
    }

    var bodyEl = $('customer-message-body');
    var subjectEl = $('customer-message-subject');
    var body = bodyEl ? bodyEl.value.trim() : '';
    var subject = subjectEl ? subjectEl.value.trim() : '';

    if (!body) {
      renderMessageFeedback('Escreva a mensagem antes de enviar.', true);
      return;
    }
    if (body.length > MAX_MESSAGE) {
      renderMessageFeedback('A mensagem deve ter no máximo ' + MAX_MESSAGE + ' caracteres.', true);
      return;
    }

    state.sending = true;
    var btn = $('btn-customer-send-message');
    if (btn) { btn.disabled = true; btn.textContent = 'Enviando...'; }

    try {
      var data = await callRpc('bdc2027_admin_customer_send_message', {
        p_user_id: state.selected.user_id,
        p_body: body,
        p_subject: subject || 'Mensagem da equipe Rota Latina'
      });

      if (bodyEl) bodyEl.value = '';
      if (subjectEl) subjectEl.value = '';
      updateCounter();

      if (data && data.message) {
        state.messages.unshift(data.message);
        renderMessages();
      } else {
        await refreshMessages();
      }

      if (data && data.email_sent === true) {
        renderMessageFeedback('Mensagem registrada e e-mail confirmado como enviado.', false);
      } else {
        renderMessageFeedback(
          'Mensagem registrada e visível em Minha Conta. O e-mail NÃO foi enviado: provedor transacional indisponível.',
          false
        );
      }
    } catch (err) {
      renderMessageFeedback(errorText(err, 'Não foi possível registrar a mensagem.'), true);
    } finally {
      state.sending = false;
      if (btn) { btn.disabled = false; btn.textContent = 'Enviar Mensagem'; }
    }
  }

  async function refreshMessages() {
    if (!state.selected) return;
    try {
      var data = await callRpc('bdc2027_admin_customer_list_messages', { p_user_id: state.selected.user_id });
      state.messages = data && Array.isArray(data.items) ? data.items : [];
      renderMessages();
    } catch (err) {
      renderMessageFeedback(errorText(err, 'Não foi possível carregar o histórico de mensagens.'), true);
    }
  }

  /* ---------------------------------------------------------
     FORMULÁRIOS DE INSCRIÇÃO (OS 73185 — Gestão Completa)
     --------------------------------------------------------- */
  var FORM_EDITABLE_IDS = [
    'cfr-full-name', 'cfr-phone-ddi', 'cfr-phone-area', 'cfr-phone-number',
    'cfr-doc-type', 'cfr-doc-number', 'cfr-birth-date',
    'cfr-city', 'cfr-state', 'cfr-country',
    'cfr-em-name', 'cfr-em-relation', 'cfr-em-ddi', 'cfr-em-area', 'cfr-em-number',
    'cfr-dance-level', 'cfr-previous', 'cfr-referred', 'cfr-referred-by',
    'cfr-image-auth', 'cfr-status', 'cfr-admin-reason'
  ];

  var FORM_EXPORT_COLUMNS = [
    { key: 'codigo_pedido', label: 'Código do Pedido' },
    { key: 'nome_participante', label: 'Participante' },
    { key: 'email_conta', label: 'E-mail da Conta' },
    { key: 'telefone_whatsapp', label: 'Telefone / WhatsApp', preserveLeadingPlus: true },
    { key: 'tipo_documento', label: 'Tipo de Documento' },
    { key: 'numero_documento', label: 'Número do Documento' },
    { key: 'data_nascimento', label: 'Data de Nascimento' },
    { key: 'cidade_residencia', label: 'Cidade' },
    { key: 'estado_provincia', label: 'Estado / Província' },
    { key: 'pais_residencia', label: 'País' },
    { key: 'contato_emergencia_nome', label: 'Contato de Emergência' },
    { key: 'contato_emergencia_relacao', label: 'Parentesco / Relação' },
    { key: 'contato_emergencia_telefone', label: 'Telefone de Emergência', preserveLeadingPlus: true },
    { key: 'nivel_danca', label: 'Nível de Dança' },
    { key: 'participacoes_anteriores', label: 'Participações Anteriores' },
    { key: 'recebeu_indicacao', label: 'Recebeu Indicação' },
    { key: 'quem_indicou', label: 'Quem Indicou' },
    { key: 'aceite_termos', label: 'Aceite dos Termos' },
    { key: 'versao_termos', label: 'Versão dos Termos' },
    { key: 'data_aceite_termos', label: 'Data Aceite Termos' },
    { key: 'autorizacao_imagem', label: 'Autorização de Imagem' },
    { key: 'comprador_nome', label: 'Comprador (Nome)' },
    { key: 'comprador_email', label: 'Comprador (E-mail)' },
    { key: 'status_ficha', label: 'Status da Ficha' },
    { key: 'data_preenchimento', label: 'Data de Preenchimento' },
    { key: 'ultima_atualizacao', label: 'Última Atualização' }
  ];

  function maskDocDisplay(docType, docNum) {
    if (!docNum) return '—';
    if (docType === 'cpf') return formatCpf(docNum);
    return String(docNum);
  }

  function formatPhoneDisplay(item) {
    if (!item) return '—';
    if (item.phone_e164) return item.phone_e164;
    var parts = [item.phone_ddi, item.phone_area_code, item.phone_number].filter(Boolean);
    return parts.length ? parts.join(' ') : '—';
  }

  function renderFormListFeedback(message, isError) {
    var box = $('customer-form-list-feedback');
    if (!box) return;
    if (!message) { box.hidden = true; box.textContent = ''; box.className = 'customer-feedback'; return; }
    box.hidden = false;
    box.className = 'customer-feedback ' + (isError ? 'customer-feedback--error' : 'customer-feedback--ok');
    box.textContent = message;
  }

  function renderFormMetrics() {
    var a = $('customer-form-metric-active');
    var s = $('customer-form-metric-submitted');
    var r = $('customer-form-metric-reviewed');
    var d = $('customer-form-metric-deleted');
    var t = $('customer-form-metric-total');
    if (a) a.textContent = String(state.formCounts.active || 0);
    if (s) s.textContent = String(state.formCounts.submitted || 0);
    if (r) r.textContent = String(state.formCounts.reviewed || 0);
    if (d) d.textContent = String(state.formCounts.deleted || 0);
    if (t) t.textContent = String(state.formCounts.total || 0);
  }

  function formStatusBadge(status, isDeleted) {
    if (isDeleted) {
      return '<span class="partner-status-badge partner-status-badge--inactive">Excluída</span>';
    }
    var sub = status === 'reviewed'
      ? '<span class="partner-status-badge partner-status-badge--active">Revisada</span>'
      : '<span class="partner-status-badge partner-status-badge--pending">Enviada</span>';
    return '<span class="partner-status-badge partner-status-badge--active">Ativa</span> ' + sub;
  }

  function renderFormsTable() {
    var tbody = $('customer-forms-tbody');
    if (!tbody) return;
    if (state.formsLoading) {
      tbody.innerHTML = '<tr><td colspan="6" class="customer-table-state">Carregando fichas de inscrição...</td></tr>';
      return;
    }
    if (!state.forms.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="customer-table-state">' +
        '<div class="customer-form-empty">' +
          '<strong>Nenhuma ficha de inscrição encontrada.</strong>' +
          '<span>Somente fichas efetivamente salvas pelos participantes na Minha Conta aparecem nesta listagem.</span>' +
        '</div></td></tr>';
      return;
    }
    tbody.innerHTML = state.forms.map(function (item) {
      var doc = maskDocDisplay(item.document_type, item.document_number);
      var isDel = !!item.is_deleted || item.record_state === 'deleted';
      var buyerNote = (item.buyer_is_participant === false && item.buyer_name)
        ? '<span class="customer-row-meta">Comprador: ' + escapeHtml(item.buyer_name) + '</span>'
        : '';
      return '<tr data-form-id="' + escapeHtml(item.id) + '" class="' + (isDel ? 'customer-row-deleted' : '') + '">' +
        '<td><strong class="customer-name">' + splitNameForMobile(item.full_name) + '</strong>' +
          '<span class="customer-row-meta">' + escapeHtml(item.account_email || '—') + '</span>' +
          buyerNote +
        '</td>' +
        '<td>' + escapeHtml(formatPhoneDisplay(item)) + '</td>' +
        '<td>' + escapeHtml((item.document_type ? item.document_type.toUpperCase() + ': ' : '') + doc) +
          (item.order_code ? '<span class="customer-row-meta">Pedido: ' + escapeHtml(item.order_code) + '</span>' : '') +
        '</td>' +
        '<td><span>' + formatDateTime(item.submitted_at) + '</span>' +
          '<span class="customer-row-meta">Atualiz.: ' + formatDateTime(item.updated_at) + '</span>' +
        '</td>' +
        '<td>' + formStatusBadge(item.status, isDel) + '</td>' +
        '<td><button type="button" class="btn btn--secondary btn--sm" data-open-form="' + escapeHtml(item.id) + '">Abrir ficha</button></td>' +
      '</tr>';
    }).join('');
    tbody.querySelectorAll('[data-open-form]').forEach(function (btn) {
      btn.addEventListener('click', function () { openFormDetail(btn.getAttribute('data-open-form')); });
    });
  }

  function getFormsFilterParams() {
    var searchEl = $('customer-form-search');
    var statusEl = $('customer-form-status');
    var search = searchEl ? searchEl.value.trim() : '';
    var rawStatus = statusEl ? statusEl.value : '';
    if (rawStatus === 'deleted') {
      return { p_search: search || null, p_status: 'deleted', p_include_deleted: true };
    }
    if (rawStatus === 'all') {
      return { p_search: search || null, p_status: null, p_include_deleted: true };
    }
    return { p_search: search || null, p_status: rawStatus || null, p_include_deleted: false };
  }

  async function loadForms() {
    var params = getFormsFilterParams();
    state.formsLoading = true;
    renderFormListFeedback('', false);
    renderFormsTable();
    try {
      var data = await callRpc('bdc2027_admin_registration_forms_list', params);
      if (!data || data.success !== true) throw new Error((data && data.message) || 'Não foi possível carregar os formulários.');
      state.forms = Array.isArray(data.items) ? data.items : [];
      state.formCounts = {
        active: data.active_count != null ? data.active_count : 0,
        submitted: data.submitted_count != null ? data.submitted_count : 0,
        reviewed: data.reviewed_count != null ? data.reviewed_count : 0,
        deleted: data.deleted_count != null ? data.deleted_count : 0,
        total: data.total != null ? data.total : state.forms.length
      };
      renderFormMetrics();
      renderFormsTable();
    } catch (err) {
      state.forms = [];
      state.formCounts = { active: 0, submitted: 0, reviewed: 0, deleted: 0, total: 0 };
      renderFormMetrics();
      renderFormsTable();
      renderFormListFeedback(errorText(err, 'Não foi possível carregar os formulários de inscrição.'), true);
    } finally {
      state.formsLoading = false;
      renderFormsTable();
    }
  }

  async function exportFormsExcel() {
    var btn = $('btn-customer-form-export');
    if (state.formExporting) return;
    if (!global.BC_XLSX_LITE || typeof global.BC_XLSX_LITE.downloadXlsx !== 'function') {
      renderFormListFeedback('Módulo de geração Excel (.xlsx) indisponível.', true);
      return;
    }
    var params = getFormsFilterParams();
    var exportStatus = (params.p_status === 'submitted' || params.p_status === 'reviewed') ? params.p_status : null;
    state.formExporting = true;
    if (btn) { btn.disabled = true; btn.textContent = 'Exportando...'; }
    renderFormListFeedback('', false);
    try {
      var data = await callRpc('bdc2027_admin_registration_forms_export', {
        p_search: params.p_search,
        p_status: exportStatus
      });
      if (!data || data.success !== true) {
        throw new Error((data && data.message) || 'Não foi possível exportar as fichas.');
      }
      var rows = Array.isArray(data.rows) ? data.rows : [];
      if (!rows.length) {
        renderFormListFeedback('Nenhuma ficha ativa encontrada para exportar com os filtros atuais.', true);
        return;
      }
      var todayStr = new Date().toISOString().slice(0, 10);
      var filename = 'fichas-inscricao-bc2027-' + todayStr + '.xlsx';
      global.BC_XLSX_LITE.downloadXlsx(filename, 'Fichas BC 2027', FORM_EXPORT_COLUMNS, rows);
      renderFormListFeedback('Planilha Excel (.xlsx) exportada com ' + rows.length + ' registro(s) ativo(s).', false);
    } catch (err) {
      renderFormListFeedback(errorText(err, 'Não foi possível gerar a planilha Excel.'), true);
    } finally {
      state.formExporting = false;
      if (btn) { btn.disabled = false; btn.textContent = 'EXPORTAR PLANILHA EXCEL'; }
    }
  }

  function showFormDetailView() {
    var section = $('tab-customers');
    if (!section) return;
    var subtabs = section.querySelector('.partners-subtabs');
    if (subtabs) subtabs.hidden = true;
    section.querySelectorAll('.partners-subtab-panel').forEach(function (panel) { panel.hidden = true; });
    var accDetail = $('customer-account-detail-view');
    if (accDetail) accDetail.hidden = true;
    var detail = $('customer-form-detail-view');
    if (detail) detail.hidden = false;
  }

  function showFormsListView() {
    var section = $('tab-customers');
    if (!section) return;
    setFormEditMode(false);
    var detail = $('customer-form-detail-view');
    if (detail) detail.hidden = true;
    var subtabs = section.querySelector('.partners-subtabs');
    if (subtabs) subtabs.hidden = false;
    section.querySelectorAll('.partners-subtab-panel').forEach(function (panel) {
      panel.hidden = panel.id !== 'subtab-customers-form';
    });
    section.querySelectorAll('.partners-subtab-btn').forEach(function (btn) {
      var active = btn.getAttribute('data-subtab') === 'subtab-customers-form';
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  function renderFormDetailFeedback(message, isError) {
    var box = $('customer-form-detail-feedback');
    if (!box) return;
    if (!message) { box.hidden = true; box.textContent = ''; box.className = 'customer-feedback'; return; }
    box.hidden = false;
    box.className = 'customer-feedback ' + (isError ? 'customer-feedback--error' : 'customer-feedback--ok');
    box.textContent = message;
  }

  function setFormEditMode(editing) {
    var form = state.selectedForm;
    var isDeleted = !!(form && (form.is_deleted || form.record_state === 'deleted'));
    var allowEdit = !!editing && !isDeleted;
    state.formEditing = allowEdit;

    var card = $('customer-form-detail-card');
    if (card) card.classList.toggle('is-editing', allowEdit);

    var editBanner = $('customer-form-editing-banner');
    if (editBanner) editBanner.hidden = !allowEdit;

    var btnEdit = $('btn-customer-form-edit');
    var btnCancel = $('btn-customer-form-cancel-edit');
    var btnDelete = $('btn-customer-form-delete');
    var btnRestore = $('btn-customer-form-restore');
    var saveWrap = $('customer-form-save-actions');

    if (btnEdit) btnEdit.hidden = allowEdit || isDeleted || !form;
    if (btnCancel) btnCancel.hidden = !allowEdit;
    if (btnDelete) btnDelete.hidden = isDeleted || !form;
    if (btnRestore) btnRestore.hidden = !isDeleted || !form;
    if (saveWrap) saveWrap.hidden = !allowEdit;

    FORM_EDITABLE_IDS.forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.disabled = !allowEdit;
    });
  }

  function renderFormAudit() {
    var box = $('customer-form-audit-list');
    if (!box) return;
    if (!state.formAudit.length) {
      box.innerHTML = '<p class="customer-empty-note">Nenhuma alteração administrativa registrada nesta ficha.</p>';
      return;
    }
    var actionLabels = {
      admin_update: 'Edição administrativa',
      admin_soft_delete: 'Exclusão lógica',
      admin_restore: 'Recuperação de ficha',
      admin_export: 'Exportação Excel',
      customer_submit: 'Envio pelo participante',
      customer_update: 'Atualização pelo participante'
    };
    box.innerHTML = state.formAudit.map(function (a) {
      var label = actionLabels[a.action] || a.action || 'Registro';
      var oldVal = a.old_values ? JSON.stringify(a.old_values) : '';
      var newVal = a.new_values ? JSON.stringify(a.new_values) : '';
      return '<article class="customer-msg-item">' +
        '<header class="customer-msg-item-head">' +
          '<strong>' + escapeHtml(label) + '</strong>' +
          '<span>' + formatDateTime(a.created_at) + '</span>' +
        '</header>' +
        (a.reason ? '<p class="customer-msg-body"><strong>Motivo:</strong> ' + escapeHtml(a.reason) + '</p>' : '') +
        (oldVal || newVal ? '<p class="customer-msg-hint"><strong>Antes:</strong> ' + escapeHtml(oldVal || '—') + '<br><strong>Depois:</strong> ' + escapeHtml(newVal || '—') + '</p>' : '') +
      '</article>';
    }).join('');
  }

  function renderFormDetailSummary(detail) {
    var box = $('customer-form-detail-summary');
    var delBanner = $('customer-form-deleted-banner');
    var form = detail && detail.form ? detail.form : null;
    if (!box || !form) return;
    var order = detail.order || null;
    var buyer = detail.buyer || null;
    var deletion = detail.deletion || null;
    var isDeleted = !!(form.is_deleted || form.record_state === 'deleted' || (deletion && deletion.is_deleted));

    var buyerHtml = buyer
      ? (buyer.is_same_as_participant
          ? '<strong>O próprio participante</strong>'
          : '<strong>' + escapeHtml(buyer.name || '—') + '</strong><span class="customer-row-meta">' + escapeHtml(buyer.email || '') + '</span>')
      : '<strong>—</strong>';

    box.innerHTML =
      '<div class="customer-summary-grid">' +
        '<div><span class="customer-summary-label">Situação</span>' + formStatusBadge(form.status, isDeleted) + '</div>' +
        '<div><span class="customer-summary-label">Pedido</span><strong>' + escapeHtml((order && order.code) || form.order_code || '—') + '</strong></div>' +
        '<div><span class="customer-summary-label">Comprador</span>' + buyerHtml + '</div>' +
        '<div><span class="customer-summary-label">Enviada em</span><strong>' + formatDateTime(form.submitted_at) + '</strong></div>' +
        '<div><span class="customer-summary-label">Atualizada em</span><strong>' + formatDateTime(form.updated_at) + '</strong></div>' +
        '<div><span class="customer-summary-label">Já comprou o ingresso</span><strong>' + (form.has_purchased_ticket === true ? 'Sim' : (form.has_purchased_ticket === false ? 'Não' : '—')) + '</strong></div>' +
        '<div><span class="customer-summary-label">Aceite de termos</span><strong>' + (form.terms_accepted ? 'Sim' : 'Não') + '</strong><span class="customer-row-meta">' + escapeHtml(form.terms_version || '') + (form.terms_accepted_at ? ' • ' + formatDateTime(form.terms_accepted_at) : '') + '</span></div>' +
      '</div>';

    if (delBanner) {
      if (isDeleted) {
        delBanner.hidden = false;
        delBanner.textContent = 'Ficha excluída logicamente' +
          (deletion && deletion.deleted_at ? ' em ' + formatDateTime(deletion.deleted_at) : '') +
          (deletion && deletion.delete_reason ? ' — Motivo: ' + deletion.delete_reason : '') +
          '. Edição bloqueada até recuperação. A conta e a compra permanecem intactas.';
      } else {
        delBanner.hidden = true;
        delBanner.textContent = '';
      }
    }
  }

  function fillFormDetail(form) {
    setValue('cfr-full-name', form.full_name);
    setValue('cfr-account-email', form.account_email);
    setValue('cfr-phone-ddi', form.phone_ddi || '+55');
    setValue('cfr-phone-area', form.phone_area_code);
    setValue('cfr-phone-number', form.phone_number);
    setValue('cfr-doc-type', form.document_type || 'cpf');
    setValue('cfr-doc-number', form.document_type === 'cpf' ? formatCpf(form.document_number) : form.document_number);
    setValue('cfr-birth-date', form.birth_date);
    setValue('cfr-city', form.residence_city);
    setValue('cfr-state', form.residence_state);
    setValue('cfr-country', form.residence_country);
    setValue('cfr-em-name', form.emergency_contact_name);
    setValue('cfr-em-relation', form.emergency_contact_relation);
    setValue('cfr-em-ddi', form.emergency_phone_ddi || '+55');
    setValue('cfr-em-area', form.emergency_phone_area_code);
    setValue('cfr-em-number', form.emergency_phone_number);
    setValue('cfr-dance-level', form.dance_level);
    setValue('cfr-previous', form.previous_editions || 'primeira_edicao');
    setValue('cfr-referred', form.referred ? 'true' : 'false');
    setValue('cfr-has-ticket', form.has_purchased_ticket ? 'true' : 'false');
    setValue('cfr-referred-by', form.referred_by_name);
    setValue('cfr-image-auth', form.image_authorization ? 'true' : 'false');
    setValue('cfr-status', form.status || 'submitted');
    setValue('cfr-admin-reason', '');
  }

  function updateFormMsgCounter() {
    var body = $('customer-form-msg-body');
    var counter = $('customer-form-msg-counter');
    if (body && counter) counter.textContent = body.value.length + ' / 500 caracteres';
  }

  function renderFormMsgFeedback(message, isError) {
    var box = $('customer-form-msg-feedback');
    if (!box) return;
    if (!message) { box.hidden = true; box.textContent = ''; box.className = 'customer-feedback'; return; }
    box.hidden = false;
    box.className = 'customer-feedback ' + (isError ? 'customer-feedback--error' : 'customer-feedback--ok');
    box.textContent = message;
  }

  function renderFormMessages() {
    var box = $('customer-form-msg-list');
    if (!box) return;
    var items = Array.isArray(state.formMessages) ? state.formMessages : [];
    if (!items.length) {
      box.innerHTML = '<p class="customer-empty-note">Nenhuma mensagem enviada para este participante ainda.</p>';
      return;
    }
    box.innerHTML = items.map(function (msg) {
      var readState = msg.read_at ? ('Lida em ' + formatDateTime(msg.read_at)) : 'Não lida';
      var emailNote = msg.email_delivery_status === 'sent' ? 'E-mail enviado' : 'Registrada na Minha Conta (sem envio de e-mail)';
      return '<article class="customer-msg-item">' +
        '<header class="customer-msg-item-head">' +
          '<strong>' + escapeHtml(msg.subject || 'Mensagem da equipe') + '</strong>' +
          '<span>' + formatDateTime(msg.created_at) + '</span>' +
        '</header>' +
        '<p class="customer-msg-body">' + escapeHtml(msg.body || '') + '</p>' +
        '<p class="customer-msg-hint">' + escapeHtml(readState) + ' • ' + escapeHtml(emailNote) + '</p>' +
      '</article>';
    }).join('');
  }

  async function loadFormMessages(userId) {
    var box = $('customer-form-msg-list');
    if (!userId) { state.formMessages = []; renderFormMessages(); return; }
    if (box) box.innerHTML = '<p class="customer-empty-note">Carregando mensagens...</p>';
    try {
      var data = await callRpc('bdc2027_admin_customer_list_messages', { p_user_id: userId });
      state.formMessages = (data && Array.isArray(data.items)) ? data.items : [];
      renderFormMessages();
    } catch (err) {
      state.formMessages = [];
      if (box) box.innerHTML = '<p class="customer-empty-note">Não foi possível carregar o histórico de mensagens.</p>';
    }
  }

  async function sendFormMessage(event) {
    if (event) event.preventDefault();
    if (!state.selectedForm || !state.selectedForm.user_id || state.formMsgSending) return;
    var bodyEl = $('customer-form-msg-body');
    var subjEl = $('customer-form-msg-subject');
    var body = (bodyEl ? bodyEl.value : '').trim();
    var subject = (subjEl ? subjEl.value : '').trim();
    if (!body) { renderFormMsgFeedback('Digite a mensagem antes de enviar.', true); return; }
    if (body.length > 500) { renderFormMsgFeedback('A mensagem excede o limite de 500 caracteres.', true); return; }

    var btn = $('btn-customer-form-msg-send');
    state.formMsgSending = true;
    if (btn) { btn.disabled = true; btn.textContent = 'Enviando...'; }
    renderFormMsgFeedback('', false);
    try {
      var data = await callRpc('bdc2027_admin_customer_send_message', {
        p_user_id: state.selectedForm.user_id,
        p_body: body,
        p_subject: subject || null
      });
      if (!data || data.success !== true) throw new Error((data && data.message) || 'Não foi possível enviar a mensagem.');
      if (bodyEl) bodyEl.value = '';
      if (subjEl) subjEl.value = '';
      updateFormMsgCounter();
      var note = data.email_sent
        ? 'Mensagem registrada na Minha Conta e e-mail enviado.'
        : 'Mensagem registrada na Minha Conta.';
      renderFormMsgFeedback(note, false);
      await loadFormMessages(state.selectedForm.user_id);
    } catch (err) {
      renderFormMsgFeedback(errorText(err, 'Erro ao enviar mensagem.'), true);
    } finally {
      state.formMsgSending = false;
      if (btn) { btn.disabled = false; btn.textContent = 'Enviar mensagem'; }
    }
  }

  async function openFormDetail(formId) {
    if (!formId) return;
    state.formDetailLoading = true;
    state.selectedForm = null;
    state.selectedFormDetail = null;
    state.formAudit = [];
    state.formMessages = [];
    setFormEditMode(false);
    renderFormDetailFeedback('', false);
    renderFormMsgFeedback('', false);
    var title = $('customer-form-detail-title');
    if (title) title.textContent = 'Ficha do Participante';
    var summary = $('customer-form-detail-summary');
    if (summary) summary.innerHTML = '<p class="customer-empty-note">Carregando ficha...</p>';
    var audit = $('customer-form-audit-list');
    if (audit) audit.innerHTML = '<p class="customer-empty-note">Carregando histórico...</p>';
    showFormDetailView();
    try {
      var data = await callRpc('bdc2027_admin_registration_form_detail', { p_form_id: formId });
      if (!data || data.success !== true || !data.form) throw new Error((data && data.message) || 'Ficha não encontrada.');
      state.selectedForm = data.form;
      state.selectedFormDetail = data;
      state.formAudit = Array.isArray(data.audit) ? data.audit : [];
      if (title) title.textContent = 'Ficha: ' + (data.form.full_name || 'Participante');
      var recip = $('customer-form-msg-recipient');
      if (recip) {
        recip.textContent = 'Destinatário: ' + (data.form.full_name || 'Participante') + ' (' + (data.form.account_email || 'conta vinculada') + ')';
      }
      renderFormDetailSummary(data);
      fillFormDetail(data.form);
      setFormEditMode(false);
      renderFormAudit();
      await loadFormMessages(data.form.user_id);
    } catch (err) {
      if (summary) summary.innerHTML = '<p class="customer-feedback customer-feedback--error">' + escapeHtml(errorText(err, 'Não foi possível carregar a ficha.')) + '</p>';
      if (audit) audit.innerHTML = '';
      renderFormDetailFeedback(errorText(err, 'Não foi possível carregar a ficha.'), true);
    } finally {
      state.formDetailLoading = false;
    }
  }

  async function saveFormDetail(event) {
    if (event) event.preventDefault();
    if (!state.selectedForm || state.formSaving || !state.formEditing) return;
    var reason = (($('cfr-admin-reason') || {}).value || '').trim();
    if (!reason) { renderFormDetailFeedback('Informe o motivo da alteração administrativa para preservar o histórico.', true); return; }
    var docType = ($('cfr-doc-type') || {}).value || 'cpf';
    var docNumber = (($('cfr-doc-number') || {}).value || '').trim();
    if (docType === 'cpf') {
      if (!isValidCpf(docNumber)) { renderFormDetailFeedback('CPF inválido.', true); return; }
      docNumber = digitsOnly(docNumber);
    } else {
      docNumber = docNumber.replace(/[^A-Za-z0-9-]/g, '');
      if (docNumber.length < 5) { renderFormDetailFeedback('Passaporte inválido.', true); return; }
    }
    var birthDate = (($('cfr-birth-date') || {}).value || '').trim();
    var age = ageFromBirthDate(birthDate);
    if (age !== null && age < 18) { renderFormDetailFeedback('A ficha não pode ser salva para menor de 18 anos.', true); return; }
    var referred = (($('cfr-referred') || {}).value || 'false') === 'true';
    var referredBy = (($('cfr-referred-by') || {}).value || '').trim();
    if (referred && !referredBy) { renderFormDetailFeedback('Informe o nome de quem indicou.', true); return; }

    var payload = {
      full_name: (($('cfr-full-name') || {}).value || '').trim(),
      phone_ddi: (($('cfr-phone-ddi') || {}).value || '').trim(),
      phone_area_code: digitsOnly(($('cfr-phone-area') || {}).value),
      phone_number: digitsOnly(($('cfr-phone-number') || {}).value),
      document_type: docType,
      document_number: docNumber,
      birth_date: birthDate,
      residence_city: (($('cfr-city') || {}).value || '').trim(),
      residence_state: (($('cfr-state') || {}).value || '').trim(),
      residence_country: (($('cfr-country') || {}).value || '').trim(),
      emergency_contact_name: (($('cfr-em-name') || {}).value || '').trim(),
      emergency_contact_relation: (($('cfr-em-relation') || {}).value || '').trim(),
      emergency_phone_ddi: (($('cfr-em-ddi') || {}).value || '').trim(),
      emergency_phone_area_code: digitsOnly(($('cfr-em-area') || {}).value),
      emergency_phone_number: digitsOnly(($('cfr-em-number') || {}).value),
      dance_level: (($('cfr-dance-level') || {}).value || '').trim(),
      previous_editions: (($('cfr-previous') || {}).value || '').trim(),
      referred: referred,
      referred_by_name: referred ? referredBy : null,
      has_purchased_ticket: (($('cfr-has-ticket') || {}).value || 'false') === 'true',
      image_authorization: (($('cfr-image-auth') || {}).value || 'false') === 'true',
      status: (($('cfr-status') || {}).value || 'submitted')
    };

    var btn = $('btn-customer-form-save');
    state.formSaving = true;
    if (btn) { btn.disabled = true; btn.textContent = 'Salvando...'; }
    renderFormDetailFeedback('', false);
    try {
      var data = await callRpc('bdc2027_admin_registration_form_update', {
        p_form_id: state.selectedForm.id,
        p_payload: payload,
        p_reason: reason
      });
      if (!data || data.success !== true || !data.form) throw new Error((data && data.message) || 'Não foi possível salvar a ficha.');
      state.selectedForm = data.form;
      state.selectedFormDetail = data;
      state.formAudit = Array.isArray(data.audit) ? data.audit : state.formAudit;
      renderFormDetailSummary(data);
      fillFormDetail(data.form);
      setFormEditMode(false);
      renderFormAudit();
      renderFormDetailFeedback('Ficha atualizada com sucesso no registro oficial. O histórico administrativo foi preservado.', false);
      await loadForms();
    } catch (err) {
      renderFormDetailFeedback(errorText(err, 'Não foi possível salvar a ficha.'), true);
    } finally {
      state.formSaving = false;
      if (btn) { btn.disabled = false; btn.textContent = 'Salvar alterações da ficha'; }
    }
  }

  function openFormDeleteModal() {
    if (!state.selectedForm) return;
    var modal = $('customer-form-delete-modal');
    var reasonInput = $('customer-form-delete-reason');
    if (reasonInput) reasonInput.value = '';
    if (modal) modal.hidden = false;
  }

  function closeFormDeleteModal() {
    var modal = $('customer-form-delete-modal');
    if (modal) modal.hidden = true;
  }

  async function confirmFormDelete() {
    if (!state.selectedForm || state.formDeleting) return;
    var reason = (($('customer-form-delete-reason') || {}).value || '').trim();
    var btn = $('btn-customer-form-delete-confirm');
    state.formDeleting = true;
    if (btn) { btn.disabled = true; btn.textContent = 'Excluindo...'; }
    try {
      var data = await callRpc('bdc2027_admin_registration_form_soft_delete', {
        p_form_id: state.selectedForm.id,
        p_reason: reason || null
      });
      if (!data || data.success !== true) throw new Error((data && data.message) || 'Não foi possível excluir a ficha.');
      closeFormDeleteModal();
      await openFormDetail(state.selectedForm.id);
      renderFormDetailFeedback('Ficha retirada da listagem ativa por exclusão lógica. Conta e compras permanecem intactas.', false);
      await loadForms();
    } catch (err) {
      closeFormDeleteModal();
      renderFormDetailFeedback(errorText(err, 'Erro ao excluir a ficha.'), true);
    } finally {
      state.formDeleting = false;
      if (btn) { btn.disabled = false; btn.textContent = 'Confirmar exclusão lógica'; }
    }
  }

  async function restoreFormDetail() {
    if (!state.selectedForm || state.formRestoring) return;
    var btn = $('btn-customer-form-restore');
    state.formRestoring = true;
    if (btn) { btn.disabled = true; btn.textContent = 'Recuperando...'; }
    renderFormDetailFeedback('', false);
    try {
      var data = await callRpc('bdc2027_admin_registration_form_restore', {
        p_form_id: state.selectedForm.id,
        p_reason: 'Recuperação administrativa pelo Painel Admin'
      });
      if (!data || data.success !== true) throw new Error((data && data.message) || 'Não foi possível recuperar a ficha.');
      await openFormDetail(state.selectedForm.id);
      renderFormDetailFeedback('Ficha recuperada com sucesso e restaurada na listagem ativa.', false);
      await loadForms();
    } catch (err) {
      renderFormDetailFeedback(errorText(err, 'Erro ao recuperar a ficha.'), true);
    } finally {
      state.formRestoring = false;
      if (btn) { btn.disabled = false; btn.textContent = 'Recuperar ficha'; }
    }
  }

  /* ---------------------------------------------------------
     INICIALIZAÇÃO
     --------------------------------------------------------- */
  function activateAccountsSubtab() {
    var section = $('tab-customers');
    if (!section) return;
    var subtabs = section.querySelector('.partners-subtabs');
    if (subtabs) subtabs.style.display = 'flex';
    var detail = $('customer-account-detail-view');
    var formDetail = $('customer-form-detail-view');
    if (detail) detail.hidden = true;
    if (formDetail) formDetail.hidden = true;
    var accountsPanel = $('subtab-customers-accounts');
    var panels = section.querySelectorAll('.partners-subtab-panel');
    panels.forEach(function (panel) { panel.hidden = panel !== accountsPanel; });
    var buttons = section.querySelectorAll('.partners-subtab-btn');
    buttons.forEach(function (btn) {
      var active = btn.getAttribute('data-subtab') === 'subtab-customers-accounts';
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    loadList();
  }

  function bind() {
    var search = $('customer-acc-search');
    if (search) {
      var timer = null;
      search.addEventListener('input', function () {
        if (timer) clearTimeout(timer);
        timer = setTimeout(loadList, 320);
      });
    }

    var includeDeleted = $('customer-acc-include-deleted');
    if (includeDeleted) includeDeleted.addEventListener('change', loadList);

    var refresh = $('btn-customer-refresh');
    if (refresh) refresh.addEventListener('click', loadList);

    var back = $('btn-back-customer-list');
    if (back) back.addEventListener('click', showListView);

    var editForm = $('form-customer-edit');
    if (editForm) editForm.addEventListener('submit', saveAccount);

    var deleteBtn = $('btn-customer-delete');
    if (deleteBtn) deleteBtn.addEventListener('click', openDeleteModal);
    var cancelDelete = $('btn-customer-delete-cancel');
    if (cancelDelete) cancelDelete.addEventListener('click', closeDeleteModal);
    var confirm = $('btn-customer-delete-confirm');
    if (confirm) confirm.addEventListener('click', confirmDelete);

    var messageForm = $('form-customer-message');
    if (messageForm) messageForm.addEventListener('submit', sendMessage);
    var body = $('customer-message-body');
    if (body) {
      body.addEventListener('input', updateCounter);
      body.addEventListener('keydown', function (e) {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') sendMessage(e);
      });
    }

    var tabButton = document.querySelector('.nav-tab[data-tab="tab-customers"]');
    if (tabButton) {
      tabButton.addEventListener('click', function () {
        setTimeout(function () {
          var section = $('tab-customers');
          if (section && section.classList.contains('active')) {
            activateAccountsSubtab();
          }
        }, 60);
      });
    }

    var section = $('tab-customers');
    if (section) {
      section.querySelectorAll('.partners-subtab-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var target = btn.getAttribute('data-subtab');
          var detail = $('customer-account-detail-view');
          var formDetail = $('customer-form-detail-view');
          section.querySelector('.partners-subtabs').style.display = 'flex';
          if (detail) detail.hidden = true;
          if (formDetail) formDetail.hidden = true;
          section.querySelectorAll('.partners-subtab-panel').forEach(function (panel) {
            panel.hidden = panel.id !== target;
          });
          section.querySelectorAll('.partners-subtab-btn').forEach(function (b) {
            var active = b.getAttribute('data-subtab') === target;
            b.classList.toggle('active', active);
            b.setAttribute('aria-selected', active ? 'true' : 'false');
          });
          if (target === 'subtab-customers-accounts') loadList();
          if (target === 'subtab-customers-form') loadForms();
          if (target === 'subtab-customers-ticket' && global.AdminTicket && typeof global.AdminTicket.load === 'function') global.AdminTicket.load();
          if (target === 'subtab-customers-lodging') {
            // Decisão 29 (10/12/2026): Clientes > Hospedagens virou um
            // atalho para a Central — clicar nela leva para a Hospedagens
            // vendidas na Central (a sub-aba era vazia, sem renderizador).
            var lodgingTab = document.querySelector('.nav-tab[data-tab="tab-lodging"]');
            if (lodgingTab) lodgingTab.click();
            if (global.AdminLodging && typeof global.AdminLodging.openSoldSubtab === 'function') {
              global.AdminLodging.openSoldSubtab();
            }
          }
        });
      });
    }

    var formRefresh = $('btn-customer-form-refresh');
    if (formRefresh) formRefresh.addEventListener('click', loadForms);
    var formSearch = $('customer-form-search');
    if (formSearch) {
      var formTimer = null;
      formSearch.addEventListener('input', function () {
        if (formTimer) clearTimeout(formTimer);
        formTimer = setTimeout(loadForms, 320);
      });
    }
    var formStatus = $('customer-form-status');
    if (formStatus) formStatus.addEventListener('change', loadForms);
    var formBack = $('btn-back-customer-form-list');
    if (formBack) formBack.addEventListener('click', showFormsListView);
    var formExport = $('btn-customer-form-export');
    if (formExport) formExport.addEventListener('click', exportFormsExcel);
    var formEdit = $('form-customer-registration-edit');
    if (formEdit) formEdit.addEventListener('submit', saveFormDetail);
    var btnFormEdit = $('btn-customer-form-edit');
    if (btnFormEdit) btnFormEdit.addEventListener('click', function () {
      renderFormDetailFeedback('', false);
      setFormEditMode(true);
    });
    var btnFormCancelEdit = $('btn-customer-form-cancel-edit');
    if (btnFormCancelEdit) btnFormCancelEdit.addEventListener('click', function () {
      if (state.selectedForm) fillFormDetail(state.selectedForm);
      setFormEditMode(false);
      renderFormDetailFeedback('', false);
    });
    var btnFormDelete = $('btn-customer-form-delete');
    if (btnFormDelete) btnFormDelete.addEventListener('click', openFormDeleteModal);
    var btnFormDeleteCancel = $('btn-customer-form-delete-cancel');
    if (btnFormDeleteCancel) btnFormDeleteCancel.addEventListener('click', closeFormDeleteModal);
    var btnFormDeleteConfirm = $('btn-customer-form-delete-confirm');
    if (btnFormDeleteConfirm) btnFormDeleteConfirm.addEventListener('click', confirmFormDelete);
    var formDelModal = $('customer-form-delete-modal');
    if (formDelModal) formDelModal.addEventListener('click', function (e) { if (e.target === formDelModal) closeFormDeleteModal(); });
    var btnFormRestore = $('btn-customer-form-restore');
    if (btnFormRestore) btnFormRestore.addEventListener('click', restoreFormDetail);
    var formMsgForm = $('form-customer-form-message');
    if (formMsgForm) formMsgForm.addEventListener('submit', sendFormMessage);
    var formMsgBody = $('customer-form-msg-body');
    if (formMsgBody) formMsgBody.addEventListener('input', updateFormMsgCounter);

    var modal = $('customer-delete-modal');
    if (modal) {
      modal.addEventListener('click', function (e) {
        if (e.target === modal) closeDeleteModal();
      });
    }

    updateCounter();
  }

  function init() {
    if (global.__adminCustomersInitialized) return;
    global.__adminCustomersInitialized = true;
    bind();

    var section = $('tab-customers');
    if (section && section.classList.contains('active')) {
      activateAccountsSubtab();
    }
  }

  global.AdminCustomers = {
    init: init,
    load: loadList,
    openDetail: openDetail,
    loadForms: loadForms,
    openFormDetail: openFormDetail,
    exportFormsExcel: exportFormsExcel
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }
})(typeof window !== 'undefined' ? window : this);
