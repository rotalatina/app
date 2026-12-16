/* Painel admin — Financeiro do evento (Max, 16/12/2026).
   Linguagem simples: vendeu, entrou, falta entrar, custos e sobra.
   Fonte única: RPC bdc2027_admin_finance_dashboard lê pedidos, itens,
   parcelas, eventos do gateway, reservas, Listagem e custos manuais.
   Venda só é receita com gateway confirmado. */
(function (global) {
  'use strict';

  var SERVICE_LABELS = {
    onibus_rj: 'Ônibus RJ', onibus_sp: 'Ônibus SP', flexboat: 'Flexboat',
    refeicao: 'Refeição', escuna: 'Escuna', water_bike: 'Water Bike',
    hospedagem: 'Hospedagem', equipe: 'Equipe', midia: 'Mídia',
    taxas: 'Taxas', outro: 'Outro'
  };
  var CATEGORY_OPTIONS = Object.keys(SERVICE_LABELS).map(function (key) {
    return { value: key, label: SERVICE_LABELS[key] };
  });
  var state = {
    view: 'resumo', data: null, loading: false,
    search: '', receivableFilter: 'todos',
    editingCostId: null, costCategory: 'outro', costStatus: 'previsto',
    adjust: null, adjustStatus: '',
    projectionPackage: 'confort', projectionQty: 10,
    detailsOrderId: null, details: null, history: []
  };

  function $(id) { return document.getElementById(id); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function money(v) {
    return num(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }
  function dateLabel(v) {
    if (!v) return '—';
    var parts = String(v).slice(0, 10).split('-');
    return parts.length === 3 ? parts[2] + '/' + parts[1] + '/' + parts[0] : String(v);
  }
  function client() {
    if (!global.AdminAuth || typeof global.AdminAuth.getClient !== 'function') return null;
    try { return global.AdminAuth.getClient(); } catch (e) { return null; }
  }
  async function rpc(name, params) {
    var c = client();
    if (!c) throw new Error('Entre novamente para ver o Financeiro.');
    var res = await c.rpc(name, params || {});
    if (res && res.error) throw res.error;
    return res ? res.data : null;
  }
  function feedback(msg, isError) {
    var el = $('finance-feedback');
    if (!el) return;
    el.hidden = !msg;
    el.textContent = msg || '';
    el.classList.toggle('customer-feedback--error', !!isError);
    el.classList.toggle('customer-feedback--ok', !isError);
  }
  function statusDot(label, kind) {
    return '<span class="finance-status finance-status--' + esc(kind || 'ok') + '"><i aria-hidden="true"></i>' + esc(label) + '</span>';
  }
  function metric(label, value, note, kind) {
    return '<div class="finance-metric' + (kind ? ' finance-metric--' + kind : '') + '">' +
      '<span>' + esc(label) + '</span><strong>' + esc(value) + '</strong>' +
      (note ? '<small>' + esc(note) + '</small>' : '') + '</div>';
  }
  function table(headers, rows, emptyText) {
    if (!rows.length) return '<div class="finance-empty">' + esc(emptyText || 'Nada aqui ainda.') + '</div>';
    return '<div class="finance-table-wrap"><table class="finance-table"><thead><tr>' +
      headers.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') +
      '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>';
  }
  function warnings() {
    var d = state.data || {}, s = d.summary || {}, out = [];
    if (d.test_prices) out.push('Os pacotes ainda estão com preço de teste. Não use a Projeção para decidir preço de verdade.');
    if (num(s.orders_without_gateway) > 0) {
      out.push(num(s.orders_without_gateway) + ' pedido(s) confirmado(s) sem pagamento confirmado pelo gateway ficaram fora das contas.');
    }
    if (num(s.lodging_missing_due) > 0) {
      out.push(num(s.lodging_missing_due) + ' hospedagem(ns) ainda sem valor para pagar à pousada. A sobra pode mudar.');
    }
    return out.map(function (w) { return '<div class="finance-warning">' + esc(w) + '</div>'; }).join('');
  }

  /* Sanfona própria: nada de lista nativa do sistema. */
  function mountSelect(host, options, value, onChange, label) {
    if (!host) return;
    var selected = options.filter(function (o) { return o.value === value; })[0] || options[0];
    host.innerHTML =
      '<div class="finance-select">' +
        '<button type="button" class="finance-select-btn" aria-haspopup="listbox" aria-expanded="false" aria-label="' + esc(label || 'Escolher') + '">' +
          '<span>' + esc(selected ? selected.label : '') + '</span><span aria-hidden="true">▾</span></button>' +
        '<div class="finance-select-panel" role="listbox" hidden>' +
          options.map(function (o) {
            var active = selected && o.value === selected.value;
            return '<button type="button" role="option" aria-selected="' + active + '" class="finance-select-option' +
              (active ? ' is-selected' : '') + '" data-value="' + esc(o.value) + '"><span>' + esc(o.label) +
              '</span><span aria-hidden="true">' + (active ? '✓' : '') + '</span></button>';
          }).join('') +
        '</div></div>';
    var btn = host.querySelector('.finance-select-btn');
    var panel = host.querySelector('.finance-select-panel');
    var opts = Array.prototype.slice.call(host.querySelectorAll('.finance-select-option'));
    function close(focusBtn) {
      panel.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
      if (focusBtn) btn.focus();
    }
    function open() {
      document.querySelectorAll('.finance-select-panel').forEach(function (p) { if (p !== panel) p.hidden = true; });
      panel.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      var active = host.querySelector('.finance-select-option.is-selected') || opts[0];
      if (active) active.focus();
    }
    btn.addEventListener('click', function () { panel.hidden ? open() : close(false); });
    btn.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
    });
    opts.forEach(function (opt, idx) {
      opt.addEventListener('click', function () {
        close(true);
        onChange(opt.dataset.value);
      });
      opt.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          var next = e.key === 'ArrowDown' ? opts[Math.min(idx + 1, opts.length - 1)] : opts[Math.max(idx - 1, 0)];
          if (next) next.focus();
        } else if (e.key === 'Home' || e.key === 'End') {
          e.preventDefault();
          (e.key === 'Home' ? opts[0] : opts[opts.length - 1]).focus();
        } else if (e.key === 'Escape') { e.preventDefault(); close(true); }
        else if (e.key === 'Tab') close(false);
      });
    });
    host.addEventListener('focusout', function () {
      setTimeout(function () { if (!host.contains(document.activeElement)) close(false); }, 0);
    });
  }

  function renderSummary() {
    var d = state.data, s = d.summary || {};
    var leftKind = num(s.expected_left) < 0 ? 'bad' : 'good';
    return warnings() +
      '<div class="finance-hero">' +
        '<div><span>Se vender tudo que já vendeu e pagar tudo que falta</span>' +
        '<strong class="' + (num(s.expected_left) < 0 ? 'is-negative' : '') + '">' + money(s.expected_left) + '</strong>' +
        '<small>' + (num(s.expected_left) < 0 ? 'Ainda falta vender para fechar a conta.' : 'É o que sobra no papel.') + '</small></div>' +
        '<div class="finance-hero-side"><span>Caixa hoje</span><strong>' + money(s.cash_today) + '</strong>' +
        '<small>Entrou menos custos já pagos.</small></div></div>' +
      '<div class="finance-metrics">' +
        metric('Já vendeu', money(s.sold), 'Só venda com pagamento confirmado.') +
        metric('Já entrou', money(s.received), 'Dinheiro confirmado.') +
        metric('Falta entrar', money(s.receivable), 'Parcelas que ainda vão vencer.') +
        metric('Atrasado', money(s.overdue), 'Parcela vencida e não paga.', num(s.overdue) > 0 ? 'bad' : '') +
        metric('Custos lançados', money(s.manual_costs), money(s.manual_costs_paid) + ' já pago.') +
        metric('Pousadas a pagar', money(s.lodging_due), 'Pagar em ' + dateLabel(d.event && d.event.inn_payment_date) + '.') +
        metric('Ainda vai sair', money(s.still_to_pay), 'Custos pendentes + pousadas.') +
        metric('Falta vender', money(s.need_to_sell), 'Para custos e pousadas se pagarem.', leftKind) +
      '</div>' +
      '<div class="finance-note">Conta simples: vendeu − custos lançados − pousadas a pagar = sobra prevista.</div>';
  }

  function receivableRows() {
    var rows = (state.data.receivables || []).slice();
    var q = state.search.trim().toLowerCase();
    return rows.filter(function (r) {
      if (state.receivableFilter === 'falta' && num(r.balance) <= 0) return false;
      if (state.receivableFilter === 'atrasado' && num(r.overdue_amount) <= 0) return false;
      if (state.receivableFilter === 'quitado' && num(r.balance) > 0) return false;
      if (!q) return true;
      return [r.buyer_name, r.buyer_email, r.order_code].join(' ').toLowerCase().indexOf(q) !== -1;
    });
  }
  function methodLabel(m) {
    return { pix: 'Pix', card: 'Cartão', transfer: 'Transferência', cash: 'Dinheiro', other: 'Outro' }[m] || '—';
  }
  function renderReceivables() {
    var rows = receivableRows().map(function (r) {
      var status = num(r.overdue_amount) > 0 ? statusDot('Atrasado', 'bad')
        : num(r.balance) > 0 ? statusDot('Falta pagar', 'warn') : statusDot('Quitado', 'ok');
      return '<tr><td class="finance-name">' + esc(r.buyer_name || 'Sem nome') +
        '<small>' + esc(r.order_code || '') + '</small></td>' +
        '<td>' + status + '<small>' + esc(methodLabel(r.method)) + '</small></td>' +
        '<td>' + money(r.total) + '</td><td>' + money(r.received) + '</td>' +
        '<td>' + money(r.balance) + '</td>' +
        '<td>' + num(r.paid_count) + ' paga(s)<small>' + num(r.open_count) + ' aberta(s)</small></td>' +
        '<td>' + dateLabel(r.next_due_date) + '</td>' +
        '<td class="finance-actions"><button type="button" class="btn btn--secondary btn--sm" data-finance-details="' + esc(r.order_id) + '">Ver parcelas</button></td></tr>';
    });
    var details = '';
    if (state.details) details = renderPaymentDetails();
    return '<div class="finance-tools">' +
      '<input type="search" id="finance-search" class="form-input" placeholder="Buscar pessoa ou pedido…" value="' + esc(state.search) + '" aria-label="Buscar recebimentos">' +
      '<div id="finance-receivable-filter" class="finance-filter"></div>' +
      '<button type="button" class="btn btn--secondary" data-finance-refresh>Atualizar</button></div>' +
      table(['Pessoa', 'Situação', 'Total', 'Já entrou', 'Falta', 'Parcelas', 'Próximo vencimento', ''],
        rows, 'Nenhuma venda com pagamento confirmado nesta busca.') + details;
  }
  function installmentStatus(s) {
    return { paid: 'Paga', pending: 'Esperando', failed: 'Não pagou', cancelled: 'Cancelada', refunded: 'Devolvida' }[s] || s || '—';
  }
  function renderPaymentDetails() {
    var d = state.details || {};
    var rows = (d.installments || []).map(function (i) {
      var canAdjust = i.status !== 'paid' && i.status !== 'refunded';
      return '<tr><td class="finance-name">Parcela ' + num(i.sequence) + '</td>' +
        '<td>' + money(i.amount) + '</td><td>' + dateLabel(i.due_date) + '</td>' +
        '<td>' + statusDot(installmentStatus(i.status), i.status === 'paid' ? 'ok' : 'warn') + '</td>' +
        '<td>' + esc(methodLabel(i.method)) + '</td>' +
        '<td class="finance-actions">' + (canAdjust
          ? '<button type="button" class="btn btn--secondary btn--sm" data-finance-adjust="' + esc(i.installment_id) + '">Corrigir</button>' : '') +
        '</td></tr>';
    });
    var events = (state.history || []).slice(0, 8).map(function (e) {
      var label = { captured: 'Pagamento confirmado', manual_confirmation: 'Pagamento confirmado',
        created: 'Cobrança criada', authorized: 'Pagamento autorizado', failed: 'Pagamento falhou',
        cancelled: 'Cobrança cancelada', refunded: 'Dinheiro devolvido', webhook_received: 'Aviso do gateway' }[e.event_type] || e.event_type;
      return '<li><span>' + esc(label) + '</span><strong>' + money(e.amount) + '</strong><small>' +
        esc(dateLabel(e.created_at)) + (e.gateway ? ' · ' + esc(e.gateway) : '') + '</small></li>';
    }).join('');
    return '<section class="finance-detail"><div class="finance-detail-head"><div>' +
      '<span>Pedido ' + esc(d.order_code || '') + '</span><h3>Parcelas</h3></div>' +
      '<button type="button" class="btn btn--secondary btn--sm" data-finance-close-details>Fechar</button></div>' +
      table(['Parcela', 'Valor', 'Vence', 'Situação', 'Como paga', ''], rows, 'Sem parcelas neste pedido.') +
      (events ? '<h4>O que aconteceu</h4><ul class="finance-events">' + events + '</ul>' : '') + '</section>';
  }

  function renderPackages() {
    var pkgRows = (state.data.packages || []).map(function (p) {
      return '<tr><td class="finance-name">' + esc(p.name) + '<small>Hoje: ' + money(p.base_price) + '</small></td>' +
        '<td>' + num(p.quantity) + '</td><td>' + num(p.orders_count) + '</td><td>' + money(p.sold_amount) + '</td></tr>';
    });
    var itemRows = (state.data.items || []).map(function (i) {
      var kind = i.item_type === 'addon' ? 'Adicional' : i.item_type === 'lodging' ? 'Hospedagem' : 'Taxa';
      return '<tr><td class="finance-name">' + esc(i.name) + '<small>' + kind + '</small></td>' +
        '<td>' + num(i.quantity) + '</td><td>' + num(i.orders_count) + '</td><td>' + money(i.sold_amount) + '</td></tr>';
    });
    return warnings() + '<h3 class="finance-section-title">Pacotes vendidos</h3>' +
      table(['Pacote', 'Pessoas', 'Pedidos', 'Vendeu'], pkgRows, 'Nenhum pacote vendido com pagamento confirmado.') +
      '<h3 class="finance-section-title">Itens vendidos fora do pacote</h3>' +
      table(['Item', 'Quantidade', 'Pedidos', 'Vendeu'], itemRows, 'Nenhum item vendido fora do pacote ainda.');
  }

  function renderLodging() {
    var byInn = (state.data.lodging_by_inn || []).map(function (r) {
      return '<tr><td class="finance-name">' + esc(r.inn_name) + '<small>' + num(r.reservations_count) + ' reserva(s)</small></td>' +
        '<td>' + money(r.extra_paid_by_customer) + '</td><td>' + money(r.internal_credit) + '</td>' +
        '<td>' + (r.amount_due_to_inn == null ? 'Falta valor' : money(r.amount_due_to_inn)) + '</td>' +
        '<td>' + (r.lodging_margin == null ? '—' : money(r.lodging_margin)) + '</td></tr>';
    });
    var rows = (state.data.lodging || []).map(function (r) {
      return '<tr><td class="finance-name">' + esc(r.inn_name || 'Pousada') +
        '<small>' + esc(r.room_name || '') + ' · ' + esc(r.order_code || '') + '</small></td>' +
        '<td>' + esc(r.buyer_name || '—') + '</td>' +
        '<td>' + (r.booking_mode === 'private' ? 'Quarto inteiro' : 'Coletivo') + '<small>' + num(r.seats || r.occupancy) + ' vaga(s)</small></td>' +
        '<td>' + money(r.extra_paid_by_customer) + '</td><td>' + money(r.internal_credit) + '</td>' +
        '<td>' + (r.amount_due_to_inn == null ? statusDot('Falta valor', 'warn') : money(r.amount_due_to_inn)) + '</td></tr>';
    });
    return warnings() +
      '<div class="finance-note">Pagar às pousadas em <strong>' + dateLabel(state.data.event && state.data.event.inn_payment_date) +
      '</strong>, um dia antes do evento. Esta tela só mostra a lista; ela não paga ninguém.</div>' +
      '<h3 class="finance-section-title">Quanto cada pousada recebe</h3>' +
      table(['Pousada', 'Cliente pagou a mais', 'Parte interna', 'Pagar à pousada', 'Sobra da hospedagem'],
        byInn, 'Nenhuma hospedagem vendida com pagamento confirmado.') +
      '<h3 class="finance-section-title">Reserva por reserva</h3>' +
      table(['Pousada e quarto', 'Comprador', 'Tipo', 'Cliente pagou a mais', 'Parte interna', 'Pagar à pousada'],
        rows, 'Nenhuma reserva aqui ainda.') +
      '<div class="finance-note">Parte interna é a conta de R$ 350 por pessoa que só você vê aqui. O cliente nunca vê esse valor.</div>';
  }

  function renderThirdParties() {
    var rows = (state.data.third_parties || []).map(function (r) {
      return '<tr><td class="finance-name">' + esc(SERVICE_LABELS[r.service_key] || r.service_key) + '</td>' +
        '<td>' + num(r.people_count) + '</td><td>' + money(r.cost_total) + '</td>' +
        '<td>' + money(r.cost_paid) + '</td><td>' + money(r.cost_pending) + '</td>' +
        '<td>' + (r.cost_per_person == null ? '—' : money(r.cost_per_person)) + '</td></tr>';
    });
    return '<div class="finance-note">As pessoas vêm da aba Listagem. O custo vem dos custos que você lança aqui no Financeiro.</div>' +
      table(['Serviço', 'Pessoas', 'Custo total', 'Já pagou', 'Falta pagar', 'Custo por pessoa'],
        rows, 'Nenhum serviço aqui ainda.') +
      '<div class="finance-tools finance-tools--end"><button type="button" class="btn btn--primary" data-finance-new-cost>Novo custo</button></div>';
  }

  function renderCosts() {
    var rows = (state.data.costs || []).map(function (c) {
      var paid = c.status === 'realizado';
      return '<tr><td class="finance-name">' + esc(c.description) +
        '<small>' + esc(SERVICE_LABELS[c.category] || c.category || 'Outro') +
        (c.supplier_name ? ' · ' + esc(c.supplier_name) : '') + '</small></td>' +
        '<td>' + money(c.amount) + '</td>' +
        '<td>' + statusDot(paid ? 'Já pagou' : 'Ainda vai pagar', paid ? 'ok' : 'warn') + '</td>' +
        '<td>' + dateLabel(c.due_date) + '</td>' +
        '<td class="finance-actions"><button type="button" class="btn btn--secondary btn--sm" data-finance-edit-cost="' + esc(c.id) + '">Editar</button>' +
        '<button type="button" class="btn btn--secondary btn--sm" data-finance-delete-cost="' + esc(c.id) + '">Excluir</button></td></tr>';
    });
    return '<div class="finance-tools finance-tools--end">' +
      '<button type="button" class="btn btn--primary" data-finance-new-cost>Novo custo</button></div>' +
      table(['Custo', 'Valor', 'Situação', 'Vence', ''], rows,
        'Nenhum custo lançado. Toque em Novo custo para começar.');
  }

  function projectionPackage() {
    return (state.data.packages || []).filter(function (p) { return p.code === state.projectionPackage; })[0] ||
      (state.data.packages || [])[0] || { code: '', name: 'Pacote', base_price: 0 };
  }
  function renderProjection() {
    var s = state.data.summary || {};
    var pkg = projectionPackage();
    var qty = Math.max(0, Math.floor(num(state.projectionQty)));
    var enters = qty * num(pkg.base_price);
    var after = num(s.expected_left) + enters;
    var need = num(s.need_to_sell);
    var rows = (state.data.packages || []).map(function (p) {
      var count = num(p.base_price) > 0 ? Math.ceil(need / num(p.base_price)) : 0;
      return '<tr><td class="finance-name">' + esc(p.name) + '<small>' + money(p.base_price) + ' cada</small></td>' +
        '<td>' + (need <= 0 ? '0' : count) + '</td><td>' + money(count * num(p.base_price)) + '</td></tr>';
    });
    return warnings() +
      '<div class="finance-projection">' +
        '<div><span>Falta vender para fechar a conta</span><strong>' + money(need) + '</strong>' +
        '<small>Custos lançados + pousadas − o que já vendeu.</small></div>' +
        '<div class="finance-projection-controls">' +
          '<span class="form-label">Se vender mais deste pacote</span><div id="finance-projection-package"></div>' +
          '<label class="form-label" for="finance-projection-qty">Quantas pessoas?</label>' +
          '<input type="number" id="finance-projection-qty" class="form-input" min="0" step="1" value="' + qty + '">' +
          '<div class="finance-projection-result"><span>Entra ' + money(enters) + '</span>' +
          '<strong>' + (after < 0 ? 'Ainda falta ' + money(Math.abs(after)) : 'Sobra ' + money(after)) + '</strong></div>' +
        '</div></div>' +
      '<h3 class="finance-section-title">Quantos pacotes fecham a conta?</h3>' +
      table(['Pacote', 'Pessoas', 'Entra'], rows, 'Sem pacotes para simular.');
  }

  function renderReports() {
    var reports = [
      ['resumo', 'Resumo', 'Vendeu, entrou, custos, pousadas e sobra.'],
      ['recebimentos', 'Recebimentos', 'Pessoa por pessoa, total, pago e falta.'],
      ['pacotes', 'Pacotes e itens', 'O que vendeu e quanto entrou.'],
      ['hospedagem', 'Hospedagem', 'Quanto pagar para cada pousada.'],
      ['terceiros', 'Terceiros', 'Pessoas e custo de cada serviço.'],
      ['custos', 'Custos', 'Tudo que você lançou para pagar.']
    ];
    return '<div class="finance-reports">' + reports.map(function (r) {
      return '<div class="finance-report"><div><strong>' + esc(r[1]) + '</strong><small>' + esc(r[2]) + '</small></div>' +
        '<button type="button" class="btn btn--primary" data-finance-excel="' + r[0] + '">Excel</button></div>';
    }).join('') + '</div>';
  }

  function render() {
    var host = $('finance-content');
    if (!host) return;
    if (state.loading) { host.innerHTML = '<div class="finance-empty">Carregando o dinheiro do evento…</div>'; return; }
    if (!state.data) { host.innerHTML = '<div class="finance-empty">Toque em Financeiro para carregar.</div>'; return; }
    var views = {
      resumo: renderSummary, recebimentos: renderReceivables, pacotes: renderPackages,
      hospedagem: renderLodging, terceiros: renderThirdParties, custos: renderCosts,
      projecao: renderProjection, relatorios: renderReports
    };
    host.innerHTML = (views[state.view] || renderSummary)();
    bindViewControls();
  }
  function bindViewControls() {
    var search = $('finance-search');
    if (search) search.addEventListener('input', function () {
      state.search = search.value;
      var pos = search.selectionStart;
      render();
      var next = $('finance-search');
      if (next) { next.focus(); next.setSelectionRange(pos, pos); }
    });
    mountSelect($('finance-receivable-filter'), [
      { value: 'todos', label: 'Todos' }, { value: 'falta', label: 'Falta pagar' },
      { value: 'atrasado', label: 'Atrasado' }, { value: 'quitado', label: 'Quitado' }
    ], state.receivableFilter, function (v) { state.receivableFilter = v; render(); }, 'Filtrar recebimentos');
    var packages = (state.data && state.data.packages || []).map(function (p) {
      return { value: p.code, label: p.name + ' · ' + money(p.base_price) };
    });
    mountSelect($('finance-projection-package'), packages, state.projectionPackage,
      function (v) { state.projectionPackage = v; render(); }, 'Escolher pacote');
    var qty = $('finance-projection-qty');
    if (qty) qty.addEventListener('input', function () {
      state.projectionQty = qty.value;
      var pos = qty.selectionStart;
      render();
      var next = $('finance-projection-qty');
      if (next) { next.focus(); next.setSelectionRange(pos, pos); }
    });
  }

  async function load() {
    if (state.loading) return;
    state.loading = true; render();
    try {
      state.data = await rpc('bdc2027_admin_finance_dashboard');
      feedback('');
    } catch (e) {
      feedback((e && e.message) || 'Não foi possível carregar o Financeiro.', true);
    } finally {
      state.loading = false; render();
    }
  }
  function setView(view) {
    state.view = view;
    document.querySelectorAll('.finance-subtab-btn').forEach(function (b) {
      var active = b.dataset.financeView === view;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    if (!state.data) load(); else render();
  }

  function mountCostSelects() {
    mountSelect($('finance-cost-category'), CATEGORY_OPTIONS, state.costCategory,
      function (v) { state.costCategory = v; mountCostSelects(); }, 'Parte do custo');
    mountSelect($('finance-cost-status'), [
      { value: 'previsto', label: 'Ainda vou pagar' },
      { value: 'realizado', label: 'Já paguei' }
    ], state.costStatus, function (v) { state.costStatus = v; mountCostSelects(); }, 'Já pagou?');
  }
  function openCost(cost) {
    state.editingCostId = cost ? cost.id : null;
    state.costCategory = cost ? (cost.category || 'outro') : 'outro';
    state.costStatus = cost ? cost.status : 'previsto';
    $('finance-cost-title').textContent = cost ? 'Editar custo' : 'Novo custo';
    $('finance-cost-description').value = cost ? cost.description : '';
    $('finance-cost-supplier').value = cost && cost.supplier_name ? cost.supplier_name : '';
    $('finance-cost-amount').value = cost ? cost.amount : '';
    $('finance-cost-due').value = cost && cost.due_date ? String(cost.due_date).slice(0, 10) : '';
    $('finance-cost-notes').value = cost && cost.notes ? cost.notes : '';
    mountCostSelects();
    $('finance-cost-modal').hidden = false;
    document.body.style.overflow = 'hidden';
    $('finance-cost-description').focus();
  }
  function closeCost() {
    $('finance-cost-modal').hidden = true;
    document.body.style.overflow = '';
    state.editingCostId = null;
  }
  async function saveCost(event) {
    event.preventDefault();
    var btn = $('finance-cost-save');
    btn.disabled = true;
    try {
      await rpc('bdc2027_admin_finance_cost_save', {
        p_id: state.editingCostId,
        p_category: state.costCategory,
        p_service_key: state.costCategory,
        p_description: $('finance-cost-description').value,
        p_supplier_name: $('finance-cost-supplier').value,
        p_amount: Number($('finance-cost-amount').value),
        p_status: state.costStatus,
        p_due_date: $('finance-cost-due').value || null,
        p_notes: $('finance-cost-notes').value
      });
      closeCost();
      await load();
    } catch (e) {
      feedback((e && e.message) || 'Não foi possível salvar o custo.', true);
    } finally { btn.disabled = false; }
  }
  async function deleteCost(id) {
    var cost = (state.data.costs || []).filter(function (c) { return String(c.id) === String(id); })[0];
    var ok = global.AdminNav && global.AdminNav.confirmAction
      ? await global.AdminNav.confirmAction({
          title: 'Tem certeza?',
          description: 'Excluir o custo "' + (cost ? cost.description : '') + '" de vez?',
          confirmLabel: 'Sim, excluir'
        }) : false;
    if (!ok) return;
    try {
      await rpc('bdc2027_admin_finance_cost_delete', { p_id: id });
      await load();
    } catch (e) {
      feedback((e && e.message) || 'Não foi possível excluir o custo.', true);
    }
  }

  async function openDetails(orderId) {
    state.detailsOrderId = orderId;
    feedback('');
    try {
      var results = await Promise.all([
        rpc('bdc2027_admin_payment_details', { p_order_id: orderId }),
        rpc('bdc2027_admin_payment_history', { p_order_id: orderId })
      ]);
      state.details = results[0];
      state.history = Array.isArray(results[1]) ? results[1] : [];
      render();
      var detail = document.querySelector('.finance-detail');
      if (detail) detail.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {
      feedback((e && e.message) || 'Não foi possível abrir as parcelas.', true);
    }
  }
  function mountAdjustSelect() {
    mountSelect($('finance-adjust-status'), [
      { value: '', label: 'Não mudar' },
      { value: 'pending', label: 'Esperando pagamento' },
      { value: 'failed', label: 'Não pagou' },
      { value: 'cancelled', label: 'Cancelada' }
    ], state.adjustStatus, function (v) { state.adjustStatus = v; mountAdjustSelect(); }, 'Situação da parcela');
  }
  function openAdjust(installmentId) {
    var inst = ((state.details || {}).installments || [])
      .filter(function (i) { return String(i.installment_id) === String(installmentId); })[0];
    if (!inst) return;
    state.adjust = inst;
    state.adjustStatus = '';
    $('finance-adjust-who').textContent = 'Parcela ' + num(inst.sequence) + ' · ' + money(inst.amount) +
      ' · vence em ' + dateLabel(inst.due_date);
    $('finance-adjust-amount').value = inst.amount;
    $('finance-adjust-due').value = inst.due_date ? String(inst.due_date).slice(0, 10) : '';
    $('finance-adjust-reason').value = '';
    mountAdjustSelect();
    $('finance-adjust-modal').hidden = false;
    document.body.style.overflow = 'hidden';
    $('finance-adjust-amount').focus();
  }
  function closeAdjust() {
    $('finance-adjust-modal').hidden = true;
    document.body.style.overflow = '';
    state.adjust = null;
  }
  async function saveAdjust(event) {
    event.preventDefault();
    if (!state.adjust) return;
    var reason = $('finance-adjust-reason').value.trim();
    if (reason.length < 5) { feedback('Diga o motivo da correção.', true); return; }
    var btn = $('finance-adjust-save');
    btn.disabled = true;
    try {
      var result = await rpc('bdc2027_admin_adjust_installment', {
        p_installment_id: state.adjust.installment_id,
        p_amount: $('finance-adjust-amount').value === '' ? null : Number($('finance-adjust-amount').value),
        p_due_date: $('finance-adjust-due').value || null,
        p_status: state.adjustStatus || null,
        p_reason: reason
      });
      if (!result || result.audited !== true) throw new Error('O servidor não confirmou a correção.');
      var orderId = state.detailsOrderId;
      closeAdjust();
      await load();
      if (orderId) await openDetails(orderId);
    } catch (e) {
      feedback((e && e.message) || 'Não foi possível corrigir a parcela.', true);
    } finally { btn.disabled = false; }
  }

  function excelRows(kind) {
    var d = state.data || {}, s = d.summary || {};
    if (kind === 'resumo') return {
      sheet: 'Resumo',
      columns: [{ key: 'item', label: 'Item' }, { key: 'value', label: 'Valor' }],
      rows: [
        ['Já vendeu', s.sold], ['Já entrou', s.received], ['Falta entrar', s.receivable],
        ['Atrasado', s.overdue], ['Custos lançados', s.manual_costs],
        ['Pousadas a pagar', s.lodging_due], ['Caixa hoje', s.cash_today],
        ['Sobra prevista', s.expected_left], ['Falta vender', s.need_to_sell]
      ].map(function (r) { return { item: r[0], value: money(r[1]) }; })
    };
    if (kind === 'recebimentos') return {
      sheet: 'Recebimentos',
      columns: [
        { key: 'buyer_name', label: 'Pessoa' }, { key: 'order_code', label: 'Pedido' },
        { key: 'total', label: 'Total' }, { key: 'received', label: 'Já entrou' },
        { key: 'balance', label: 'Falta' }, { key: 'next_due_date', label: 'Próximo vencimento' }
      ],
      rows: (d.receivables || []).map(function (r) {
        return { buyer_name: r.buyer_name, order_code: r.order_code, total: money(r.total),
          received: money(r.received), balance: money(r.balance), next_due_date: dateLabel(r.next_due_date) };
      })
    };
    if (kind === 'pacotes') return {
      sheet: 'Pacotes e itens',
      columns: [{ key: 'name', label: 'Nome' }, { key: 'quantity', label: 'Quantidade' },
        { key: 'orders', label: 'Pedidos' }, { key: 'sold', label: 'Vendeu' }],
      rows: (d.packages || []).map(function (p) {
        return { name: p.name, quantity: p.quantity, orders: p.orders_count, sold: money(p.sold_amount) };
      }).concat((d.items || []).map(function (i) {
        return { name: i.name, quantity: i.quantity, orders: i.orders_count, sold: money(i.sold_amount) };
      }))
    };
    if (kind === 'hospedagem') return {
      sheet: 'Hospedagem',
      columns: [{ key: 'inn', label: 'Pousada' }, { key: 'order', label: 'Pedido' },
        { key: 'buyer', label: 'Comprador' }, { key: 'extra', label: 'Cliente pagou a mais' },
        { key: 'internal', label: 'Parte interna' }, { key: 'due', label: 'Pagar à pousada' },
        { key: 'pay_date', label: 'Pagar em' }],
      rows: (d.lodging || []).map(function (r) {
        return { inn: r.inn_name, order: r.order_code, buyer: r.buyer_name,
          extra: money(r.extra_paid_by_customer), internal: money(r.internal_credit),
          due: r.amount_due_to_inn == null ? 'Falta valor' : money(r.amount_due_to_inn),
          pay_date: dateLabel(d.event && d.event.inn_payment_date) };
      })
    };
    if (kind === 'terceiros') return {
      sheet: 'Terceiros',
      columns: [{ key: 'service', label: 'Serviço' }, { key: 'people', label: 'Pessoas' },
        { key: 'cost', label: 'Custo total' }, { key: 'paid', label: 'Já pagou' },
        { key: 'pending', label: 'Falta pagar' }, { key: 'per_person', label: 'Custo por pessoa' }],
      rows: (d.third_parties || []).map(function (r) {
        return { service: SERVICE_LABELS[r.service_key] || r.service_key, people: r.people_count,
          cost: money(r.cost_total), paid: money(r.cost_paid), pending: money(r.cost_pending),
          per_person: r.cost_per_person == null ? '' : money(r.cost_per_person) };
      })
    };
    return {
      sheet: 'Custos',
      columns: [{ key: 'description', label: 'Custo' }, { key: 'category', label: 'Parte' },
        { key: 'supplier', label: 'Quem recebe' }, { key: 'amount', label: 'Valor' },
        { key: 'status', label: 'Situação' }, { key: 'due', label: 'Vence' }],
      rows: (d.costs || []).map(function (c) {
        return { description: c.description, category: SERVICE_LABELS[c.category] || c.category,
          supplier: c.supplier_name || '', amount: money(c.amount),
          status: c.status === 'realizado' ? 'Já pagou' : 'Ainda vai pagar', due: dateLabel(c.due_date) };
      })
    };
  }
  function exportExcel(kind) {
    if (!global.BC_XLSX_LITE) { feedback('Excel indisponível nesta tela.', true); return; }
    var report = excelRows(kind);
    global.BC_XLSX_LITE.downloadXlsx(
      'financeiro-' + kind + '-bachatas-do-caribe-2027.xlsx',
      report.sheet, report.columns, report.rows);
  }

  function init() {
    if (!$('tab-finance')) return;
    document.querySelectorAll('.finance-subtab-btn').forEach(function (b) {
      b.addEventListener('click', function () { setView(b.dataset.financeView); });
    });
    var nav = document.querySelector('.nav-tab[data-tab="tab-finance"]');
    if (nav) nav.addEventListener('click', function () { if (!state.data) load(); });
    $('finance-content').addEventListener('click', function (e) {
      var details = e.target.closest('[data-finance-details]');
      var adjust = e.target.closest('[data-finance-adjust]');
      var newCost = e.target.closest('[data-finance-new-cost]');
      var editCost = e.target.closest('[data-finance-edit-cost]');
      var deleteBtn = e.target.closest('[data-finance-delete-cost]');
      var excel = e.target.closest('[data-finance-excel]');
      if (details) openDetails(details.dataset.financeDetails);
      if (adjust) openAdjust(adjust.dataset.financeAdjust);
      if (newCost) openCost(null);
      if (editCost) {
        var cost = (state.data.costs || []).filter(function (c) {
          return String(c.id) === editCost.dataset.financeEditCost;
        })[0];
        if (cost) openCost(cost);
      }
      if (deleteBtn) deleteCost(deleteBtn.dataset.financeDeleteCost);
      if (excel) exportExcel(excel.dataset.financeExcel);
      if (e.target.closest('[data-finance-refresh]')) load();
      if (e.target.closest('[data-finance-close-details]')) {
        state.details = null; state.detailsOrderId = null; render();
      }
    });
    $('finance-cost-form').addEventListener('submit', saveCost);
    $('finance-cost-cancel').addEventListener('click', closeCost);
    $('finance-cost-modal').addEventListener('click', function (e) { if (e.target === this) closeCost(); });
    $('finance-adjust-form').addEventListener('submit', saveAdjust);
    $('finance-adjust-cancel').addEventListener('click', closeAdjust);
    $('finance-adjust-modal').addEventListener('click', function (e) { if (e.target === this) closeAdjust(); });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (!$('finance-cost-modal').hidden) closeCost();
      if (!$('finance-adjust-modal').hidden) closeAdjust();
      document.querySelectorAll('.finance-select-panel').forEach(function (p) { p.hidden = true; });
    });
    document.addEventListener('click', function (e) {
      if (!e.target.closest('.finance-select')) {
        document.querySelectorAll('.finance-select-panel').forEach(function (p) { p.hidden = true; });
      }
    });
    setTimeout(function () {
      if ($('tab-finance').classList.contains('active') && !state.data) load();
    }, 0);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  global.AdminFinance = {
    load: load, setView: setView, _state: state, _excelRows: excelRows,
    _setData: function (data) { state.data = data; render(); }
  };
})(window);
