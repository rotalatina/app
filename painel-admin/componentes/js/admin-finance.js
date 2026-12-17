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
    search: '', personSearch: '', receivableFilter: 'todos',
    editingItem: null, editingRepasseId: null, repasseObligation: '', repasseMethod: 'pix',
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
    if (d.test_prices) out.push('Pacotes com preço de teste.');
    if (num(s.orders_without_gateway) > 0) {
      out.push(num(s.orders_without_gateway) + ' pedido(s) sem pagamento confirmado fora das contas.');
    }
    if (num(s.missing_item_costs) > 0) {
      out.push(num(s.missing_item_costs) + ' item(ns) sem custo de repasse.');
    }
    if (num(s.lodging_missing_due) > 0) {
      out.push(num(s.lodging_missing_due) + ' hospedagem(ns) sem valor para a pousada.');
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
        '<div><span>Sobra prevista</span>' +
        '<strong class="' + (num(s.expected_left) < 0 ? 'is-negative' : '') + '">' + money(s.expected_left) + '</strong>' +
        '</div>' +
        '<div class="finance-hero-side"><span>Caixa hoje</span><strong>' + money(s.cash_today) + '</strong>' +
        '</div></div>' +
      '<div class="finance-metrics">' +
        metric('Já vendeu', money(s.sold)) +
        metric('Já entrou', money(s.received)) +
        metric('Falta entrar', money(s.receivable)) +
        metric('Atrasado', money(s.overdue), '', num(s.overdue) > 0 ? 'bad' : '') +
        metric('Custo dos itens', money(s.item_costs)) +
        metric('Custos lançados', money(s.manual_costs)) +
        metric('Pousadas a pagar', money(s.lodging_due), 'Pagar em ' + dateLabel(d.event && d.event.inn_payment_date) + '.') +
        metric('Já repassou', money(s.repasse_paid)) +
        metric('Ainda vai sair', money(s.still_to_pay)) +
        metric('Falta vender', money(s.need_to_sell), '', leftKind) +
      '</div>';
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
        rows, 'Nenhuma venda confirmada.') + details;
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
      table(['Parcela', 'Valor', 'Vence', 'Situação', 'Como paga', ''], rows, 'Sem parcelas.') +
      (events ? '<h4>O que aconteceu</h4><ul class="finance-events">' + events + '</ul>' : '') + '</section>';
  }

  function catalogItems() { return state.data.catalog_items || []; }
  function shortItemName(i) {
    var name = String((i && i.name) || (i && i.code) || 'Item').trim();
    var first = name.split(/\s+/).filter(Boolean)[0] || 'Item';
    return first.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '') || first;
  }
  function personSold(p) {
    return p.sold_total == null
      ? num(p.package_sold) + num(p.avulso_sold == null ? p.extra_sold : p.avulso_sold) -
        num(p.discount_allocated) + num(p.order_adjustment_allocated)
      : num(p.sold_total);
  }
  function personRepasse(p) {
    return p.repasse_total == null ? num(p.known_cost) : num(p.repasse_total);
  }
  function personProfit(p) {
    return p.profit == null ? personSold(p) - personRepasse(p) : num(p.profit);
  }
  function personProfitPartial(p) {
    if (p.profit_partial != null) return !!p.profit_partial;
    if (num(p.missing_cost_count) > 0) return true;
    return catalogItems().some(function (i) {
      var c = (p.cells || {})[i.source + ':' + i.entity_id];
      return !!c && c.cost_amount == null;
    });
  }
  function profitCell(p) {
    var profit = personProfit(p);
    return '<td class="finance-profit' + (profit < 0 ? ' is-negative' : '') + '"><strong>' +
      money(profit) + '</strong>' +
      (personProfitPartial(p) ? '<small>Parcial</small>' : '') + '</td>';
  }
  function itemCostLabel(i) {
    if (i.item_key === 'hospedagem') return 'Pela reserva';
    return i.repasse_cost == null ? 'Falta informar' : 'Custo ' + money(i.repasse_cost);
  }
  function renderPackages() {
    var pkgRows = (state.data.packages || []).map(function (p) {
      return '<tr><td class="finance-name">' + esc(p.name) + '<small>Hoje: ' + money(p.base_price) + '</small></td>' +
        '<td>' + num(p.quantity) + '</td><td>' + num(p.orders_count) + '</td><td>' + money(p.sold_amount) + '</td></tr>';
    });
    var itemRows = catalogItems().map(function (i) {
      var includedCost = i.included_cost_total == null ? '—' : money(i.included_cost_total);
      var avulsoCost = i.avulso_cost_total == null ? '—' : money(i.avulso_cost_total);
      var edit = i.item_key === 'hospedagem' ? '<span class="finance-origin-note">Devido da reserva</span>'
        : '<button type="button" class="btn btn--secondary btn--sm" data-finance-item-cost="' +
          esc(i.source + ':' + i.entity_id) + '">Custo</button>';
      return '<tr><td class="finance-name">' + esc(i.name) +
        '<small>' + (i.sale_price == null ? 'Sem avulso' : 'Avulso ' + money(i.sale_price)) +
        (i.is_active ? '' : ' · Desativado') + '</small></td>' +
        '<td>' + num(i.people_count) + '<small>' + num(i.included_count) + ' incluso · ' + num(i.avulso_count) + ' avulso</small></td>' +
        '<td>' + money(i.avulso_sold_amount == null ? i.sold_amount : i.avulso_sold_amount) + '</td>' +
        '<td>' + esc(itemCostLabel(i)) + '</td><td>' + includedCost + '</td><td>' + avulsoCost + '</td>' +
        '<td>' + (i.cost_total == null ? statusDot('Falta custo', 'warn') : money(i.cost_total)) + '</td>' +
        '<td>' + money(i.paid_amount) + '</td>' +
        '<td>' + (i.pending_amount == null ? '—' : money(i.pending_amount)) + '</td>' +
        '<td class="finance-actions">' + edit + '</td></tr>';
    });
    return warnings() + '<h3 class="finance-section-title">Pacotes vendidos</h3>' +
      table(['Pacote', 'Pessoas', 'Pedidos', 'Vendeu'], pkgRows, 'Nenhum pacote vendido.') +
      '<h3 class="finance-section-title">Itens e custo de repasse</h3>' +
      table(['Item', 'Pessoas', 'Vendeu avulso', 'Custo de repasse', 'Custo incluso', 'Custo avulso', 'Custo total', 'Já repassou', 'Falta repassar', ''],
        itemRows, 'Nenhum item no catálogo.');
  }

  function renderPeople() {
    var items = catalogItems();
    var q = state.personSearch.trim().toLowerCase();
    var people = (state.data.people_matrix || []).filter(function (p) {
      return !q || [p.full_name, p.email, p.order_codes, p.package_names].join(' ').toLowerCase().indexOf(q) !== -1;
    });
    var head = '<tr><th>Nome</th>' + items.map(function (i) {
      var lodging = i.item_key === 'hospedagem';
      var cost = lodging ? 'Pela reserva' : itemCostLabel(i);
      var action = lodging ? '' :
        '<button type="button" class="finance-matrix-cost" data-finance-item-cost="' +
        esc(i.source + ':' + i.entity_id) + '">' + esc(cost) + '</button>';
      return '<th class="finance-matrix-item' + (lodging ? ' finance-matrix-lodging' : '') +
        '" title="' + esc(i.name || '') + '"><span>' + esc(shortItemName(i)) + '</span>' +
        '<small>' + (i.sale_price == null ? 'Sem avulso' : 'Avulso ' + money(i.sale_price)) + '</small>' +
        (action || '<small>' + esc(cost) + '</small>') + '</th>';
    }).join('') + '<th>Pacote</th><th>Avulsos</th><th>Repasse</th><th>Lucro</th></tr>';
    var rows = people.map(function (p) {
      var cells = items.map(function (i) {
        var c = (p.cells || {})[i.source + ':' + i.entity_id];
        if (!c) return '<td class="finance-matrix-empty">—</td>';
        var main, sub;
        if (i.item_key === 'hospedagem') {
          var addonSold = num(c.lodging_addon_sold_amount);
          var extra = num(c.lodging_extra_amount);
          var subsidy = num(c.lodging_subsidy_amount);
          var tariff = c.lodging_tariff_amount == null ? c.cost_amount : num(c.lodging_tariff_amount);
          main = c.included && addonSold > 0 ? 'Incluso + avulso ' + money(addonSold)
            : c.included ? 'Incluso'
            : addonSold > 0 ? 'Avulso ' + money(addonSold)
            : extra > 0 ? 'Avulso ' + money(extra)
            : c.manual ? 'Manual' : 'Incluso';
          sub = c.cost_amount == null ? 'Falta custo' : 'Custo ' + money(c.cost_amount);
          if (!c.included && addonSold > 0 && extra > 0) sub += '<small>Extra ' + money(extra) + '</small>';
          if (subsidy > 0 && extra > 0 && tariff != null) {
            sub += '<small>' + money(subsidy) + ' + ' + money(extra) + '</small>';
          }
        } else {
          var avulsoSold = c.avulso_sold_amount == null ? c.sold_amount : c.avulso_sold_amount;
          main = c.manual && !c.included && !c.avulso ? 'Manual' :
            c.included && !c.avulso ? 'Incluso' : 'Avulso ' + money(avulsoSold);
          sub = (c.cost_amount == null ? 'Falta custo' : 'Custo ' + money(c.cost_amount)) +
            (c.included && c.avulso ? ' · incluso + avulso' : '');
        }
        return '<td' + (i.item_key === 'hospedagem' ? ' class="finance-matrix-lodging"' : '') +
          '><strong>' + esc(main) + '</strong><small>' + sub + '</small></td>';
      }).join('');
      var adjustment = (num(p.discount_allocated) || num(p.order_adjustment_allocated))
        ? '<small>' + (num(p.discount_allocated) ? '− ' + money(p.discount_allocated) + ' desconto' : '') +
          (num(p.discount_allocated) && num(p.order_adjustment_allocated) ? ' · ' : '') +
          (num(p.order_adjustment_allocated) ? '+ ' + money(p.order_adjustment_allocated) + ' acréscimo' : '') + '</small>' : '';
      return '<tr><td class="finance-name">' + esc(p.full_name) +
        '<small>' + esc(p.order_codes || '') + (p.has_extra_purchase ? ' · compra extra' : '') + '</small></td>' +
        cells +
        '<td><strong>' + money(p.package_sold) + '</strong><small>' +
        esc(p.package_names || '—') + '</small>' + adjustment + '</td>' +
        '<td>' + money(p.avulso_sold == null ? p.extra_sold : p.avulso_sold) + '</td>' +
        '<td>' + money(personRepasse(p)) + '</td>' +
        profitCell(p) + '</tr>';
    }).join('');
    var allPeople = state.data.people_matrix || [];
    var totalPackage = allPeople.reduce(function (sum, p) { return sum + num(p.package_sold); }, 0);
    var totalAvulso = allPeople.reduce(function (sum, p) {
      return sum + num(p.avulso_sold == null ? p.extra_sold : p.avulso_sold);
    }, 0);
    var totalRepasse = allPeople.reduce(function (sum, p) { return sum + personRepasse(p); }, 0);
    var totalProfit = allPeople.reduce(function (sum, p) { return sum + personProfit(p); }, 0);
    var totalPartial = allPeople.some(personProfitPartial);
    var foot = '<tr class="finance-matrix-total"><td class="finance-name">Total</td>' + items.map(function (i) {
      return '<td' + (i.item_key === 'hospedagem' ? ' class="finance-matrix-lodging"' : '') +
        '><strong>' + num(i.people_count) + (num(i.people_count) === 1 ? ' pessoa' : ' pessoas') +
        '</strong><small>Avulso ' +
        money(i.avulso_sold_amount == null ? i.sold_amount : i.avulso_sold_amount) +
        '</small><small>Custo ' + (i.cost_total == null ? 'falta informar' : money(i.cost_total)) +
        '</small></td>';
    }).join('') + '<td><strong>' + money(totalPackage) + '</strong></td>' +
      '<td><strong>' + money(totalAvulso) + '</strong></td>' +
      '<td><strong>' + money(totalRepasse) + '</strong></td>' +
      '<td class="finance-profit' + (totalProfit < 0 ? ' is-negative' : '') + '"><strong>' +
      money(totalProfit) + '</strong>' + (totalPartial ? '<small>Parcial</small>' : '') + '</td></tr>';
    return warnings() +
      '<div class="finance-tools"><input type="search" id="finance-person-search" class="form-input" placeholder="Buscar pessoa…" value="' +
      esc(state.personSearch) + '" aria-label="Buscar pessoa">' +
      '<button type="button" class="btn btn--secondary" data-finance-refresh>Atualizar</button></div>' +
      (people.length ? '<div class="finance-table-wrap"><table class="finance-table finance-matrix"><thead>' + head +
        '</thead><tbody>' + rows + '</tbody><tfoot>' + foot + '</tfoot></table></div>'
        : '<div class="finance-empty">Ninguém nesta busca.</div>');
  }

  function obligationLabel(o) {
    var pending = o.pending == null ? 'falta custo' : 'falta ' + money(o.pending);
    return o.label + ' · ' + pending;
  }
  function renderRepasses() {
    var obligations = state.data.obligations || [];
    var balanceRows = obligations.map(function (o) {
      var status = o.pending == null ? statusDot('Falta custo', 'warn')
        : num(o.pending) <= 0 ? statusDot('Quitado', 'ok')
        : num(o.paid) > 0 ? statusDot('Pagou uma parte', 'warn') : statusDot('Não pagou', 'bad');
      return '<tr><td class="finance-name">' + esc(o.label) +
        '<small>' + esc(o.supplier_name || 'Quem recebe ainda não informado') + '</small></td>' +
        '<td>' + (o.total == null ? 'Falta custo' : money(o.total)) + '</td>' +
        '<td>' + money(o.paid) + '</td><td>' + (o.pending == null ? '—' : money(o.pending)) + '</td>' +
        '<td>' + status + '</td>' +
        '<td class="finance-actions"><button type="button" class="btn btn--secondary btn--sm" data-finance-new-repasse="' +
        esc(o.key) + '">Registrar pagamento</button></td></tr>';
    });
    var historyRows = (state.data.repasses || []).map(function (r) {
      var ob = obligations.filter(function (o) { return o.key === r.obligation_key; })[0];
      return '<tr><td class="finance-name">' + esc(r.supplier_name) +
        '<small>' + esc(ob ? ob.label : (r.description || r.obligation_key || '')) + '</small></td>' +
        '<td>' + money(r.amount) + '</td><td>' + dateLabel(r.paid_date) + '</td>' +
        '<td>' + esc(methodLabel(r.payment_method)) + '<small>' + esc(r.notes || '') + '</small></td>' +
        '<td class="finance-actions"><button type="button" class="btn btn--secondary btn--sm" data-finance-edit-repasse="' + esc(r.id) + '">Editar</button>' +
        '<button type="button" class="btn btn--secondary btn--sm" data-finance-delete-repasse="' + esc(r.id) + '">Excluir</button></td></tr>';
    });
    return '<div class="finance-tools finance-tools--end"><button type="button" class="btn btn--primary" data-finance-new-repasse="">Novo repasse</button></div>' +
      '<h3 class="finance-section-title">Quanto falta pagar</h3>' +
      table(['O que é', 'Total devido', 'Já pagou', 'Falta', 'Situação', ''], balanceRows,
        'Nada devido.') +
      '<h3 class="finance-section-title">Pagamentos registrados</h3>' +
      table(['Quem recebeu', 'Pagou', 'Dia', 'Como/detalhe', ''], historyRows,
        'Nenhum repasse registrado.');
  }

  function renderLodging() {
    var byInn = (state.data.lodging_by_inn || []).map(function (r) {
      return '<tr><td class="finance-name">' + esc(r.inn_name) + '<small>' + num(r.reservations_count) + ' reserva(s)</small></td>' +
        '<td>' + money(r.extra_paid_by_customer) + '</td><td>' + money(r.internal_credit) + '</td>' +
        '<td>' + (r.amount_due_to_inn == null ? 'Falta valor' : money(r.amount_due_to_inn)) + '</td>' +
         '<td>' + (r.lodging_margin == null ? '—' : money(r.lodging_margin)) + '</td>' +
        '<td>' + money(r.paid_amount) + '</td><td>' + money(r.pending_amount) + '</td>' +
        '<td class="finance-actions"><button type="button" class="btn btn--secondary btn--sm" data-finance-new-repasse="' + esc(r.obligation_key) + '">Registrar pagamento</button></td></tr>';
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
      '<h3 class="finance-section-title">Quanto cada pousada recebe · pagar em ' + dateLabel(state.data.event && state.data.event.inn_payment_date) + '</h3>' +
      table(['Pousada', 'Cliente pagou a mais', 'Parte interna', 'Pagar à pousada', 'Sobra da hospedagem', 'Já pagou', 'Falta', ''],
        byInn, 'Nenhuma hospedagem vendida.') +
      '<h3 class="finance-section-title">Reserva por reserva</h3>' +
      table(['Pousada e quarto', 'Comprador', 'Tipo', 'Cliente pagou a mais', 'Parte interna', 'Pagar à pousada'],
        rows, 'Nenhuma reserva.');
  }

  function renderThirdParties() {
    var rows = (state.data.third_parties || []).map(function (r) {
      return '<tr><td class="finance-name">' + esc(SERVICE_LABELS[r.service_key] || r.service_key) + '</td>' +
        '<td>' + num(r.people_count) + '</td><td>' + money(r.cost_total) + '</td>' +
        '<td>' + money(r.cost_paid) + '</td><td>' + money(r.cost_pending) + '</td>' +
         '<td>' + (r.cost_per_person == null ? '—' : money(r.cost_per_person)) + '</td>' +
        '<td class="finance-actions"><button type="button" class="btn btn--primary btn--sm" data-finance-new-repasse="service:' + esc(r.service_key) + '">Registrar repasse</button></td></tr>';
    });
    return table(['Serviço', 'Pessoas', 'Custo total', 'Já pagou', 'Falta pagar', 'Custo por pessoa', ''],
        rows, 'Nenhum serviço.') +
      '<div class="finance-tools finance-tools--end"><button type="button" class="btn btn--primary" data-finance-new-cost>Novo custo</button></div>';
  }

  function renderCosts() {
    var rows = (state.data.costs || []).map(function (c) {
      var paid = num(c.pending_amount) <= 0 && num(c.paid_amount) > 0; var partial = num(c.paid_amount) > 0 && num(c.pending_amount) > 0;
      return '<tr><td class="finance-name">' + esc(c.description) +
        '<small>' + esc(SERVICE_LABELS[c.category] || c.category || 'Outro') +
        (c.supplier_name ? ' · ' + esc(c.supplier_name) : '') + '</small></td>' +
        '<td>' + money(c.amount) + '</td>' +
         '<td>' + statusDot(paid ? 'Já pagou' : partial ? 'Pagou uma parte' : 'Ainda vai pagar', paid ? 'ok' : 'warn') +
        '<small>Pagou ' + money(c.paid_amount) + ' · falta ' + money(c.pending_amount) + '</small></td>' +
        '<td>' + dateLabel(c.due_date) + '</td>' +
         '<td class="finance-actions"><button type="button" class="btn btn--secondary btn--sm" data-finance-new-repasse="cost:' + esc(c.id) + '">Registrar pagamento</button>' +
        '<button type="button" class="btn btn--secondary btn--sm" data-finance-edit-cost="' + esc(c.id) + '">Editar</button>' +
        '<button type="button" class="btn btn--secondary btn--sm" data-finance-delete-cost="' + esc(c.id) + '">Excluir</button></td></tr>';
    });
    return '<div class="finance-tools finance-tools--end">' +
      '<button type="button" class="btn btn--primary" data-finance-new-cost>Novo custo</button></div>' +
      table(['Custo', 'Valor', 'Situação', 'Vence', ''], rows,
        'Nenhum custo lançado.');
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
        '<div><span>Falta vender</span><strong>' + money(need) + '</strong></div>' +
        '<div class="finance-projection-controls">' +
          '<span class="form-label">Se vender mais deste pacote</span><div id="finance-projection-package"></div>' +
          '<label class="form-label" for="finance-projection-qty">Quantas pessoas?</label>' +
          '<input type="number" id="finance-projection-qty" class="form-input" min="0" step="1" value="' + qty + '">' +
          '<div class="finance-projection-result"><span>Entra ' + money(enters) + '</span>' +
          '<strong>' + (after < 0 ? 'Ainda falta ' + money(Math.abs(after)) : 'Sobra ' + money(after)) + '</strong></div>' +
        '</div></div>' +
      '<h3 class="finance-section-title">Quantos pacotes fecham a conta?</h3>' +
      table(['Pacote', 'Pessoas', 'Entra'], rows, 'Sem pacotes.');
  }

  function renderReports() {
    var reports = [
      ['resumo', 'Resumo'], ['recebimentos', 'Recebimentos'], ['pessoa', 'Por pessoa'],
      ['pacotes', 'Pacotes e itens'], ['repasses', 'Repasses'], ['hospedagem', 'Hospedagem'],
      ['terceiros', 'Terceiros'], ['custos', 'Custos']
    ];
    return '<div class="finance-reports">' + reports.map(function (r) {
      return '<div class="finance-report"><div><strong>' + esc(r[1]) + '</strong></div>' +
        '<button type="button" class="btn btn--primary" data-finance-excel="' + r[0] + '">Excel</button></div>';
    }).join('') + '</div>';
  }

  function render() {
    var host = $('finance-content');
    if (!host) return;
    if (state.loading) { host.innerHTML = '<div class="finance-empty">Carregando…</div>'; return; }
    if (!state.data) { host.innerHTML = '<div class="finance-empty">Financeiro</div>'; return; }
    var views = {
      resumo: renderSummary, recebimentos: renderReceivables, pessoa: renderPeople, pacotes: renderPackages,
      hospedagem: renderLodging, terceiros: renderThirdParties, repasses: renderRepasses, custos: renderCosts,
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
    var personSearch = $('finance-person-search');
    if (personSearch) personSearch.addEventListener('input', function () {
      state.personSearch = personSearch.value;
      var pos = personSearch.selectionStart;
      render();
      var next = $('finance-person-search');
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
    var activeBtn = document.querySelector('.finance-subtab-btn.active');
    if (activeBtn && activeBtn.parentElement) {
      var bar = activeBtn.parentElement;
      var btnRect = activeBtn.getBoundingClientRect();
      var barRect = bar.getBoundingClientRect();
      if (btnRect.left < barRect.left + 16) {
        bar.scrollTo({ left: Math.max(0, bar.scrollLeft + btnRect.left - barRect.left - 16), behavior: 'auto' });
      } else if (btnRect.right > barRect.right - 16) {
        bar.scrollTo({ left: bar.scrollLeft + btnRect.right - barRect.right + 16, behavior: 'auto' });
      }
    }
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


  function findCatalogItem(key) {
    return catalogItems().filter(function (i) { return i.source + ':' + i.entity_id === key; })[0];
  }
  function openItemCost(key) {
    var item = findCatalogItem(key);
    if (!item) return;
    state.editingItem = item;
    $('finance-item-cost-who').textContent = item.name + ' · ' + num(item.people_count) + ' pessoa(s) com este item';
    $('finance-item-cost-amount').value = item.repasse_cost == null ? '' : item.repasse_cost;
    $('finance-item-cost-supplier').value = item.cost_supplier_name || '';
    $('finance-item-cost-notes').value = item.cost_notes || '';
    $('finance-item-cost-modal').hidden = false;
    document.body.style.overflow = 'hidden';
    $('finance-item-cost-amount').focus();
  }
  function closeItemCost() {
    $('finance-item-cost-modal').hidden = true;
    document.body.style.overflow = '';
    state.editingItem = null;
  }
  async function saveItemCost(event) {
    event.preventDefault();
    if (!state.editingItem) return;
    var btn = $('finance-item-cost-save');
    btn.disabled = true;
    try {
      var raw = $('finance-item-cost-amount').value;
      await rpc('bdc2027_admin_finance_item_cost_save', {
        p_source: state.editingItem.source,
        p_entity_id: state.editingItem.entity_id,
        p_repasse_cost: raw === '' ? null : Number(raw),
        p_supplier_name: $('finance-item-cost-supplier').value,
        p_notes: $('finance-item-cost-notes').value
      });
      closeItemCost();
      await load();
    } catch (e) {
      feedback((e && e.message) || 'Não foi possível salvar o custo do item.', true);
    } finally { btn.disabled = false; }
  }

  function repasseObligations() {
    var list = (state.data.obligations || []).slice();
    ['onibus_rj','onibus_sp','flexboat','refeicao','escuna','water_bike'].forEach(function (key) {
      if (!list.some(function (o) { return o.key === 'service:' + key; })) {
        list.push({ key: 'service:' + key, label: SERVICE_LABELS[key], kind: 'service',
          category: key, service_key: key, supplier_name: '', total: null, paid: 0, pending: null });
      }
    });
    list.push({ key: 'outro:comercio', label: 'Outro comércio ou serviço', kind: 'other',
      category: 'outro', service_key: null, supplier_name: '', total: null, paid: 0, pending: null });
    return list;
  }
  function selectedObligation() {
    return repasseObligations().filter(function (o) { return o.key === state.repasseObligation; })[0] ||
      repasseObligations()[0];
  }
  function mountRepasseSelects() {
    var options = repasseObligations().map(function (o) {
      return { value: o.key, label: obligationLabel(o) };
    });
    mountSelect($('finance-repasse-obligation'), options, state.repasseObligation, function (v) {
      state.repasseObligation = v;
      var ob = selectedObligation();
      if (ob && ob.supplier_name && !$('finance-repasse-supplier').value) {
        $('finance-repasse-supplier').value = ob.supplier_name;
      }
      mountRepasseSelects();
    }, 'O que está pagando');
    var ob = selectedObligation();
    $('finance-repasse-balance').textContent = !ob ? '' :
      ob.total == null ? 'Total sem custo.' :
      'Total ' + money(ob.total) + ' · já pagou ' + money(ob.paid) + ' · falta ' + money(ob.pending) + '.';
    mountSelect($('finance-repasse-method'), [
      { value: 'pix', label: 'Pix' }, { value: 'transfer', label: 'Transferência' },
      { value: 'cash', label: 'Dinheiro' }, { value: 'card', label: 'Cartão' },
      { value: 'other', label: 'Outro' }
    ], state.repasseMethod, function (v) { state.repasseMethod = v; mountRepasseSelects(); }, 'Como pagou');
  }
  function openRepasse(obligationKey, repasse) {
    state.editingRepasseId = repasse ? repasse.id : null;
    var options = repasseObligations();
    state.repasseObligation = repasse ? repasse.obligation_key :
      (obligationKey || (options[0] && options[0].key) || 'outro:comercio');
    if (!options.some(function (o) { return o.key === state.repasseObligation; })) {
      state.repasseObligation = options[0] ? options[0].key : 'outro:comercio';
    }
    state.repasseMethod = repasse && repasse.payment_method ? repasse.payment_method : 'pix';
    var ob = selectedObligation();
    $('finance-repasse-title').textContent = repasse ? 'Editar repasse' : 'Registrar repasse';
    $('finance-repasse-supplier').value = repasse ? repasse.supplier_name :
      (ob && ob.supplier_name ? ob.supplier_name : '');
    $('finance-repasse-amount').value = repasse ? repasse.amount :
      (ob && ob.pending != null && num(ob.pending) > 0 ? ob.pending : '');
    $('finance-repasse-date').value = repasse && repasse.paid_date ?
      String(repasse.paid_date).slice(0, 10) : new Date().toISOString().slice(0, 10);
    $('finance-repasse-notes').value = repasse && repasse.notes ? repasse.notes : '';
    mountRepasseSelects();
    $('finance-repasse-modal').hidden = false;
    document.body.style.overflow = 'hidden';
    $('finance-repasse-supplier').focus();
  }
  function closeRepasse() {
    $('finance-repasse-modal').hidden = true;
    document.body.style.overflow = '';
    state.editingRepasseId = null;
  }
  async function saveRepasse(event) {
    event.preventDefault();
    var ob = selectedObligation();
    if (!ob) return;
    var btn = $('finance-repasse-save');
    btn.disabled = true;
    try {
      await rpc('bdc2027_admin_finance_repasse_save', {
        p_id: state.editingRepasseId,
        p_obligation_key: ob.key,
        p_category: ob.category || 'outro',
        p_service_key: ob.service_key || null,
        p_item_source: ob.item_source || null,
        p_item_entity_id: ob.item_entity_id || null,
        p_finance_cost_id: ob.finance_cost_id || null,
        p_description: ob.label,
        p_supplier_name: $('finance-repasse-supplier').value,
        p_amount: Number($('finance-repasse-amount').value),
        p_paid_date: $('finance-repasse-date').value || null,
        p_payment_method: state.repasseMethod,
        p_notes: $('finance-repasse-notes').value
      });
      closeRepasse();
      await load();
    } catch (e) {
      feedback((e && e.message) || 'Não foi possível salvar o repasse.', true);
    } finally { btn.disabled = false; }
  }
  async function deleteRepasse(id) {
    var repasse = (state.data.repasses || []).filter(function (r) { return String(r.id) === String(id); })[0];
    var ok = global.AdminNav && global.AdminNav.confirmAction
      ? await global.AdminNav.confirmAction({
          title: 'Tem certeza?',
          description: 'Excluir o repasse de ' + money(repasse && repasse.amount) +
            ' para ' + (repasse ? repasse.supplier_name : '') + '?',
          confirmLabel: 'Sim, excluir'
        }) : false;
    if (!ok) return;
    try {
      await rpc('bdc2027_admin_finance_repasse_delete', { p_id: id });
      await load();
    } catch (e) {
      feedback((e && e.message) || 'Não foi possível excluir o repasse.', true);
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
      if (detail) detail.scrollIntoView({ behavior: 'auto', block: 'start' });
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
    if (kind === 'pessoa') {
      var items = catalogItems();
      return {
        sheet: 'Por pessoa',
        columns: [{ key: 'name', label: 'Nome' }]
          .concat(items.map(function (i) { return { key: i.source + ':' + i.entity_id, label: shortItemName(i) }; }))
          .concat([{ key: 'package', label: 'Pacote' },
            { key: 'avulso_sold', label: 'Avulsos' }, { key: 'discount', label: 'Desconto' },
            { key: 'adjustment', label: 'Acréscimo' },
            { key: 'cost', label: 'Repasse' }, { key: 'profit', label: 'Lucro' }]),
        rows: (d.people_matrix || []).map(function (person) {
          var row = { name: person.full_name,
            package: (person.package_names || '') + ' · ' + money(person.package_sold),
            avulso_sold: money(person.avulso_sold == null ? person.extra_sold : person.avulso_sold),
            discount: money(person.discount_allocated), adjustment: money(person.order_adjustment_allocated),
            cost: money(personRepasse(person)),
            profit: money(personProfit(person)) + (personProfitPartial(person) ? ' · parcial' : '') };
          items.forEach(function (i) {
            var c = (person.cells || {})[i.source + ':' + i.entity_id];
            if (!c) { row[i.source + ':' + i.entity_id] = ''; return; }
            var label;
            if (i.item_key === 'hospedagem') {
              label = c.included ? 'Incluso'
                : num(c.lodging_addon_sold_amount) > 0 ? 'Avulso ' + money(c.lodging_addon_sold_amount)
                : 'Avulso ' + money(c.lodging_extra_amount);
              if (num(c.lodging_extra_amount) > 0) label += ' · extra ' + money(c.lodging_extra_amount);
              if (num(c.lodging_subsidy_amount) > 0 && num(c.lodging_extra_amount) > 0) {
                label += ' · ' + money(c.lodging_subsidy_amount) + ' + ' + money(c.lodging_extra_amount);
              }
            } else {
              label = c.included && !c.avulso ? 'Incluso'
                : 'Avulso ' + money(c.avulso_sold_amount == null ? c.sold_amount : c.avulso_sold_amount);
            }
            row[i.source + ':' + i.entity_id] = label +
              (c.cost_amount == null ? '' : ' · custo ' + money(c.cost_amount));
          });
          return row;
        }).concat([{
          name: 'Total',
          package: money((d.people_matrix || []).reduce(function (sum, p) { return sum + num(p.package_sold); }, 0)),
          avulso_sold: money((d.people_matrix || []).reduce(function (sum, p) {
            return sum + num(p.avulso_sold == null ? p.extra_sold : p.avulso_sold); }, 0)),
          discount: money((d.people_matrix || []).reduce(function (sum, p) { return sum + num(p.discount_allocated); }, 0)),
          adjustment: money((d.people_matrix || []).reduce(function (sum, p) { return sum + num(p.order_adjustment_allocated); }, 0)),
          cost: money((d.people_matrix || []).reduce(function (sum, p) { return sum + personRepasse(p); }, 0)),
          profit: money((d.people_matrix || []).reduce(function (sum, p) { return sum + personProfit(p); }, 0)) +
            ((d.people_matrix || []).some(personProfitPartial) ? ' · parcial' : '')
        }])
      };
    }
    if (kind === 'repasses') return {
      sheet: 'Repasses',
      columns: [{ key: 'supplier', label: 'Quem recebeu' }, { key: 'what', label: 'O que pagou' },
        { key: 'amount', label: 'Pagou' }, { key: 'date', label: 'Dia' },
        { key: 'method', label: 'Como pagou' }, { key: 'notes', label: 'Detalhe' }],
      rows: (d.repasses || []).map(function (r) {
        var ob = (d.obligations || []).filter(function (o) { return o.key === r.obligation_key; })[0];
        return { supplier: r.supplier_name, what: ob ? ob.label : (r.description || ''),
          amount: money(r.amount), date: dateLabel(r.paid_date),
          method: methodLabel(r.payment_method), notes: r.notes || '' };
      })
    };
    if (kind === 'pacotes') return {
      sheet: 'Pacotes e itens',
      columns: [{ key: 'name', label: 'Nome' }, { key: 'quantity', label: 'Pessoas/quantidade' },
        { key: 'orders', label: 'Pedidos' }, { key: 'sold', label: 'Vendeu' },
        { key: 'repasse_cost', label: 'Custo repasse/pessoa' },
        { key: 'included_cost', label: 'Custo incluso' }, { key: 'avulso_cost', label: 'Custo avulso' },
        { key: 'cost_total', label: 'Custo total' },
        { key: 'paid', label: 'Já repassou' }, { key: 'pending', label: 'Falta repassar' }],
      rows: (d.packages || []).map(function (p) {
        return { name: p.name, quantity: p.quantity, orders: p.orders_count, sold: money(p.sold_amount) };
      }).concat(catalogItems().map(function (i) {
        return { name: i.name, quantity: i.people_count, orders: '',
          sold: money(i.avulso_sold_amount == null ? i.sold_amount : i.avulso_sold_amount),
          repasse_cost: i.repasse_cost == null ? 'Falta informar' : money(i.repasse_cost),
          included_cost: i.included_cost_total == null ? '' : money(i.included_cost_total),
          avulso_cost: i.avulso_cost_total == null ? '' : money(i.avulso_cost_total),
          cost_total: i.cost_total == null ? '' : money(i.cost_total),
          paid: money(i.paid_amount), pending: i.pending_amount == null ? '' : money(i.pending_amount) };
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
    document.querySelectorAll('.finance-subtab-btn').forEach(function (b, i, all) {
      b.addEventListener('click', function () { setView(b.dataset.financeView); });
      b.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        var next = all[(i + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length];
        next.focus(); setView(next.dataset.financeView);
      });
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
      var itemCost = e.target.closest('[data-finance-item-cost]');
      var newRepasse = e.target.closest('[data-finance-new-repasse]');
      var editRepasse = e.target.closest('[data-finance-edit-repasse]');
      var deleteRepasseBtn = e.target.closest('[data-finance-delete-repasse]');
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
      if (itemCost) openItemCost(itemCost.dataset.financeItemCost);
      if (newRepasse) openRepasse(newRepasse.dataset.financeNewRepasse, null);
      if (editRepasse) {
        var repasse = (state.data.repasses || []).filter(function (r) {
          return String(r.id) === editRepasse.dataset.financeEditRepasse;
        })[0];
        if (repasse) openRepasse(repasse.obligation_key, repasse);
      }
      if (deleteRepasseBtn) deleteRepasse(deleteRepasseBtn.dataset.financeDeleteRepasse);
      if (e.target.closest('[data-finance-refresh]')) load();
      if (e.target.closest('[data-finance-close-details]')) {
        state.details = null; state.detailsOrderId = null; render();
      }
    });
    $('finance-cost-form').addEventListener('submit', saveCost);
    $('finance-cost-cancel').addEventListener('click', closeCost);
    $('finance-cost-modal').addEventListener('click', function (e) { if (e.target === this) closeCost(); });
    $('finance-item-cost-form').addEventListener('submit', saveItemCost);
    $('finance-item-cost-cancel').addEventListener('click', closeItemCost);
    $('finance-item-cost-modal').addEventListener('click', function (e) { if (e.target === this) closeItemCost(); });
    $('finance-repasse-form').addEventListener('submit', saveRepasse);
    $('finance-repasse-cancel').addEventListener('click', closeRepasse);
    $('finance-repasse-modal').addEventListener('click', function (e) { if (e.target === this) closeRepasse(); });
    $('finance-adjust-form').addEventListener('submit', saveAdjust);
    $('finance-adjust-cancel').addEventListener('click', closeAdjust);
    $('finance-adjust-modal').addEventListener('click', function (e) { if (e.target === this) closeAdjust(); });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (!$('finance-cost-modal').hidden) closeCost();
      if (!$('finance-item-cost-modal').hidden) closeItemCost();
      if (!$('finance-repasse-modal').hidden) closeRepasse();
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
