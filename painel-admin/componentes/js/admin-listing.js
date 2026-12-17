/* Painel admin — Listagem por serviço para terceiros.
   Fonte única: RPC lê participantes/créditos do que foi comprado
   (resumo/Compras) + documento da Ficha; manual é correção do admin. */
(function (global) {
  'use strict';
  var SERVICES = {
    onibus_rj: 'Ônibus RJ', onibus_sp: 'Ônibus SP', flexboat: 'Flexboat',
    refeicao: 'Refeição', escuna: 'Escuna', water_bike: 'Water Bike', equipe: 'Equipe'
  };
  var state = { service: 'onibus_rj', rows: [], counts: {}, withoutBoarding: 0, loading: false, editingId: null };
  function $(id) { return document.getElementById(id); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function client() {
    if (!global.AdminAuth || typeof global.AdminAuth.getClient !== 'function') return null;
    try { return global.AdminAuth.getClient(); } catch (e) { return null; }
  }
  async function rpc(name, params) {
    var c = client();
    if (!c) throw new Error('Sessão indisponível. Entre novamente.');
    var res = await c.rpc(name, params || {});
    if (res && res.error) throw res.error;
    return res ? res.data : null;
  }
  function feedback(msg, isError) {
    var el = $('listing-feedback');
    if (!el) return;
    el.hidden = !msg;
    el.textContent = msg || '';
    el.classList.toggle('customer-feedback--error', !!isError);
    el.classList.toggle('customer-feedback--ok', !isError);
  }
  function docLabel(row) {
    if (!row.document_number) return '—';
    var type = row.document_type === 'passaporte' ? 'Passaporte' : 'CPF';
    var num = String(row.document_number);
    if (type === 'CPF') {
      var d = num.replace(/\D/g, '');
      if (d.length === 11) num = d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
    }
    return type + ' ' + num;
  }
  function filteredRows() {
    var q = (($('listing-search') || {}).value || '').trim().toLowerCase();
    if (!q) return state.rows;
    return state.rows.filter(function (r) {
      return [r.full_name, r.document_number, r.detail].join(' ').toLowerCase().indexOf(q) !== -1;
    });
  }
  function renderCounts() {
    document.querySelectorAll('.listing-subtab-btn').forEach(function (b) {
      var key = b.dataset.listingService;
      var count = state.counts[key];
      b.innerHTML = esc(SERVICES[key]) + (count == null ? '' : '<span class="listing-subtab-count" aria-hidden="true">' + esc(count) + '</span>');
      b.setAttribute('aria-label', SERVICES[key] + (count == null ? '' : ', ' + count + ' pessoas'));
    });
  }
  async function loadCounts() {
    try {
      var data = await rpc('bdc2027_admin_listing_counts');
      if (data && typeof data === 'object') state.counts = data;
    } catch (e) { /* a lista aberta continua mostrando o total dela */ }
    renderCounts();
  }
  function render() {
    var isTeam = state.service === 'equipe';
    $('listing-tools').hidden = isTeam;
    $('listing-metrics').hidden = isTeam;
    $('listing-table-wrap').hidden = isTeam;
    $('listing-team-empty').hidden = !isTeam;
    if (isTeam) { feedback(''); return; }
    var rows = filteredRows();
    var manual = state.rows.filter(function (r) { return r.origin === 'manual'; }).length;
    var noDoc = state.rows.filter(function (r) { return !r.document_number; }).length;
    state.counts[state.service] = state.rows.length; renderCounts();
    $('listing-metric-total').textContent = state.rows.length;
    $('listing-metric-auto').textContent = state.rows.length - manual;
    $('listing-metric-manual').textContent = manual;
    $('listing-metric-nodoc').textContent = noDoc;
    var warn = $('listing-boarding-warning');
    if (state.withoutBoarding > 0) {
      warn.hidden = false;
      warn.textContent = state.withoutBoarding + ' sem embarque SP/RJ.';
    } else warn.hidden = true;
    var tbody = $('listing-tbody');
    if (state.loading) {
      tbody.innerHTML = '<tr><td colspan="5" class="listing-empty">Carregando…</td></tr>';
      return;
    }
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="listing-empty">Ninguém nesta lista.</td></tr>';
      return;
    }
    tbody.innerHTML = rows.map(function (r) {
      var actions = r.origin === 'manual'
        ? '<button type="button" class="btn btn--secondary btn--sm" data-listing-edit="' + esc(r.id) + '">Editar</button>' +
          '<button type="button" class="btn btn--secondary btn--sm" data-listing-delete="' + esc(r.id) + '">Excluir</button>'
        : '<span class="listing-origin-note">Compra</span>';
      return '<tr><td class="listing-name">' + esc(r.full_name) + '</td>' +
        '<td>' + esc(docLabel(r)) + '</td>' +
        '<td>' + esc(r.detail || '—') + '</td>' +
        '<td><span class="listing-origin listing-origin--' + esc(r.origin) + '"><i aria-hidden="true"></i>' +
          (r.origin === 'manual' ? 'Manual' : 'Automático') + '</span></td>' +
        '<td class="listing-actions">' + actions + '</td></tr>';
    }).join('');
  }
  async function load() {
    if (state.service === 'equipe') { render(); return; }
    state.loading = true; render();
    try {
      var data = await rpc('bdc2027_admin_listing', { p_service_key: state.service });
      state.rows = (data && data.rows) || [];
      state.withoutBoarding = (data && data.without_boarding) || 0;
      feedback('');
    } catch (e) {
      state.rows = []; state.withoutBoarding = 0;
      feedback((e && e.message) || 'Não foi possível carregar a lista.', true);
    } finally {
      state.loading = false; render();
    }
  }
  function setService(service) {
    state.service = service;
    document.querySelectorAll('.listing-subtab-btn').forEach(function (b) {
      var active = b.dataset.listingService === service;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    var activeBtn = document.querySelector('.listing-subtab-btn.active');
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
    load();
  }
  function openModal(row) {
    state.editingId = row ? row.id : null;
    $('listing-modal-title').textContent = row ? 'Editar pessoa' : 'Adicionar pessoa';
    $('listing-manual-name').value = row ? row.full_name : '';
    $('listing-manual-doc').value = row && row.document_number ? row.document_number : '';
    $('listing-manual-detail').value = row && row.detail ? row.detail : '';
    var type = row && row.document_type === 'passaporte' ? 'passaporte' : 'cpf';
    document.querySelectorAll('input[name="listing-doc-type"]').forEach(function (r) { r.checked = r.value === type; });
    $('listing-modal').hidden = false;
    document.body.style.overflow = 'hidden';
    $('listing-manual-name').focus();
  }
  function closeModal() {
    $('listing-modal').hidden = true;
    document.body.style.overflow = '';
    state.editingId = null;
  }
  async function saveManual(event) {
    event.preventDefault();
    var type = (document.querySelector('input[name="listing-doc-type"]:checked') || {}).value || 'cpf';
    var btn = $('listing-manual-save');
    btn.disabled = true;
    try {
      await rpc('bdc2027_admin_listing_manual_save', {
        p_id: state.editingId, p_service_key: state.service,
        p_full_name: $('listing-manual-name').value,
        p_document_type: type,
        p_document_number: $('listing-manual-doc').value,
        p_detail: $('listing-manual-detail').value
      });
      closeModal();
      await load(); loadCounts();
    } catch (e) {
      feedback((e && e.message) || 'Não foi possível salvar.', true);
    } finally { btn.disabled = false; }
  }
  async function deleteManual(id) {
    var row = state.rows.filter(function (r) { return String(r.id) === String(id); })[0];
    var ok = global.AdminNav && global.AdminNav.confirmAction
      ? await global.AdminNav.confirmAction({
          title: 'Tem certeza?',
          description: 'Excluir ' + (row ? row.full_name : 'esta pessoa') + ' da lista manual de ' + SERVICES[state.service] + '?',
          confirmLabel: 'Sim, excluir'
        })
      : false;
    if (!ok) return;
    try {
      await rpc('bdc2027_admin_listing_manual_delete', { p_id: id });
      await load(); loadCounts();
    } catch (e) {
      feedback((e && e.message) || 'Não foi possível excluir.', true);
    }
  }
  function exportExcel() {
    var rows = filteredRows();
    if (!global.BC_XLSX_LITE) { feedback('Excel indisponível nesta tela.', true); return; }
    var columns = [
      { key: 'full_name', label: 'Nome completo' },
      { key: 'document', label: 'CPF ou passaporte' },
      { key: 'detail', label: 'Detalhe' },
      { key: 'origin_label', label: 'Origem' }
    ];
    var data = rows.map(function (r) {
      return {
        full_name: r.full_name,
        document: r.document_number ? docLabel(r) : '',
        detail: r.detail || '',
        origin_label: r.origin === 'manual' ? 'Manual' : 'Automático'
      };
    });
    var file = 'listagem-' + state.service.replace(/_/g, '-') + '-bachatas-do-caribe-2027.xlsx';
    global.BC_XLSX_LITE.downloadXlsx(file, SERVICES[state.service], columns, data);
  }
  function init() {
    if (!$('tab-listing')) return;
    document.querySelectorAll('.listing-subtab-btn').forEach(function (b, i, all) {
      b.addEventListener('click', function () { setService(b.dataset.listingService); });
      b.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        var next = all[(i + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length];
        next.focus(); setService(next.dataset.listingService);
      });
    });
    $('listing-search').addEventListener('input', render);
    $('listing-refresh').addEventListener('click', load);
    $('listing-add').addEventListener('click', function () { openModal(null); });
    $('listing-excel').addEventListener('click', exportExcel);
    $('listing-manual-form').addEventListener('submit', saveManual);
    $('listing-manual-cancel').addEventListener('click', closeModal);
    $('listing-modal').addEventListener('click', function (e) { if (e.target === this) closeModal(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !$('listing-modal').hidden) closeModal();
    });
    $('listing-tbody').addEventListener('click', function (e) {
      var edit = e.target.closest('[data-listing-edit]');
      var del = e.target.closest('[data-listing-delete]');
      if (edit) {
        var row = state.rows.filter(function (r) { return String(r.id) === edit.dataset.listingEdit; })[0];
        if (row) openModal(row);
      }
      if (del) deleteManual(del.dataset.listingDelete);
    });
    var nav = document.querySelector('.nav-tab[data-tab="tab-listing"]');
    if (nav) nav.addEventListener('click', function () { load(); loadCounts(); });
    loadCounts();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  global.AdminListing = { load: load, loadCounts: loadCounts, setService: setService, _state: state, _exportExcel: exportExcel };
})(window);
