/* Equipe DJ/Prof/Staff — custo por profissional (18/12/2026).
   Colunas dinâmicas por grupo; célula salva via values_save e o
   backend sincroniza Aulas (prof) e Bailes (dj+staff) em Repasses. */
(function (global) {
  'use strict';

  var KINDS = {
    prof: { title: 'Professores', one: 'professor', novo: 'Novo professor', total: 'Total Prof' },
    dj: { title: 'DJs', one: 'DJ', novo: 'Novo DJ', total: 'Total DJs' },
    staff: { title: 'Staff', one: 'staff', novo: 'Novo staff', total: 'Total Staff' }
  };
  var state = {
    data: null, loading: false, loaded: false,
    view: 'acesso', kind: 'prof', access: null, saving: {}
  };

  function $(id) { return document.getElementById(id); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function money(v) {
    return num(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }
  function plain(v) {
    return num(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function parseAmount(raw) {
    var s = String(raw == null ? '' : raw).trim().replace(/^R\$\s*/i, '').replace(/\s/g, '');
    if (!s) return null;
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    var n = Number(s);
    return isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
  }
  function client() {
    return global.AdminAuth && global.AdminAuth.getClient && global.AdminAuth.getClient();
  }
  async function rpc(name, params) {
    var sb = client();
    if (!sb) throw new Error('Entre novamente para continuar.');
    var result = await sb.rpc(name, params || {});
    if (result.error) throw new Error(result.error.message || 'Não foi possível salvar.');
    return result.data;
  }

  /* Permissão: equipe OU financeiro (backend manda). Granularidade
     edit/delete só desliga a tela se vier explícita no acesso. */
  function modules() {
    var a = state.access || (global.AdminAuth && global.AdminAuth.adminAccess) || null;
    if (!a) return null;
    if (a.is_admin) return ['equipe', 'financeiro'];
    return Array.isArray(a.modules) ? a.modules : [];
  }
  function canView() {
    var m = modules();
    return !m || m.indexOf('equipe') >= 0 || m.indexOf('financeiro') >= 0;
  }
  function canAcesso() {
    var m = modules();
    return !m || m.indexOf('equipe') >= 0;
  }
  function permExplicit(action) {
    var a = state.access || (global.AdminAuth && global.AdminAuth.adminAccess) || null;
    if (!a || a.is_admin || !a.permissions) return null;
    var p = a.permissions;
    var vals = [];
    ['equipe', 'financeiro'].forEach(function (mod) {
      var entry = Array.isArray(p) ? null : p[mod];
      if (entry && typeof entry === 'object' && action in entry) vals.push(!!entry[action]);
      if (Array.isArray(p)) {
        if (p.indexOf(mod + ':' + action) >= 0 || p.indexOf(mod + '.' + action) >= 0) vals.push(true);
      }
    });
    if (!vals.length) return null;
    return vals.indexOf(true) >= 0;
  }
  function canEdit() { return canView() && permExplicit('edit') !== false; }
  function canDelete() { return canView() && permExplicit('delete') !== false; }

  function kindData(kind) {
    var k = state.data && state.data.kinds && state.data.kinds[kind];
    return {
      columns: (k && k.columns) || [],
      professionals: (k && k.professionals) || [],
      total: num(k && k.total)
    };
  }
  function repasseTotal(key) {
    var r = state.data && state.data.repasse_current && state.data.repasse_current[key];
    if (r && r.team_total != null) return num(r.team_total);
    if (key === 'aulas') return kindData('prof').total;
    return kindData('dj').total + kindData('staff').total;
  }
  function isArchived(p) { return !p.is_active || !!p.archived_at; }

  function feedback(message, error) {
    ['team-cost-feedback-djprof', 'team-cost-feedback-staff'].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.hidden = !message;
      el.textContent = message || '';
      el.classList.toggle('is-error', !!error);
    });
  }

  function summaryHtml(kind) {
    return '<div class="team-cost-summary" aria-label="Totais">' +
      '<div><span>' + esc(KINDS[kind].total) + '</span>' +
        '<strong data-team-cost-kind-total>' + money(kindData(kind).total) + '</strong></div>' +
      '<div><span>Aulas</span><strong data-team-cost-aulas>' + money(repasseTotal('aulas')) + '</strong></div>' +
      '<div><span>Bailes</span><strong data-team-cost-bailes>' + money(repasseTotal('festas')) + '</strong></div>' +
    '</div>';
  }

  function tableHtml(kind) {
    var d = kindData(kind);
    var editable = canEdit();
    var head = '<th scope="col">Nome</th>' + d.columns.map(function (c) {
      return '<th scope="col"><button type="button" class="team-cost-col-btn" ' +
        'data-team-cost-column="' + esc(c.id) + '" aria-label="Editar coluna ' + esc(c.label) + '">' +
        '<span>' + esc(c.label) + '</span><small>padrão ' + money(c.default_amount) + '</small></button></th>';
    }).join('') + '<th scope="col" class="team-cost-total-col">Total</th><th scope="col"><span class="team-cost-sr">Ações</span></th>';

    var rows = d.professionals.map(function (p) {
      var archived = isArchived(p);
      var cells = d.columns.map(function (c) {
        var v = p.values && p.values[c.id] != null ? num(p.values[c.id]) : 0;
        return '<td><input class="team-cost-cell" type="text" inputmode="decimal" autocomplete="off" ' +
          'value="' + plain(v) + '" data-team-cost-cell data-professional="' + esc(p.id) + '" ' +
          'data-column="' + esc(c.id) + '" data-saved="' + v + '" ' +
          'aria-label="' + esc(c.label) + ' de ' + esc(p.name) + ' (R$)"' +
          (editable && !archived ? '' : ' disabled') + '></td>';
      }).join('');
      var actions = '';
      if (editable) {
        actions += '<button type="button" class="btn btn--secondary btn--sm" data-team-cost-edit="' +
          esc(p.id) + '">Editar</button>';
      }
      if (archived && editable) {
        actions += '<button type="button" class="btn btn--secondary btn--sm" data-team-cost-reactivate="' +
          esc(p.id) + '">Reativar</button>';
      }
      if (canDelete()) {
        actions += '<button type="button" class="btn btn--secondary btn--sm" data-team-cost-delete="' +
          esc(p.id) + '">' + (num(p.paid) > 0 && !archived ? 'Arquivar' : 'Excluir') + '</button>';
      }
      return '<tr' + (archived ? ' class="is-archived"' : '') + ' data-team-cost-row="' + esc(p.id) + '">' +
        '<td class="team-cost-name"><strong>' + esc(p.name) + '</strong>' +
        (archived ? '<small>Arquivado</small>' : '') + '</td>' + cells +
        '<td class="team-cost-total" data-team-cost-row-total>' + money(p.total) + '</td>' +
        '<td><div class="team-cost-actions">' + actions + '</div></td></tr>';
    }).join('');

    if (!d.professionals.length) {
      rows = '<tr><td class="team-cost-empty" colspan="' + (d.columns.length + 3) + '"><span>' +
        (kind === 'staff' ? 'Nenhum staff ainda.' :
          kind === 'dj' ? 'Nenhum DJ ainda.' : 'Nenhum professor ainda.') + '</span></td></tr>';
    }

    var footCells = d.columns.map(function (c) {
      var sum = d.professionals.filter(function (p) { return !isArchived(p); })
        .reduce(function (acc, p) { return acc + num(p.values && p.values[c.id]); }, 0);
      return '<td data-team-cost-col-total="' + esc(c.id) + '">' + money(sum) + '</td>';
    }).join('');
    var foot = '<tr class="team-cost-foot"><td>Total</td>' + footCells +
      '<td class="team-cost-total" data-team-cost-grand-total>' + money(d.total) + '</td><td></td></tr>';

    return '<div class="team-cost-table-wrap"><table class="team-cost-table">' +
      '<thead><tr>' + head + '</tr></thead><tbody>' + rows + '</tbody>' +
      '<tfoot>' + foot + '</tfoot></table></div>';
  }

  function kindSelectorHtml() {
    return '<div class="team-cost-kind" role="tablist" aria-label="Professores ou DJs">' +
      ['prof', 'dj'].map(function (k) {
        var active = state.kind === k;
        return '<button type="button" role="tab" aria-selected="' + active + '" ' +
          'class="team-cost-kind-btn' + (active ? ' active' : '') + '" data-team-cost-kind="' + k + '">' +
          (k === 'prof' ? 'Prof' : 'DJs') + '</button>';
      }).join('') + '</div>';
  }

  function render() {
    var djprof = $('team-cost-djprof');
    var staff = $('team-cost-staff');
    if (!djprof || !staff) return;
    if (!state.data) {
      var msg = state.loading ? 'Carregando…' : 'Abra DJ e Prof ou Staff para carregar.';
      djprof.innerHTML = kindSelectorHtml() + '<div class="finance-empty">' + msg + '</div>';
      staff.innerHTML = '<div class="finance-empty">' + msg + '</div>';
      bindKindSelector(djprof);
      return;
    }
    var kind = state.kind === 'staff' ? 'prof' : state.kind;
    djprof.innerHTML = kindSelectorHtml() + toolbarHtml(kind) + summaryHtml(kind) + tableHtml(kind);
    staff.innerHTML = toolbarHtml('staff') + summaryHtml('staff') + tableHtml('staff');
    bindKindSelector(djprof);
    bindTable(djprof, kind);
    bindTable(staff, 'staff');
  }

  function toolbarHtml(kind) {
    if (!canEdit()) return '';
    return '<div class="team-cost-toolbar">' +
      '<button type="button" class="btn btn--primary" data-team-cost-new="' + kind + '">' +
        esc(KINDS[kind].novo) + '</button>' +
      '<button type="button" class="btn btn--secondary" data-team-cost-new-column="' + kind + '">Nova coluna</button>' +
      '<button type="button" class="btn btn--secondary team-cost-refresh" data-team-cost-refresh>Atualizar</button>' +
    '</div>';
  }

  function bindKindSelector(host) {
    host.querySelectorAll('[data-team-cost-kind]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.kind = btn.dataset.teamCostKind;
        render();
      });
    });
  }

  function findProfessional(kind, id) {
    return kindData(kind).professionals.filter(function (p) { return p.id === id; })[0];
  }
  function findColumn(kind, id) {
    return kindData(kind).columns.filter(function (c) { return c.id === id; })[0];
  }

  function bindTable(host, kind) {
    host.querySelectorAll('[data-team-cost-new]').forEach(function (btn) {
      btn.addEventListener('click', function () { openProfessionalModal(kind, null); });
    });
    host.querySelectorAll('[data-team-cost-new-column]').forEach(function (btn) {
      btn.addEventListener('click', function () { openColumnModal(kind, null); });
    });
    host.querySelectorAll('[data-team-cost-refresh]').forEach(function (btn) {
      btn.addEventListener('click', function () { load(true); });
    });
    host.querySelectorAll('[data-team-cost-column]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openColumnModal(kind, findColumn(kind, btn.dataset.teamCostColumn));
      });
    });
    host.querySelectorAll('[data-team-cost-edit]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openProfessionalModal(kind, findProfessional(kind, btn.dataset.teamCostEdit));
      });
    });
    host.querySelectorAll('[data-team-cost-delete]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        deleteProfessional(kind, findProfessional(kind, btn.dataset.teamCostDelete), btn);
      });
    });
    host.querySelectorAll('[data-team-cost-reactivate]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        reactivateProfessional(kind, findProfessional(kind, btn.dataset.teamCostReactivate), btn);
      });
    });
    host.querySelectorAll('[data-team-cost-cell]').forEach(function (input) {
      input.addEventListener('focus', function () { input.select(); });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
        if (e.key === 'Escape') {
          input.value = plain(num(input.dataset.saved));
          input.blur();
        }
      });
      input.addEventListener('change', function () { saveCell(kind, input); });
    });
  }

  /* Totais sem remontar a tabela: foco e rolagem ficam onde estão. */
  function refreshTotals(kind) {
    var host = kind === 'staff' ? $('team-cost-staff') : $('team-cost-djprof');
    if (!host) return;
    var d = kindData(kind);
    d.professionals.forEach(function (p) {
      var row = host.querySelector('[data-team-cost-row="' + p.id + '"]');
      if (!row) return;
      var total = row.querySelector('[data-team-cost-row-total]');
      if (total) total.textContent = money(p.total);
    });
    d.columns.forEach(function (c) {
      var cell = host.querySelector('[data-team-cost-col-total="' + c.id + '"]');
      if (!cell) return;
      var sum = d.professionals.filter(function (p) { return !isArchived(p); })
        .reduce(function (acc, p) { return acc + num(p.values && p.values[c.id]); }, 0);
      cell.textContent = money(sum);
    });
    var grand = host.querySelector('[data-team-cost-grand-total]');
    if (grand) grand.textContent = money(d.total);
    document.querySelectorAll('[data-team-cost-aulas]').forEach(function (el) {
      el.textContent = money(repasseTotal('aulas'));
    });
    document.querySelectorAll('[data-team-cost-bailes]').forEach(function (el) {
      el.textContent = money(repasseTotal('festas'));
    });
    var kindTotal = host.querySelector('[data-team-cost-kind-total]');
    if (kindTotal) kindTotal.textContent = money(d.total);
  }

  async function saveCell(kind, input) {
    var key = input.dataset.professional + ':' + input.dataset.column;
    if (state.saving[key]) return;
    var amount = parseAmount(input.value);
    var saved = num(input.dataset.saved);
    if (amount === null) {
      input.value = plain(saved);
      feedback('Valor inválido. Use só números, ex.: 160,00.', true);
      return;
    }
    if (amount === saved) { input.value = plain(amount); return; }
    state.saving[key] = true;
    input.disabled = true;
    input.classList.add('is-saving');
    try {
      var result = await rpc('bdc2027_admin_team_cost_values_save', {
        p_professional_id: input.dataset.professional,
        p_values: [{ column_id: input.dataset.column, amount: amount }]
      });
      if (result && result.data) state.data = result.data;
      state.loaded = true;
      input.dataset.saved = amount;
      input.value = plain(amount);
      feedback('');
      refreshTotals(kind);
      /* A outra tela (Staff x DJ) compartilha o Bailes. */
      refreshTotals(kind === 'staff' ? (state.kind === 'staff' ? 'prof' : state.kind) : 'staff');
    } catch (err) {
      input.value = plain(saved);
      feedback(err.message || 'Não foi possível salvar o valor.', true);
    } finally {
      delete state.saving[key];
      input.disabled = false;
      input.classList.remove('is-saving');
    }
  }

  /* ---------- Modal ---------- */
  var modalState = null;
  function openModal(html, onSubmit) {
    var modal = $('team-cost-modal');
    var box = $('team-cost-modal-box');
    if (!modal || !box) return;
    modalState = { previousFocus: document.activeElement, onSubmit: onSubmit };
    box.innerHTML = html;
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    var first = box.querySelector('input:not([type="checkbox"])');
    if (first) { first.focus(); if (first.select) first.select(); }
    box.querySelectorAll('[data-team-cost-modal-close]').forEach(function (btn) {
      btn.addEventListener('click', closeModal);
    });
    var form = box.querySelector('form');
    if (form) form.addEventListener('submit', function (e) { e.preventDefault(); onSubmit(form); });
  }
  function closeModal() {
    var modal = $('team-cost-modal');
    if (modal) modal.hidden = true;
    document.body.style.overflow = '';
    if (modalState && modalState.previousFocus && modalState.previousFocus.focus) {
      modalState.previousFocus.focus();
    }
    modalState = null;
  }
  function modalError(message) {
    var el = $('team-cost-modal-error');
    if (!el) return;
    el.hidden = !message;
    el.textContent = message || '';
  }
  function modalShell(title, body, saveLabel, extraActions) {
    return '<form novalidate><div class="team-cost-modal-head"><h4>' + esc(title) + '</h4>' +
      '<button type="button" class="btn-drawer-close" data-team-cost-modal-close aria-label="Fechar">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      body +
      '<p id="team-cost-modal-error" class="team-cost-modal-error" role="alert" hidden></p>' +
      '<div class="team-cost-modal-actions">' + (extraActions || '') +
      '<button type="button" class="btn btn--secondary" data-team-cost-modal-close>Cancelar</button>' +
      '<button type="submit" class="btn btn--primary team-cost-save">' + esc(saveLabel) + '</button></div></form>';
  }
  function checkHtml(id, label, checked) {
    return '<label class="team-cost-check"><input type="checkbox" id="' + id + '"' +
      (checked ? ' checked' : '') + '><span class="team-cost-check-box" aria-hidden="true">✓</span>' +
      '<strong>' + esc(label) + '</strong></label>';
  }

  function openProfessionalModal(kind, professional) {
    if (!canEdit()) return;
    var d = kindData(kind);
    var isNew = !professional;
    var defaultsTotal = d.columns.reduce(function (acc, c) { return acc + num(c.default_amount); }, 0);
    var body = '<label class="form-label" for="team-cost-name">Nome' +
      '<input type="text" id="team-cost-name" class="form-input" autocomplete="off" required value="' +
      esc(professional ? professional.name : '') + '"></label>';
    if (isNew) {
      body += '<div class="team-cost-defaults">' +
        d.columns.map(function (c) {
          return '<div><span>' + esc(c.label) + '</span><strong>' + money(c.default_amount) + '</strong></div>';
        }).join('') +
        '<div class="team-cost-defaults-total"><span>Total inicial</span><strong>' +
        money(defaultsTotal) + '</strong></div></div>';
    } else {
      body += '<div class="team-cost-defaults"><div class="team-cost-defaults-total">' +
        '<span>Total atual</span><strong>' + money(professional.total) + '</strong></div></div>';
    }
    var extra = '';
    if (!isNew && canDelete()) {
      extra = '<button type="button" class="btn btn--secondary team-cost-modal-delete" ' +
        'id="team-cost-modal-delete">' + (num(professional.paid) > 0 && !isArchived(professional) ? 'Arquivar' : 'Excluir') + '</button>';
    }
    openModal(modalShell(
      isNew ? KINDS[kind].novo : 'Editar ' + KINDS[kind].one,
      body, isNew ? 'Adicionar' : 'Salvar', extra),
    async function (form) {
      var name = $('team-cost-name').value.trim();
      if (name.length < 2) { modalError('Informe o nome.'); return; }
      var submit = form.querySelector('[type="submit"]');
      submit.disabled = true;
      try {
        var result = await rpc('bdc2027_admin_team_cost_professional_save', {
          p_id: professional ? professional.id : null,
          p_kind: kind, p_name: name, p_sort_order: null,
          p_is_active: professional ? professional.is_active : true
        });
        if (result && result.data) state.data = result.data;
        closeModal();
        feedback('');
        render();
      } catch (err) {
        modalError(err.message || 'Não foi possível salvar.');
        submit.disabled = false;
      }
    });
    var del = $('team-cost-modal-delete');
    if (del) del.addEventListener('click', function () {
      closeModal();
      deleteProfessional(kind, professional, null);
    });
  }

  function openColumnModal(kind, column) {
    if (!canEdit()) return;
    var isNew = !column;
    var body =
      '<label class="form-label" for="team-cost-column-label">Nome da coluna' +
        '<input type="text" id="team-cost-column-label" class="form-input" autocomplete="off" required value="' +
        esc(column ? column.label : '') + '"></label>' +
      '<label class="form-label" for="team-cost-column-default">Valor padrão (R$)' +
        '<input type="text" id="team-cost-column-default" class="form-input" inputmode="decimal" ' +
        'autocomplete="off" value="' + plain(column ? column.default_amount : 0) + '"></label>' +
      checkHtml('team-cost-column-apply', 'Aplicar a todos', isNew);
    var extra = '';
    if (!isNew && canDelete()) {
      extra = '<button type="button" class="btn btn--secondary team-cost-modal-delete" ' +
        'id="team-cost-modal-delete">Excluir coluna</button>';
    }
    openModal(modalShell(isNew ? 'Nova coluna' : 'Editar coluna', body,
      isNew ? 'Adicionar coluna' : 'Salvar', extra),
    async function (form) {
      var label = $('team-cost-column-label').value.trim();
      var amount = parseAmount($('team-cost-column-default').value);
      var applyAll = $('team-cost-column-apply').checked;
      if (label.length < 2) { modalError('Informe o nome da coluna.'); return; }
      if (amount === null) { modalError('Valor padrão inválido.'); return; }
      var submit = form.querySelector('[type="submit"]');
      submit.disabled = true;
      try {
        var result = await rpc('bdc2027_admin_team_cost_column_save', {
          p_id: column ? column.id : null, p_kind: kind, p_label: label,
          p_sort_order: null, p_default_amount: amount,
          p_apply_to_all: isNew ? false : applyAll
        });
        if (result && result.data) state.data = result.data;
        /* Coluna nova nasce com o padrão em todos no backend; sem
           "aplicar a todos", zera as células e fica só o padrão. */
        if (isNew && !applyAll && result && result.id) {
          var people = kindData(kind).professionals;
          if (people.length) {
            var zeroed = await rpc('bdc2027_admin_team_cost_values_save', {
              p_professional_id: null,
              p_values: people.map(function (p) {
                return { professional_id: p.id, column_id: result.id, amount: 0 };
              })
            });
            if (zeroed && zeroed.data) state.data = zeroed.data;
          }
        }
        closeModal();
        feedback('');
        render();
      } catch (err) {
        modalError(err.message || 'Não foi possível salvar a coluna.');
        submit.disabled = false;
      }
    });
    var del = $('team-cost-modal-delete');
    if (del) del.addEventListener('click', async function () {
      closeModal();
      var ok = await global.AdminNav.confirmAction({
        title: 'Excluir coluna?',
        description: 'A coluna ' + column.label + ' e os valores dela saem da tabela.',
        confirmLabel: 'Sim, excluir'
      });
      if (!ok) return;
      try {
        var result = await rpc('bdc2027_admin_team_cost_column_delete', { p_id: column.id });
        if (result && result.data) state.data = result.data;
        feedback('');
        render();
      } catch (err) { feedback(err.message || 'Não foi possível excluir a coluna.', true); }
    });
  }

  async function deleteProfessional(kind, professional, btn) {
    if (!professional || !canDelete()) return;
    var archive = num(professional.paid) > 0;
    var ok = await global.AdminNav.confirmAction({
      title: archive ? 'Arquivar ' + KINDS[kind].one + '?' : 'Excluir ' + KINDS[kind].one + '?',
      description: archive
        ? professional.name + ' já tem pagamento registrado e sai do total, sem apagar o histórico.'
        : professional.name + ' sai da tabela.',
      confirmLabel: archive ? 'Sim, arquivar' : 'Sim, excluir'
    });
    if (!ok) return;
    if (btn) btn.disabled = true;
    try {
      var result = await rpc('bdc2027_admin_team_cost_professional_delete', {
        p_id: professional.id, p_archive: archive
      });
      if (result && result.data) state.data = result.data;
      feedback('');
      render();
    } catch (err) {
      feedback(err.message || 'Não foi possível excluir.', true);
      if (btn) btn.disabled = false;
    }
  }

  async function reactivateProfessional(kind, professional, btn) {
    if (!professional || !canEdit()) return;
    if (btn) btn.disabled = true;
    try {
      var result = await rpc('bdc2027_admin_team_cost_professional_save', {
        p_id: professional.id, p_kind: kind, p_name: professional.name,
        p_sort_order: null, p_is_active: true
      });
      if (result && result.data) state.data = result.data;
      feedback('');
      render();
    } catch (err) {
      feedback(err.message || 'Não foi possível reativar.', true);
      if (btn) btn.disabled = false;
    }
  }

  async function load(force) {
    if (state.loading || (state.loaded && !force)) { render(); return; }
    state.loading = true;
    render();
    try {
      state.data = await rpc('bdc2027_admin_team_cost_list', {});
      state.loaded = true;
      feedback('');
    } catch (err) {
      feedback(err.message || 'Não foi possível carregar a equipe.', true);
    } finally {
      state.loading = false;
      render();
    }
  }

  function setView(view) {
    if (view === 'acesso' && !canAcesso()) view = 'djprof';
    if (view !== 'acesso' && !canView()) view = 'acesso';
    state.view = view;
    document.querySelectorAll('.team-subtab-btn').forEach(function (btn) {
      var active = btn.dataset.teamView === view;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    ['acesso', 'djprof', 'staff'].forEach(function (v) {
      var el = $('team-view-' + v);
      if (el) el.hidden = v !== view;
    });
    if (view === 'acesso') {
      if (global.AdminTeam && global.AdminTeam.load) global.AdminTeam.load();
    } else {
      if (view === 'staff') state.kind = 'staff';
      else if (state.kind === 'staff') state.kind = 'prof';
      load(false);
    }
  }

  function applyAccess(access) {
    state.access = access || null;
    var acessoBtn = document.querySelector('.team-subtab-btn[data-team-view="acesso"]');
    if (acessoBtn) acessoBtn.hidden = !canAcesso();
    document.querySelectorAll('.team-subtab-btn[data-team-view="djprof"], .team-subtab-btn[data-team-view="staff"]')
      .forEach(function (btn) { btn.hidden = !canView(); });
    document.querySelectorAll('.nav-subtab[data-team-nav]').forEach(function (btn) {
      btn.hidden = btn.dataset.teamNav === 'acesso' ? !canAcesso() : !canView();
    });
    if (state.view === 'acesso' && !canAcesso() && canView()) setView('djprof');
    else if (state.view !== 'acesso' && !canView()) setView('acesso');
    if (state.data) render();
  }

  function init() {
    document.querySelectorAll('.team-subtab-btn').forEach(function (btn) {
      btn.addEventListener('click', function () { setView(btn.dataset.teamView); });
    });
    var modal = $('team-cost-modal');
    if (modal) {
      modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && !modal.hidden) closeModal();
      });
    }
    if (global.AdminAuth && global.AdminAuth.adminAccess) applyAccess(global.AdminAuth.adminAccess);
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  global.AdminTeamCost = {
    load: load, setView: setView, applyAccess: applyAccess,
    _state: state, _render: function (data) { state.data = data; state.loaded = true; render(); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
